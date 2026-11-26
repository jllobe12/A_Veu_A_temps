import "dotenv/config";
import express from "express";
import http from "node:http";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import {
  STUDENT_LANGUAGES,
  type ClientWsMessage,
  type PublicRoomSummary,
  type RoomSummary,
  type ServerWsMessage,
  type TeacherSpeechLanguage,
  type TranscriptSegment,
} from "./src/types/classroom.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const LANG_NAME_BY_CODE = new Map<string, string>(
  STUDENT_LANGUAGES.map((l) => [l.code, `${l.nameEs} (${l.nativeName})`])
);

interface StudentClient {
  id: string;
  ws: WebSocket;
  lang: string;
}

interface ClassroomRoom {
  code: string;
  teacherToken: string;
  title: string;
  teacherLanguage: TeacherSpeechLanguage;
  glossary: string;
  smartCorrection: boolean;
  isLive: boolean;
  interimText: string;
  segments: TranscriptSegment[];
  teacherWs: WebSocket | null;
  students: Map<WebSocket, StudentClient>;
  pendingTranslationIds: Set<string>;
  translationTimer: ReturnType<typeof setTimeout> | null;
  nextAllowedTranslateAt: number;
  isTranslating: boolean;
  createdAt: number;
  lastActivityAt: number;
}

const rooms = new Map<string, ClassroomRoom>();
const lobbySubscribers = new Set<WebSocket>();
const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      const idx = crypto.randomInt(0, ROOM_CODE_ALPHABET.length);
      code += ROOM_CODE_ALPHABET[idx];
    }
    if (!rooms.has(code)) {
      return code;
    }
  }
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}

function getLanguageCounts(room: ClassroomRoom): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const student of room.students.values()) {
    const lang = student.lang || "none";
    counts[lang] = (counts[lang] ?? 0) + 1;
  }
  return counts;
}

function getActiveTranslationTargets(room: ClassroomRoom): string[] {
  const targets = new Set<string>();
  const teacherBaseLang =
    room.teacherLanguage === "auto"
      ? ""
      : room.teacherLanguage.split("-")[0].toLowerCase();

  for (const student of room.students.values()) {
    if (student.lang && student.lang !== "none" && student.lang !== teacherBaseLang) {
      targets.add(student.lang);
    }
  }
  return Array.from(targets);
}

function toRoomSummary(room: ClassroomRoom): RoomSummary {
  return {
    code: room.code,
    title: room.title,
    teacherLanguage: room.teacherLanguage,
    glossary: room.glossary,
    smartCorrection: room.smartCorrection,
    isLive: room.isLive,
    interimText: room.interimText,
    segments: room.segments,
    studentCount: room.students.size,
    languageCounts: getLanguageCounts(room),
  };
}

