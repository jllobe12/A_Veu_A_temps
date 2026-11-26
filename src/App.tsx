import React, { useCallback, useEffect, useRef, useState } from "react";
import { HomeView } from "./components/HomeView";
import { TeacherRoom } from "./components/TeacherRoom";
import { StudentRoom } from "./components/StudentRoom";
import {
  float32ToWavBase64,
  startMicrophoneCapture,
  type AudioCaptureController,
} from "./lib/audioCapture";
import {
  isBrowserSpeechSupported,
  startBrowserSpeechRecognition,
  type BrowserSpeechController,
} from "./lib/browserSpeech";
import { applyLocalGlossaryAndPunctuation } from "./lib/glossaryCorrector";
import type {
  ClientWsMessage,
  RoomSummary,
  ServerWsMessage,
  TeacherSpeechLanguage,
  TranscriptionEngine,
} from "./types/classroom";

type AppView = "home" | "teacher" | "student";

const STORAGE_TEACHER_KEY = "aulavoz_teacher_session";

interface SavedTeacherSession {
  code: string;
  token: string;
}

function getWsUrl(): string {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws`;
}

export default function App() {
  const [view, setView] = useState<AppView>("home");
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [teacherSession, setTeacherSession] = useState<SavedTeacherSession | null>(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_TEACHER_KEY);
      return raw ? (JSON.parse(raw) as SavedTeacherSession) : null;
    } catch {
      return null;
    }
  });

  const [initialJoinCode, setInitialJoinCode] = useState<string>("");
  const [studentLang, setStudentLang] = useState<string>("ar");
  const [isDark, setIsDark] = useState<boolean>(false);

  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<
    "connecting" | "connected" | "reconnecting"
  >("connected");

  // Microphone & Local Transcription Engine state
  const browserSpeechSupported = isBrowserSpeechSupported();
  const [engine, setEngine] = useState<TranscriptionEngine>(
    browserSpeechSupported ? "browser-live" : "whisper-local"
  );
  const [isMicActive, setIsMicActive] = useState(false);
  const [isStartingMic, setIsStartingMic] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");

  const [whisperStatus, setWhisperStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [whisperProgress, setWhisperProgress] = useState<number>(0);
  const [whisperBackend, setWhisperBackend] = useState<string>("wasm");
  const [elevenLabsEnabled, setElevenLabsEnabled] = useState<boolean>(false);
  const [isSendingElevenLabs, setIsSendingElevenLabs] = useState<boolean>(false);

  const wsRef = useRef<WebSocket | null>(null);
  const captureRef = useRef<AudioCaptureController | null>(null);
  const browserSpeechRef = useRef<BrowserSpeechController | null>(null);
  const whisperWorkerRef = useRef<Worker | null>(null);
  const elevenLabsQueueRef = useRef<Promise<void>>(Promise.resolve());
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intentionalCloseRef = useRef(false);
  const activeRoleRef = useRef<"teacher" | "student" | null>(null);
  const activeCodeRef = useRef<string>("");
  const studentLangRef = useRef<string>(studentLang);
  const teacherSessionRef = useRef<SavedTeacherSession | null>(teacherSession);
  const roomRef = useRef<RoomSummary | null>(room);

  useEffect(() => {
    studentLangRef.current = studentLang;
  }, [studentLang]);

  useEffect(() => {
    teacherSessionRef.current = teacherSession;
  }, [teacherSession]);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  const sendWs = useCallback((msg: ClientWsMessage) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  const ensureWhisperWorker = useCallback((): Worker => {
    if (whisperWorkerRef.current) return whisperWorkerRef.current;

    const worker = new Worker(
      new URL("./workers/whisperWorker.ts", import.meta.url),
      { type: "module" }
    );

    worker.onmessage = (event: MessageEvent) => {
      const msg = event.data as
        | { type: "status"; status: "loading" | "ready"; backend: string }
        | { type: "progress"; progress: number }
        | { type: "transcript"; text: string }
        | { type: "error"; message: string };

      if (msg.type === "status") {
        setWhisperStatus(msg.status);
        setWhisperBackend(msg.backend);
        return;
      }

      if (msg.type === "progress") {
        setWhisperStatus("loading");
        setWhisperProgress(msg.progress);
        return;
      }

      if (msg.type === "transcript") {
        const currentRoom = roomRef.current;
        const normalized = applyLocalGlossaryAndPunctuation(
          msg.text,
          currentRoom?.glossary ?? "",
          currentRoom?.smartCorrection ?? true
        );
        if (normalized) {
          sendWs({ type: "teacher:commit_transcript", text: normalized });
        }
        return;
      }

      if (msg.type === "error") {
        setWhisperStatus("error");
        setErrorMessage(msg.message);
      }
    };

    whisperWorkerRef.current = worker;
    return worker;
  }, [sendWs]);

  const refreshAudioDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter((d) => d.kind === "audioinput");
      setAudioDevices(inputs);
      if (inputs.length > 0 && !selectedDeviceId) {
        setSelectedDeviceId(inputs[0].deviceId);
      }
    } catch {
      // ignore permission constraints before mic start
    }
  }, [selectedDeviceId]);

  const stopMicCaptureOnly = useCallback(async () => {
    if (browserSpeechRef.current) {
      browserSpeechRef.current.stop();
      browserSpeechRef.current = null;
    }
    if (captureRef.current) {
      await captureRef.current.stop();
      captureRef.current = null;
    }
    setIsMicActive(false);
    setIsStartingMic(false);
    setMicLevel(0);
  }, []);

  const disconnectWs = useCallback(async () => {
    intentionalCloseRef.current = true;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    await stopMicCaptureOnly();
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    activeRoleRef.current = null;
    activeCodeRef.current = "";
  }, [stopMicCaptureOnly]);

  const connectWs = useCallback(
    (role: "teacher" | "student", roomCode: string, tokenOrLang: string) => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        intentionalCloseRef.current = true;
        wsRef.current.close();
      }

      intentionalCloseRef.current = false;
      activeRoleRef.current = role;
      activeCodeRef.current = roomCode;
      setConnectionState("connecting");

      const ws = new WebSocket(getWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        setConnectionState("connected");
        setErrorMessage(null);
        if (role === "teacher") {
          ws.send(
            JSON.stringify({
              type: "teacher:join",
              roomCode,
              teacherToken: tokenOrLang,
            } satisfies ClientWsMessage)
          );
        } else {
          ws.send(
            JSON.stringify({
              type: "student:join",
              roomCode,
              lang: studentLangRef.current,
            } satisfies ClientWsMessage)
          );
        }
      };

      ws.onmessage = (event) => {
        let msg: ServerWsMessage;
        try {
          msg = JSON.parse(event.data) as ServerWsMessage;
        } catch {
          return;
        }

        if (msg.type === "room:state") {
          setRoom(msg.room);
          if (!msg.room.isLive) {
            setIsMicActive(false);
          }
          return;
        }

        if (msg.type === "room:status") {
          setRoom((prev) =>
            prev
              ? {
                  ...prev,
                  isLive: msg.isLive,
                  title: msg.title,
                  teacherLanguage: msg.teacherLanguage,
                  glossary: msg.glossary,
                  smartCorrection: msg.smartCorrection,
                }
              : prev
          );
          if (!msg.isLive && captureRef.current) {
            void stopMicCaptureOnly();
          }
          return;
        }

        if (msg.type === "room:presence") {
          setRoom((prev) =>
            prev
              ? {
                  ...prev,
                  studentCount: msg.studentCount,
                  languageCounts: msg.languageCounts,
                }
              : prev
          );
          return;
        }

        if (msg.type === "transcript:interim") {
          setRoom((prev) => (prev ? { ...prev, interimText: msg.text } : prev));
          return;
        }

        if (msg.type === "segment:created") {
          setRoom((prev) => {
            if (!prev) return prev;
            if (prev.segments.some((s) => s.id === msg.segment.id)) {
              return prev;
            }
            return {
              ...prev,
              segments: [...prev.segments, msg.segment],
            };
          });
          return;
        }

        if (msg.type === "segment:updated") {
          setRoom((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              segments: prev.segments.map((s) =>
                s.id === msg.id
                  ? {
                      ...s,
                      refinedText: msg.refinedText,
                      translations: msg.translations,
                      isRefining: msg.isRefining,
                    }
                  : s
              ),
            };
          });
          return;
        }

        if (msg.type === "segments:translations") {
          const updateMap = new Map(
            msg.updates.map((u) => [u.id, u.translations])
          );
          setRoom((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              segments: prev.segments.map((s) => {
                const next = updateMap.get(s.id);
                return next ? { ...s, translations: next } : s;
              }),
            };
          });
          return;
        }

        if (msg.type === "room:cleared") {
          setRoom((prev) =>
            prev ? { ...prev, segments: [], interimText: "" } : prev
          );
          return;
        }

        if (msg.type === "error") {
          setErrorMessage(msg.message);
          setIsStartingMic(false);
        }
      };

      ws.onclose = () => {
        if (intentionalCloseRef.current) return;
        setConnectionState("reconnecting");
        reconnectTimerRef.current = setTimeout(() => {
          const currentRole = activeRoleRef.current;
          const currentCode = activeCodeRef.current;
          if (!currentRole || !currentCode) return;
          const authValue =
            currentRole === "teacher"
              ? teacherSessionRef.current?.token ?? ""
              : studentLangRef.current;
          connectWs(currentRole, currentCode, authValue);
        }, 1500);
      };
    },
    [stopMicCaptureOnly]
  );

  const handleCreateRoom = useCallback(
    async (params: {
      title: string;
      teacherLanguage: TeacherSpeechLanguage;
      glossary: string;
    }) => {
      setIsCreating(true);
      setErrorMessage(null);
      try {
        const res = await fetch("/api/rooms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
        const data = (await res.json()) as {
          code: string;
          teacherToken: string;
          room: RoomSummary;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "No se pudo crear la sala.");
        }
        const session: SavedTeacherSession = {
          code: data.code,
          token: data.teacherToken,
        };
        sessionStorage.setItem(STORAGE_TEACHER_KEY, JSON.stringify(session));
        setTeacherSession(session);
        setRoom(data.room);
        setView("teacher");
        connectWs("teacher", data.code, data.teacherToken);
        void refreshAudioDevices();
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Error creando la sala."
        );
      } finally {
        setIsCreating(false);
      }
    },
    [connectWs, refreshAudioDevices]
  );

  const handleJoinStudent = useCallback(
    async (roomCode: string, lang: string) => {
      setIsJoining(true);
      setErrorMessage(null);
      try {
        const cleanCode = roomCode.trim().toUpperCase();
        const res = await fetch(`/api/rooms/${encodeURIComponent(cleanCode)}`);
        const data = (await res.json()) as { room?: RoomSummary; error?: string };
        if (!res.ok || !data.room) {
          throw new Error(
            data.error || "No existe ninguna clase activa con ese código."
          );
        }
        setStudentLang(lang);
        studentLangRef.current = lang;
        setRoom(data.room);
        setView("student");
        connectWs("student", cleanCode, lang);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "No se pudo entrar en la sala."
        );
      } finally {
        setIsJoining(false);
      }
    },
    [connectWs]
  );

  useEffect(() => {
    void fetch("/api/capabilities")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { elevenLabsEnabled?: boolean } | null) => {
        if (data?.elevenLabsEnabled) {
          setElevenLabsEnabled(true);
        }
      })
      .catch(() => {
        // ignore capabilities fetch error
      });

    const params = new URLSearchParams(window.location.search);
    const salaParam = params.get("sala")?.trim().toUpperCase();
    if (salaParam) {
      setInitialJoinCode(salaParam);
      void handleJoinStudent(salaParam, studentLangRef.current);
    }
    return () => {
      void disconnectWs();
      if (whisperWorkerRef.current) {
        whisperWorkerRef.current.terminate();
        whisperWorkerRef.current = null;
      }
    };
  }, [disconnectWs, handleJoinStudent]);

  const handleToggleMic = async () => {
    if (isMicActive) {
      await stopMicCaptureOnly();
      sendWs({ type: "teacher:stop_mic" });
      return;
    }

    setErrorMessage(null);
    setIsStartingMic(true);

    try {
      if (engine === "elevenlabs") {
        if (!elevenLabsEnabled) {
          throw new Error(
            "Para activar ElevenLabs Scribe v2, añade ELEVENLABS_API_KEY en Ajustes > Secrets y recarga la página."
          );
        }

        const capture = await startMicrophoneCapture({
          deviceId: selectedDeviceId || undefined,
          maxUtteranceFrames: 60,
          pauseFrames: 7,
          onLevel: (lvl) => setMicLevel(lvl),
          onUtteranceFloat32: (audio16k) => {
            const currentRoom = roomRef.current;
            const session = teacherSessionRef.current;
            if (!currentRoom || !session) return;
            const wavBase64 = float32ToWavBase64(audio16k, 16000);
            elevenLabsQueueRef.current = elevenLabsQueueRef.current
              .then(async () => {
                setIsSendingElevenLabs(true);
                const res = await fetch("/api/transcribe/elevenlabs", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    roomCode: currentRoom.code,
                    teacherToken: session.token,
                    wavBase64,
                  }),
                });
                if (!res.ok) {
                  const errData = (await res.json().catch(() => ({}))) as {
                    error?: string;
                  };
                  throw new Error(
                    errData.error || "Error transcribiendo con ElevenLabs."
                  );
                }
              })
              .catch((err) => {
                setErrorMessage(
                  err instanceof Error
                    ? err.message
                    : "Error conectando con ElevenLabs."
                );
              })
              .finally(() => {
                setIsSendingElevenLabs(false);
              });
          },
        });

        captureRef.current = capture;
        await refreshAudioDevices();
        sendWs({ type: "teacher:start_mic" });
        setIsMicActive(true);
      } else if (engine === "whisper-local") {
        const worker = ensureWhisperWorker();
        worker.postMessage({ type: "load" });

        const capture = await startMicrophoneCapture({
          deviceId: selectedDeviceId || undefined,
          onLevel: (lvl) => setMicLevel(lvl),
          onUtteranceFloat32: (audio16k) => {
            const currentLang = roomRef.current?.teacherLanguage ?? "es-ES";
            const id = crypto.randomUUID();
            worker.postMessage(
              { type: "transcribe", id, audio: audio16k, language: currentLang },
              [audio16k.buffer]
            );
          },
        });

        captureRef.current = capture;
        await refreshAudioDevices();
        sendWs({ type: "teacher:start_mic" });
        setIsMicActive(true);
      } else {
        // Browser native Web Speech API + RMS level monitor
        const capture = await startMicrophoneCapture({
          deviceId: selectedDeviceId || undefined,
          onLevel: (lvl) => setMicLevel(lvl),
        });
        captureRef.current = capture;
        await refreshAudioDevices();

        const speechCtrl = startBrowserSpeechRecognition({
          language: roomRef.current?.teacherLanguage ?? "es-ES",
          onInterim: (text) => {
            sendWs({ type: "teacher:interim", text });
          },
          onFinal: (text) => {
            const currentRoom = roomRef.current;
            const normalized = applyLocalGlossaryAndPunctuation(
              text,
              currentRoom?.glossary ?? "",
              currentRoom?.smartCorrection ?? true
            );
            if (normalized) {
              sendWs({ type: "teacher:commit_transcript", text: normalized });
            }
          },
          onError: (message) => {
            setErrorMessage(message);
          },
        });
        browserSpeechRef.current = speechCtrl;
        sendWs({ type: "teacher:start_mic" });
        setIsMicActive(true);
      }
    } catch (err) {
      await stopMicCaptureOnly();
      sendWs({ type: "teacher:stop_mic" });
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setErrorMessage(
          "Permiso de micrófono denegado. Permite el acceso al micrófono en tu navegador para empezar a transcribir."
        );
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "No se pudo iniciar el micrófono."
        );
      }
    } finally {
      setIsStartingMic(false);
    }
  };

  const handleLeaveToHome = async () => {
    await disconnectWs();
    setRoom(null);
    setView("home");
    if (window.location.search) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  };

  const handleSwitchToTeacher = async () => {
    if (view === "teacher" && room) return;
    if (teacherSession) {
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(teacherSession.code)}`
        );
        if (res.ok) {
          const data = (await res.json()) as { room: RoomSummary };
          setRoom(data.room);
          setView("teacher");
          connectWs("teacher", teacherSession.code, teacherSession.token);
          void refreshAudioDevices();
          return;
        }
      } catch {
        // fallback to home
      }
    }
    setView("home");
  };

  const handlePreviewStudentView = async () => {
    if (!room) return;
    const code = room.code;
    await stopMicCaptureOnly();
    sendWs({ type: "teacher:stop_mic" });
    setView("student");
    connectWs("student", code, studentLang);
  };

  const handlePrimaryHeaderAction = async () => {
    if (view === "home") {
      await handleCreateRoom({
        title: "Explicación de clase",
        teacherLanguage: "es-ES",
        glossary: "",
      });
    } else {
      await handleLeaveToHome();
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6 lg:px-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => void handleLeaveToHome()}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 dark:text-slate-50"
          >
            AulaVoz
          </button>

          <nav
            aria-label="Navegación principal"
            className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex dark:text-slate-300"
          >
            <button
              type="button"
              onClick={() => void handleLeaveToHome()}
              className={`whitespace-nowrap shrink-0 py-0.5 transition-colors hover:text-slate-900 dark:hover:text-white ${
                view === "home"
                  ? "border-b-2 border-sky-700 text-slate-900 dark:border-sky-400 dark:text-white"
                  : ""
              }`}
            >
              Inicio
            </button>
            <button
              type="button"
              onClick={() => void handleSwitchToTeacher()}
              className={`whitespace-nowrap shrink-0 py-0.5 transition-colors hover:text-slate-900 dark:hover:text-white ${
                view === "teacher"
                  ? "border-b-2 border-sky-700 text-slate-900 dark:border-sky-400 dark:text-white"
                  : ""
              }`}
            >
              Panel docente
            </button>
            <button
              type="button"
              onClick={() => {
                if (room) {
                  void handlePreviewStudentView();
                } else {
                  setView("home");
                }
              }}
              className={`whitespace-nowrap shrink-0 py-0.5 transition-colors hover:text-slate-900 dark:hover:text-white ${
                view === "student"
                  ? "border-b-2 border-sky-700 text-slate-900 dark:border-sky-400 dark:text-white"
                  : ""
              }`}
            >
              Vista alumno
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => void handlePrimaryHeaderAction()}
              disabled={isCreating}
              className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:opacity-60"
            >
              {view === "home" ? "Nueva clase" : "Finalizar vista"}
            </button>
          </div>
        </div>
      </header>

      {view === "home" && (
        <HomeView
          initialRoomCode={initialJoinCode}
          onCreateRoom={handleCreateRoom}
          onJoinStudent={handleJoinStudent}
          isCreating={isCreating}
          isJoining={isJoining}
          errorMessage={errorMessage}
        />
      )}

      {view === "teacher" && room && (
        <TeacherRoom
          room={room}
          isMicActive={isMicActive}
          isStartingMic={isStartingMic}
          micLevel={micLevel}
          audioDevices={audioDevices}
          selectedDeviceId={selectedDeviceId}
          onSelectDevice={setSelectedDeviceId}
          engine={engine}
          onChangeEngine={setEngine}
          browserSpeechSupported={browserSpeechSupported}
          elevenLabsEnabled={elevenLabsEnabled}
          isSendingElevenLabs={isSendingElevenLabs}
          onFlushUtterance={() => captureRef.current?.flushNow()}
          whisperStatus={whisperStatus}
          whisperProgress={whisperProgress}
          whisperBackend={whisperBackend}
          onToggleMic={() => void handleToggleMic()}
          onUpdateSettings={(settings) => {
            browserSpeechRef.current?.setLanguage(settings.teacherLanguage);
            sendWs({
              type: "teacher:update_settings",
              ...settings,
            });
          }}
          onAddNote={(text) => sendWs({ type: "teacher:add_note", text })}
          onEditSegment={(id, text) =>
            sendWs({ type: "teacher:edit_segment", id, text })
          }
          onClearBoard={() => sendWs({ type: "teacher:clear" })}
          onPreviewStudentView={() => void handlePreviewStudentView()}
          errorMessage={errorMessage}
          onDismissError={() => setErrorMessage(null)}
        />
      )}

      {view === "student" && room && (
        <StudentRoom
          room={room}
          selectedLang={studentLang}
          onChangeLang={(lang) => {
            setStudentLang(lang);
            studentLangRef.current = lang;
            sendWs({ type: "student:set_lang", lang });
          }}
          onLeave={() => void handleLeaveToHome()}
          isDark={isDark}
          onToggleDark={() => setIsDark((d) => !d)}
          connectionState={connectionState}
        />
      )}
    </div>
  );
}