function sendWs(ws: WebSocket | null, payload: ServerWsMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function broadcastRoom(room: ClassroomRoom, payload: ServerWsMessage): void {
  const serialized = JSON.stringify(payload);
  if (room.teacherWs && room.teacherWs.readyState === WebSocket.OPEN) {
    room.teacherWs.send(serialized);
  }
  for (const student of room.students.keys()) {
    if (student.readyState === WebSocket.OPEN) {
      student.send(serialized);
    }
  }
}

function getPublicRoomList(): PublicRoomSummary[] {
  return Array.from(rooms.values())
    .map((room) => ({
      code: room.code,
      title: room.title,
      teacherLanguage: room.teacherLanguage,
      isLive: room.isLive,
      studentCount: room.students.size,
      createdAt: room.createdAt,
    }))
    .sort((a, b) => {
      if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
      return b.createdAt - a.createdAt;
    });
}

function broadcastLobby(): void {
  if (lobbySubscribers.size === 0) return;
  const serialized = JSON.stringify({
    type: "lobby:rooms",
    rooms: getPublicRoomList(),
  } satisfies ServerWsMessage);
  for (const sub of lobbySubscribers) {
    if (sub.readyState === WebSocket.OPEN) {
      sub.send(serialized);
    }
  }
}

function broadcastPresence(room: ClassroomRoom): void {
  broadcastRoom(room, {
    type: "room:presence",
    studentCount: room.students.size,
    languageCounts: getLanguageCounts(room),
  });
  broadcastLobby();
}

function stripAccents(input: string): string {
  return input.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function applyLocalGlossary(
  rawText: string,
  glossary: string,
  smartCorrection: boolean
): string {
  let text = rawText.replace(/\s+/g, " ").trim();
  if (!text) return "";

  if (smartCorrection && glossary.trim()) {
    const terms = glossary
      .split(/[,;\n]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 3);

    for (const term of terms) {
      if (term.includes(" ")) {
        const re = new RegExp(escapeRegExp(term), "gi");
        text = text.replace(re, term);
      } else {
        const normalizedTerm = stripAccents(term).toLowerCase();
        const tokens = text.split(/(\s+|[.,;:!?¿¡()]+)/);
        for (let i = 0; i < tokens.length; i++) {
          if (stripAccents(tokens[i]).toLowerCase() === normalizedTerm) {
            tokens[i] = term;
          }
        }
        text = tokens.join("");
      }
    }
  }

  if (smartCorrection) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
    text = text.replace(/\s+([.,;:!?])/g, "$1");
  }

  return text;
}

function scheduleBatchTranslation(room: ClassroomRoom, delayMs = 2000): void {
  const targets = getActiveTranslationTargets(room);
  if (targets.length === 0 || room.pendingTranslationIds.size === 0) return;
  if (!process.env.GEMINI_API_KEY) return;
  if (room.translationTimer) return;

  const waitMs = Math.max(delayMs, room.nextAllowedTranslateAt - Date.now());
  room.translationTimer = setTimeout(() => {
    room.translationTimer = null;
    void flushTranslationBatch(room);
  }, waitMs);
}

async function flushTranslationBatch(room: ClassroomRoom): Promise<void> {
  if (room.isTranslating) {
    scheduleBatchTranslation(room, 1500);
    return;
  }

  const targetLangs = getActiveTranslationTargets(room);
  if (targetLangs.length === 0 || !process.env.GEMINI_API_KEY) {
    for (const id of room.pendingTranslationIds) {
      const seg = room.segments.find((s) => s.id === id);
      if (seg && seg.isRefining) {
        seg.isRefining = false;
        broadcastRoom(room, {
          type: "segment:updated",
          id: seg.id,
          refinedText: seg.refinedText,
          translations: seg.translations,
          isRefining: false,
        });
      }
    }
    room.pendingTranslationIds.clear();
    return;
  }

  const batchIds = Array.from(room.pendingTranslationIds).slice(0, 10);
  const batchSegments = batchIds
    .map((id) => room.segments.find((s) => s.id === id))
    .filter((s): s is TranscriptSegment => Boolean(s));

  if (batchSegments.length === 0) {
    room.pendingTranslationIds.clear();
    return;
  }

  room.isTranslating = true;

  try {
    const targetList = targetLangs
      .map((code) => `${code}: ${LANG_NAME_BY_CODE.get(code) ?? code}`)
      .join(", ");

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [
        `Tema de la classe: ${room.title}`,
        room.glossary.trim()
          ? `Vocabulari clau: ${room.glossary.trim()}`
          : "",
        `Tradueix de manera clara i fidel per a alumnat de secundària (aula d'acollida) cada frase a TOTS aquests idiomes: [${targetList}]. Fes servir el codi exacte a "lang".`,
        `Frases:\n${JSON.stringify(
          batchSegments.map((s) => ({ id: s.id, text: s.refinedText }))
        )}`,
      ]
        .filter(Boolean)
        .join("\n\n"),
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          "Ets un traductor educatiu de secundària. Tradueix fidelment cada frase sense afegir explicacions ni ometre contingut.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              translations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    lang: { type: Type.STRING },
                    text: { type: Type.STRING },
                  },
                  required: ["lang", "text"],
                },
              },
            },
            required: ["id", "translations"],
          },
        },
      },
    });

    room.nextAllowedTranslateAt = Date.now() + 4500;

    const items = JSON.parse((response.text ?? "[]").trim()) as Array<{
      id: string;
      translations?: Array<{ lang: string; text: string }>;
    }>;

    const updates: Array<{ id: string; translations: Record<string, string> }> = [];
    for (const seg of batchSegments) {
      room.pendingTranslationIds.delete(seg.id);
      seg.isRefining = false;
    }

    for (const item of items) {
      const seg = batchSegments.find((s) => s.id === item.id);
      if (!seg) continue;
      for (const tr of item.translations ?? []) {
        if (tr.lang && tr.text?.trim()) {
          seg.translations[tr.lang] = tr.text.trim();
        }
      }
      updates.push({ id: seg.id, translations: seg.translations });
    }

    for (const seg of batchSegments) {
      broadcastRoom(room, {
        type: "segment:updated",
        id: seg.id,
        refinedText: seg.refinedText,
        translations: seg.translations,
        isRefining: false,
      });
    }

    if (updates.length > 0) {
      broadcastRoom(room, { type: "segments:translations", updates });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isRateLimit = msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED");

    if (isRateLimit) {
      // Back off quietly and retry remaining batch after 10s
      room.nextAllowedTranslateAt = Date.now() + 10000;
      room.isTranslating = false;
      scheduleBatchTranslation(room, 10000);
      return;
    }

    console.error(`Translation error in room ${room.code}:`, err);
    for (const seg of batchSegments) {
      room.pendingTranslationIds.delete(seg.id);
      seg.isRefining = false;
      broadcastRoom(room, {
        type: "segment:updated",
        id: seg.id,
        refinedText: seg.refinedText,
        translations: seg.translations,
        isRefining: false,
      });
    }
  } finally {
    room.isTranslating = false;
    if (room.pendingTranslationIds.size > 0) {
      scheduleBatchTranslation(room, 2500);
    }
  }
}

function queueHistoryTranslationsForLang(room: ClassroomRoom, targetLang: string): void {
  if (!targetLang || targetLang === "none") return;
  const teacherBaseLang =
    room.teacherLanguage === "auto"
      ? ""
      : room.teacherLanguage.split("-")[0].toLowerCase();
  if (targetLang === teacherBaseLang) return;

  const recentMissing = room.segments
    .slice(-20)
    .filter((s) => !s.translations[targetLang] && s.refinedText.trim().length > 0);

  if (recentMissing.length === 0) return;

  for (const seg of recentMissing) {
    seg.isRefining = true;
    room.pendingTranslationIds.add(seg.id);
  }
  scheduleBatchTranslation(room, 600);
}

function commitTranscriptSegment(
  room: ClassroomRoom,
  rawText: string,
  kind: "speech" | "note" = "speech"
): void {
  const cleanOriginal = rawText.replace(/\s+/g, " ").trim();
  if (!cleanOriginal) return;

  const refined = applyLocalGlossary(
    cleanOriginal,
    room.glossary,
    room.smartCorrection
  );
  const targetLangs = getActiveTranslationTargets(room);
  const needsTranslation = targetLangs.length > 0 && Boolean(process.env.GEMINI_API_KEY);

  const segment: TranscriptSegment = {
    id: crypto.randomUUID(),
    originalText: cleanOriginal,
    refinedText: refined || cleanOriginal,
    translations: {},
    timestamp: Date.now(),
    kind,
    isRefining: needsTranslation,
  };

  room.segments.push(segment);
  if (room.segments.length > 250) {
    room.segments = room.segments.slice(-250);
  }

  room.interimText = "";
  broadcastRoom(room, { type: "transcript:interim", text: "" });
  broadcastRoom(room, { type: "segment:created", segment });

  if (needsTranslation) {
    room.pendingTranslationIds.add(segment.id);
    scheduleBatchTranslation(room, kind === "note" ? 600 : 2000);
  }
}

// Cleanup inactive rooms older than 6 hours
setInterval(() => {
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  for (const [code, room] of rooms.entries()) {
    if (
      room.lastActivityAt < cutoff &&
      !room.isLive &&
      room.students.size === 0 &&
      !room.teacherWs
    ) {
      if (room.translationTimer) {
        clearTimeout(room.translationTimer);
      }
      rooms.delete(code);
    }
  }
}, 15 * 60 * 1000);

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: "12mb" }));

  app.get("/api/capabilities", (_req, res) => {
    res.json({
      elevenLabsEnabled: Boolean(process.env.ELEVENLABS_API_KEY?.trim()),
    });
  });

  app.post("/api/transcribe/elevenlabs", async (req, res) => {
    const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          "Falta ELEVENLABS_API_KEY a Configuració > Secrets per fer servir ElevenLabs Scribe v2.",
      });
      return;
    }

    const body = (req.body ?? {}) as {
      roomCode?: string;
      teacherToken?: string;
      wavBase64?: string;
    };

    const code = String(body.roomCode ?? "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: "Sala no trobada." });
      return;
    }
    if (room.teacherToken !== body.teacherToken) {
      res.status(403).json({ error: "No autoritzat per transcriure en aquesta sala." });
      return;
    }
    if (!body.wavBase64) {
      res.status(400).json({ error: "Falta l'àudio WAV per transcriure." });
      return;
    }

    try {
      const wavBuffer = Buffer.from(body.wavBase64, "base64");
      const formData = new FormData();
      formData.append(
        "file",
        new Blob([wavBuffer], { type: "audio/wav" }),
        "clase.wav"
      );
      formData.append("model_id", "scribe_v2");
      formData.append("tag_audio_events", "false");

      if (room.teacherLanguage !== "auto") {
        const isoLang = room.teacherLanguage.split("-")[0].toLowerCase();
        if (isoLang) {
          formData.append("language_code", isoLang);
        }
      }

      if (room.glossary.trim()) {
        const keyterms = room.glossary
          .split(/[,;\n]+/)
          .map((t) => t.trim().slice(0, 50))
          .filter((t) => t.length >= 2)
          .slice(0, 100);
        for (const term of keyterms) {
          formData.append("keyterms", term);
        }
      }

      const elRes = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
        },
        body: formData,
      });

      const rawText = await elRes.text();
      if (!elRes.ok) {
        let detail = rawText;
        try {
          const parsedErr = JSON.parse(rawText) as {
            detail?: { message?: string } | string;
          };
          if (typeof parsedErr.detail === "string") {
            detail = parsedErr.detail;
          } else if (parsedErr.detail?.message) {
            detail = parsedErr.detail.message;
          }
        } catch {
          // keep rawText
        }
        res.status(elRes.status).json({
          error: `Error d'ElevenLabs (${elRes.status}): ${detail}`,
        });
        return;
      }

      const data = JSON.parse(rawText) as { text?: string };
      const text = (data.text ?? "").trim();
      if (text) {
        commitTranscriptSegment(room, text, "speech");
      }
      res.json({ text });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? `Error connectant amb ElevenLabs: ${err.message}`
            : "Error connectant amb ElevenLabs.",
      });
    }
  });

  app.get("/api/rooms", (_req, res) => {
    res.json({ rooms: getPublicRoomList() });
  });

  app.post("/api/rooms", (req, res) => {
    const body = (req.body ?? {}) as {
      title?: string;
      teacherLanguage?: TeacherSpeechLanguage;
      glossary?: string;
      smartCorrection?: boolean;
      customCode?: string;
    };

    const normalizedCustom = String(body.customCode ?? "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");

    let code = generateRoomCode();
    if (normalizedCustom) {
      if (normalizedCustom.length < 3 || normalizedCustom.length > 10) {
        res.status(400).json({
          error: "El codi ha de tenir entre 3 i 10 lletres o números.",
        });
        return;
      }
      if (rooms.has(normalizedCustom)) {
        res.status(409).json({
          error: "Aquest codi ja està en ús en una altra sala activa.",
        });
        return;
      }
      code = normalizedCustom;
    }

    const teacherToken = crypto.randomUUID();
    const now = Date.now();
    const room: ClassroomRoom = {
      code,
      teacherToken,
      title: body.title?.trim() || "Explicació de classe",
      teacherLanguage: body.teacherLanguage || "ca-ES",
      glossary: body.glossary?.trim() || "",
      smartCorrection: body.smartCorrection ?? true,
      isLive: false,
      interimText: "",
      segments: [],
      teacherWs: null,
      students: new Map(),
      pendingTranslationIds: new Set(),
      translationTimer: null,
      nextAllowedTranslateAt: 0,
      isTranslating: false,
      createdAt: now,
      lastActivityAt: now,
    };

    rooms.set(code, room);
    broadcastLobby();
    res.status(201).json({
      code,
      teacherToken,
      room: toRoomSummary(room),
    });
  });

  app.get("/api/rooms/:code", (req, res) => {
    const code = String(req.params.code || "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({
        error: "No existeix cap classe activa amb aquest codi.",
      });
      return;
    }
    res.json({ room: toRoomSummary(room) });
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Ruta d'API no trobada." });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url || "/", `http://${request.headers.host}`);
    if (url.pathname === "/ws") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on("connection", (ws) => {
    let role: "teacher" | "student" | null = null;
    let joinedRoom: ClassroomRoom | null = null;

    ws.on("message", (rawData) => {
      let msg: ClientWsMessage;
      try {
        msg = JSON.parse(rawData.toString()) as ClientWsMessage;
      } catch {
        return;
      }

      if (msg.type === "lobby:subscribe") {
        lobbySubscribers.add(ws);
        sendWs(ws, { type: "lobby:rooms", rooms: getPublicRoomList() });
        return;
      }

      if (msg.type === "lobby:unsubscribe") {
        lobbySubscribers.delete(ws);
        return;
      }

      if (msg.type === "teacher:join") {
        const code = msg.roomCode.trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendWs(ws, {
            type: "error",
            code: "ROOM_NOT_FOUND",
            message: "La sala ja no existeix. Crea una nova sessió de classe.",
          });
          return;
        }
        if (room.teacherToken !== msg.teacherToken) {
          sendWs(ws, {
            type: "error",
            code: "UNAUTHORIZED",
            message: "No tens permís docent per controlar aquesta sala.",
          });
          return;
        }
        role = "teacher";
        joinedRoom = room;
        room.teacherWs = ws;
        room.lastActivityAt = Date.now();
        sendWs(ws, { type: "room:state", room: toRoomSummary(room) });
        return;
      }

      if (msg.type === "student:join") {
        const code = msg.roomCode.trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendWs(ws, {
            type: "error",
            code: "ROOM_NOT_FOUND",
            message:
              "Codi de sala no trobat. Demana al professorat que et mostri el codi o l'enllaç.",
          });
          return;
        }
        role = "student";
        joinedRoom = room;
        const lang = msg.lang || "none";
        room.students.set(ws, { id: crypto.randomUUID(), ws, lang });
        room.lastActivityAt = Date.now();
        sendWs(ws, { type: "room:state", room: toRoomSummary(room) });
        broadcastPresence(room);
        queueHistoryTranslationsForLang(room, lang);
        return;
      }

      if (!joinedRoom) return;
      joinedRoom.lastActivityAt = Date.now();

      if (role === "student" && msg.type === "student:set_lang") {
        const student = joinedRoom.students.get(ws);
        if (student) {
          student.lang = msg.lang || "none";
          broadcastPresence(joinedRoom);
          queueHistoryTranslationsForLang(joinedRoom, student.lang);
        }
        return;
      }

      if (role !== "teacher") return;

      if (msg.type === "teacher:start_mic") {
        joinedRoom.isLive = true;
        sendWs(ws, { type: "teacher:mic_ready" });
        broadcastRoom(joinedRoom, {
          type: "room:status",
          isLive: true,
          title: joinedRoom.title,
          teacherLanguage: joinedRoom.teacherLanguage,
          glossary: joinedRoom.glossary,
          smartCorrection: joinedRoom.smartCorrection,
        });
        broadcastLobby();
        return;
      }

      if (msg.type === "teacher:stop_mic") {
        joinedRoom.isLive = false;
        joinedRoom.interimText = "";
        broadcastRoom(joinedRoom, { type: "transcript:interim", text: "" });
        broadcastRoom(joinedRoom, {
          type: "room:status",
          isLive: false,
          title: joinedRoom.title,
          teacherLanguage: joinedRoom.teacherLanguage,
          glossary: joinedRoom.glossary,
          smartCorrection: joinedRoom.smartCorrection,
        });
        broadcastLobby();
        return;
      }

      if (msg.type === "teacher:interim") {
        joinedRoom.interimText = msg.text;
        broadcastRoom(joinedRoom, { type: "transcript:interim", text: msg.text });
        return;
      }

      if (msg.type === "teacher:commit_transcript") {
        commitTranscriptSegment(joinedRoom, msg.text, "speech");
        return;
      }

      if (msg.type === "teacher:update_settings") {
        if (msg.title !== undefined) {
          joinedRoom.title = msg.title.trim() || "Explicació de classe";
        }
        if (msg.teacherLanguage !== undefined) {
          joinedRoom.teacherLanguage = msg.teacherLanguage;
        }
        if (msg.glossary !== undefined) {
          joinedRoom.glossary = msg.glossary;
        }
        if (msg.smartCorrection !== undefined) {
          joinedRoom.smartCorrection = msg.smartCorrection;
        }

        broadcastRoom(joinedRoom, {
          type: "room:status",
          isLive: joinedRoom.isLive,
          title: joinedRoom.title,
          teacherLanguage: joinedRoom.teacherLanguage,
          glossary: joinedRoom.glossary,
          smartCorrection: joinedRoom.smartCorrection,
        });
        broadcastLobby();
        return;
      }

      if (msg.type === "teacher:set_code") {
        const nextCode = String(msg.nextCode ?? "")
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "");
        if (nextCode.length < 3 || nextCode.length > 10) {
          sendWs(ws, {
            type: "error",
            message:
              "El codi de sala ha de tenir entre 3 i 10 lletres o números (sense espais).",
          });
          return;
        }
        if (nextCode !== joinedRoom.code && rooms.has(nextCode)) {
          sendWs(ws, {
            type: "error",
            message: "Aquest codi ja està en ús en una altra sala activa.",
          });
          return;
        }
        if (nextCode !== joinedRoom.code) {
          rooms.delete(joinedRoom.code);
          joinedRoom.code = nextCode;
          rooms.set(nextCode, joinedRoom);
          broadcastRoom(joinedRoom, {
            type: "room:code_changed",
            code: nextCode,
          });
          broadcastLobby();
        }
        return;
      }

      if (msg.type === "teacher:close_room") {
        const closedRoom = joinedRoom;
        if (closedRoom.translationTimer) {
          clearTimeout(closedRoom.translationTimer);
        }
        rooms.delete(closedRoom.code);
        broadcastRoom(closedRoom, { type: "room:closed" });
        broadcastLobby();
        joinedRoom = null;
        role = null;
        return;
      }

      if (msg.type === "teacher:add_note") {
        commitTranscriptSegment(joinedRoom, msg.text, "note");
        return;
      }

      if (msg.type === "teacher:edit_segment") {
        const seg = joinedRoom.segments.find((s) => s.id === msg.id);
        const nextText = msg.text.trim();
        if (!seg || !nextText) return;
        seg.originalText = nextText;
        seg.refinedText = nextText;
        seg.translations = {};
        const targetLangs = getActiveTranslationTargets(joinedRoom);
        seg.isRefining =
          targetLangs.length > 0 && Boolean(process.env.GEMINI_API_KEY);
        broadcastRoom(joinedRoom, {
          type: "segment:updated",
          id: seg.id,
          refinedText: seg.refinedText,
          translations: seg.translations,
          isRefining: seg.isRefining,
        });
        if (seg.isRefining) {
          joinedRoom.pendingTranslationIds.add(seg.id);
          scheduleBatchTranslation(joinedRoom, 600);
        }
        return;
      }

      if (msg.type === "teacher:clear") {
        joinedRoom.segments = [];
        joinedRoom.interimText = "";
        joinedRoom.pendingTranslationIds.clear();
        broadcastRoom(joinedRoom, { type: "room:cleared" });
      }
    });

    ws.on("close", () => {
      lobbySubscribers.delete(ws);
      if (!joinedRoom) return;
      if (role === "teacher" && joinedRoom.teacherWs === ws) {
        joinedRoom.teacherWs = null;
        if (joinedRoom.isLive) {
          joinedRoom.isLive = false;
          joinedRoom.interimText = "";
          broadcastRoom(joinedRoom, { type: "transcript:interim", text: "" });
          broadcastRoom(joinedRoom, {
            type: "room:status",
            isLive: false,
            title: joinedRoom.title,
            teacherLanguage: joinedRoom.teacherLanguage,
            glossary: joinedRoom.glossary,
            smartCorrection: joinedRoom.smartCorrection,
          });
          broadcastLobby();
        }
      } else if (role === "student") {
        if (joinedRoom.students.delete(ws)) {
          broadcastPresence(joinedRoom);
        }
      }
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`AulaVoz server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
