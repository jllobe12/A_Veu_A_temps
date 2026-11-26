import React, { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Check,
  Copy,
  Download,
  Edit3,
  Mic,
  MicOff,
  Radio,
  Send,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  STUDENT_LANGUAGES,
  TEACHER_LANGUAGES,
  type RoomSummary,
  type TeacherSpeechLanguage,
  type TranscriptionEngine,
} from "../types/classroom";

interface TeacherRoomProps {
  room: RoomSummary;
  isMicActive: boolean;
  isStartingMic: boolean;
  micLevel: number;
  audioDevices: MediaDeviceInfo[];
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
  engine: TranscriptionEngine;
  onChangeEngine: (engine: TranscriptionEngine) => void;
  browserSpeechSupported: boolean;
  elevenLabsEnabled: boolean;
  isSendingElevenLabs: boolean;
  onFlushUtterance: () => void;
  whisperStatus: "idle" | "loading" | "ready" | "error";
  whisperProgress: number;
  whisperBackend: string;
  onToggleMic: () => void;
  onUpdateSettings: (settings: {
    title: string;
    teacherLanguage: TeacherSpeechLanguage;
    glossary: string;
    smartCorrection: boolean;
  }) => void;
  onAddNote: (text: string) => void;
  onEditSegment: (id: string, text: string) => void;
  onClearBoard: () => void;
  onPreviewStudentView: () => void;
  onSetRoomCode: (nextCode: string) => void;
  onCloseRoom: () => void;
  isLocalMode?: boolean;
  errorMessage: string | null;
  onDismissError: () => void;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("ca-ES", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export const TeacherRoom: React.FC<TeacherRoomProps> = ({
  room,
  isMicActive,
  isStartingMic,
  micLevel,
  audioDevices,
  selectedDeviceId,
  onSelectDevice,
  engine,
  onChangeEngine,
  browserSpeechSupported,
  elevenLabsEnabled,
  isSendingElevenLabs,
  onFlushUtterance,
  whisperStatus,
  whisperProgress,
  whisperBackend,
  onToggleMic,
  onUpdateSettings,
  onAddNote,
  onEditSegment,
  onClearBoard,
  onPreviewStudentView,
  onSetRoomCode,
  onCloseRoom,
  isLocalMode = false,
  errorMessage,
  onDismissError,
}) => {
  const [titleDraft, setTitleDraft] = useState(room.title);
  const [langDraft, setLangDraft] = useState<TeacherSpeechLanguage>(
    room.teacherLanguage
  );
  const [glossaryDraft, setGlossaryDraft] = useState(room.glossary);
  const [smartDraft, setSmartDraft] = useState(room.smartCorrection);
  const [settingsSavedFeedback, setSettingsSavedFeedback] = useState(false);

  const [isEditingCode, setIsEditingCode] = useState(false);
  const [codeDraft, setCodeDraft] = useState(room.code);
  const [noteInput, setNoteInput] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCodeDraft(room.code);
    setIsEditingCode(false);
  }, [room.code]);

  useEffect(() => {
    setTitleDraft(room.title);
    setLangDraft(room.teacherLanguage);
    setGlossaryDraft(room.glossary);
    setSmartDraft(room.smartCorrection);
  }, [room.title, room.teacherLanguage, room.glossary, room.smartCorrection]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [room.segments.length, room.interimText]);

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}/?sala=${room.code}`;
  }, [room.code]);

  const langLookup = useMemo(
    () => new Map(STUDENT_LANGUAGES.map((l) => [l.code, l.nativeName])),
    []
  );

  const handleCopy = async (text: string, type: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === "code") {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      title: titleDraft,
      teacherLanguage: langDraft,
      glossary: glossaryDraft,
      smartCorrection: smartDraft,
    });
    setSettingsSavedFeedback(true);
    setTimeout(() => setSettingsSavedFeedback(false), 1800);
  };

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    onAddNote(noteInput.trim());
    setNoteInput("");
  };

  const handleDownloadTranscript = () => {
    const header = [
      `AulaVoz — ${room.title}`,
      `Codi de sala: ${room.code}`,
      `Data: ${new Date().toLocaleDateString("ca-ES")}`,
      "----------------------------------------",
      "",
    ].join("\n");

    const lines = room.segments.map((s) => {
      const prefix = s.kind === "note" ? "[Pissarra] " : "";
      return `[${formatTime(s.timestamp)}] ${prefix}${s.refinedText}`;
    });

    const blob = new Blob([header + lines.join("\n")], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `transcripcio-${room.code.toLowerCase()}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const activeLanguageEntries = Object.entries(room.languageCounts);

  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      {errorMessage && (
        <div
          role="alert"
          className="mb-5 flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Tancar avís"
            className="rounded p-1 hover:bg-red-100 dark:hover:bg-red-900/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Zona 1: Pissarra d'explicació en directe (~68%) */}
        <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-8">
          {/* Barra de control del micròfon */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-blue-50/40 px-5 py-4 sm:px-6 dark:border-slate-800 dark:bg-blue-950/20">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onToggleMic}
                disabled={isStartingMic}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  isMicActive
                    ? "bg-red-600 text-white hover:bg-red-700 focus-visible:outline-red-600"
                    : "bg-blue-600 text-white hover:bg-blue-700 focus-visible:outline-blue-600"
                } disabled:opacity-60`}
              >
                {isMicActive ? (
                  <>
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                    <span>Pausar micròfon</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {isStartingMic ? "Connectant..." : "Activar micròfon"}
                    </span>
                  </>
                )}
              </button>

              {isMicActive ? (
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <Radio className="h-4 w-4" aria-hidden="true" />
                  <span>EN DIRECTE</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                  <span>Micròfon en pausa</span>
                </div>
              )}

              {/* Mesurador d'àudio en temps real */}
              <div
                className="flex h-6 items-center gap-1 px-2"
                aria-label="Nivell d'entrada del micròfon"
              >
                {[0.08, 0.16, 0.26, 0.38, 0.52, 0.68, 0.84].map((threshold, i) => {
                  const active = isMicActive && micLevel >= threshold;
                  return (
                    <span
                      key={i}
                      className={`w-1.5 rounded-full transition-colors ${
                        active
                          ? threshold > 0.7
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                          : "bg-slate-200 dark:bg-slate-700"
                      }`}
                      style={{ height: `${10 + i * 2}px` }}
                    />
                  );
                })}
              </div>

              {isMicActive && engine !== "browser-live" && (
                <button
                  type="button"
                  onClick={onFlushUtterance}
                  className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50 whitespace-nowrap shrink-0 dark:border-blue-800 dark:bg-slate-800 dark:text-blue-300 dark:hover:bg-slate-700"
                >
                  Enviar frase ara
                </button>
              )}
            </div>

            {audioDevices.length > 0 && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="mic-device-select"
                  className="text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Entrada:
                </label>
                <select
                  id="mic-device-select"
                  value={selectedDeviceId}
                  onChange={(e) => onSelectDevice(e.target.value)}
                  disabled={isMicActive}
                  className="max-w-[210px] truncate rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  {audioDevices.map((dev, index) => (
                    <option key={dev.deviceId || index} value={dev.deviceId}>
                      {dev.label || `Micròfon ${index + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Selector de motor de veu */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 bg-slate-50/80 px-5 py-2.5 sm:px-6 dark:border-slate-800 dark:bg-slate-950/40">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Motor de veu:
              </span>
              <div
                className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/80 p-1 dark:bg-slate-800"
                role="tablist"
                aria-label="Motor de transcripció"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={engine === "browser-live"}
                  disabled={isMicActive || isStartingMic}
                  onClick={() => onChangeEngine("browser-live")}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-60 ${
                    engine === "browser-live"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  }`}
                >
                  Google / SpeechTexter
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={engine === "whisper-local"}
                  disabled={isMicActive || isStartingMic}
                  onClick={() => onChangeEngine("whisper-local")}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-60 ${
                    engine === "whisper-local"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  }`}
                >
                  Whisper IA Local
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={engine === "elevenlabs"}
                  disabled={isMicActive || isStartingMic}
                  onClick={() => onChangeEngine("elevenlabs")}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-60 ${
                    engine === "elevenlabs"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  }`}
                >
                  ElevenLabs Scribe v2
                </button>
              </div>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-400">
              {engine === "whisper-local" ? (
                whisperStatus === "loading" ? (
                  <div className="flex items-center gap-2.5">
                    <span className="tabular-nums text-blue-700 dark:text-blue-400">
                      Descarregant Whisper IA ({whisperProgress}%) · només la primera vegada
                    </span>
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className="h-full bg-blue-600 transition-all"
                        style={{
                          width: `${Math.min(100, Math.max(5, whisperProgress))}%`,
                        }}
                      />
                    </div>
                  </div>
                ) : whisperStatus === "ready" ? (
                  <span>
                    Whisper IA preparat al teu equip ·{" "}
                    {whisperBackend === "webgpu" ? "WebGPU" : "CPU"} · Sense límits
                  </span>
                ) : (
                  <span>
                    Gratuït · Model neuronal al teu equip sense límits
                  </span>
                )
              ) : engine === "elevenlabs" ? (
                elevenLabsEnabled ? (
                  <span className="text-blue-700 dark:text-blue-400">
                    {isSendingElevenLabs
                      ? "Transcrivint gravació amb ElevenLabs Scribe v2..."
                      : "ElevenLabs Scribe v2 actiu · Alta precisió en català i vocabulari"}
                  </span>
                ) : (
                  <span className="text-amber-700 dark:text-amber-400">
                    Configura ELEVENLABS_API_KEY a Configuració &gt; Secrets per activar-lo
                  </span>
                )
              ) : browserSpeechSupported ? (
                <span>
                  Gratuït · Motor de Google Chrome (com SpeechTexter) · Arrencada immediata
                </span>
              ) : (
                <span className="text-amber-700 dark:text-amber-400">
                  Requereix Chrome o Edge · En aquest navegador fes servir Whisper IA Local
                </span>
              )}
            </div>
          </div>

          {/* Pissarra de transcripció */}
          <div className="min-h-[420px] max-h-[60vh] overflow-y-auto px-5 py-6 sm:px-6">
            {room.segments.length === 0 && !room.interimText && (
              <div className="flex h-64 flex-col items-center justify-center text-center">
                <p className="font-display text-base font-semibold text-slate-800 dark:text-slate-200">
                  Tot a punt per transcriure la teva explicació
                </p>
                <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
                  Prem «Activar micròfon» i parla amb normalitat. Cada frase
                  apareixerà aquí i a les pantalles de l'alumnat a l'instant.
                </p>
              </div>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {room.segments.map((seg) => {
                const isEditing = editingId === seg.id;
                const translationCount = Object.keys(seg.translations).length;

                return (
                  <div
                    key={seg.id}
                    className={`group py-4 first:pt-0 ${
                      seg.kind === "note"
                        ? "rounded-lg bg-amber-50/70 px-3.5 py-3.5 my-2 dark:bg-amber-950/20"
                        : ""
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums">
                          {formatTime(seg.timestamp)}
                        </span>
                        {seg.kind === "note" && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-amber-700 dark:text-amber-400">
                              Nota escrita a la pissarra
                            </span>
                          </>
                        )}
                        {seg.isRefining && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-blue-700 dark:text-blue-400">
                              Traduint per a l'alumnat...
                            </span>
                          </>
                        )}
                        {!seg.isRefining && translationCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-700 tabular-nums dark:text-emerald-400">
                              Traduït a {translationCount}{" "}
                              {translationCount === 1 ? "idioma" : "idiomes"}
                            </span>
                          </>
                        )}
                      </div>

                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(seg.id);
                            setEditingText(seg.refinedText);
                          }}
                          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-slate-500 opacity-0 transition-opacity hover:bg-slate-100 hover:text-slate-900 group-hover:opacity-100 focus:opacity-100 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          <span>Corregir</span>
                        </button>
                      )}
                    </div>

                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (editingText.trim()) {
                            onEditSegment(seg.id, editingText.trim());
                          }
                          setEditingId(null);
                        }}
                        className="mt-1 flex flex-wrap items-center gap-2"
                      >
                        <input
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          autoFocus
                          className="min-w-[240px] flex-1 rounded-lg border border-blue-500 bg-white px-3 py-1.5 text-base text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
                        />
                        <button
                          type="submit"
                          className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          Desar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                        >
                          Cancel·lar
                        </button>
                      </form>
                    ) : (
                      <p className="text-lg leading-relaxed text-slate-900 dark:text-slate-100">
                        {seg.refinedText}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {room.interimText && (
              <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50/80 px-4 py-3 dark:border-blue-900/60 dark:bg-blue-950/30">
                <span className="mb-1 block text-xs font-semibold text-blue-700 dark:text-blue-400">
                  Transcrivint en directe
                </span>
                <p className="text-lg leading-relaxed text-slate-900 dark:text-slate-100">
                  {room.interimText}
                </p>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Barra ràpida de nota escrita */}
          <form
            onSubmit={handleSubmitNote}
            className="flex items-center gap-2 border-t border-slate-200 bg-amber-50/40 px-5 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-950/50"
          >
            <label htmlFor="quick-board-note" className="sr-only">
              Escriure paraula clau o avís a la pissarra
            </label>
            <input
              id="quick-board-note"
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Escriu una paraula clau, pàgina del llibre o avís per a tota la classe..."
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={!noteInput.trim()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-700 disabled:opacity-40 whitespace-nowrap shrink-0 dark:bg-amber-500 dark:text-slate-950"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Enviar</span>
            </button>
          </form>
        </section>

        {/* Zona 2: Control de l'aula i accés de l'alumnat (~32%) */}
        <aside className="space-y-5 lg:col-span-4">
          {/* Codi de sala i QR */}
          <div className="rounded-xl border border-emerald-200/80 bg-white p-5 dark:border-emerald-900/50 dark:bg-slate-900">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isLocalMode ? "Mode pissarra local" : "Accés de l'alumnat"}
            </h2>
            {isLocalMode ? (
              <>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Transcripció directa en aquest equip per projectar a l'aula. Per
                  compartir amb codis QR als mòbils de l'alumnat, publica amb{" "}
                  <strong>Deploy app (Cloud Run)</strong>.
                </p>
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={onPreviewStudentView}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                  >
                    <span>Vista lectura àmplia (projector)</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Dona aquest codi a l'alumnat o deixa que escanegin el QR. També veuran
                  aquesta classe a la llista en directe de l'inici.
                </p>

                <div className="mt-4 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      Codi de la classe
                    </span>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-3xl font-bold tracking-widest text-blue-700 tabular-nums dark:text-blue-400">
                        {room.code}
                      </span>
                      {!isEditingCode && (
                        <button
                          type="button"
                          onClick={() => {
                            setCodeDraft(room.code);
                            setIsEditingCode(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          <span>Canviar codi</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700">
                    <QRCodeSVG value={shareUrl} size={92} level="M" />
                  </div>
                </div>

                {isEditingCode && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = codeDraft
                        .trim()
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, "");
                      if (clean.length >= 3) {
                        onSetRoomCode(clean);
                        setIsEditingCode(false);
                      }
                    }}
                    className="mt-3 rounded-lg border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-900/60 dark:bg-blue-950/30"
                  >
                    <label
                      htmlFor="custom-room-code-input"
                      className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Nou codi per donar a la classe (3-10 lletres o números)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="custom-room-code-input"
                        type="text"
                        value={codeDraft}
                        onChange={(e) =>
                          setCodeDraft(
                            e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                          )
                        }
                        maxLength={10}
                        placeholder="Ex. ESO2B"
                        autoFocus
                        className="min-w-0 flex-1 rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 font-mono text-sm font-bold uppercase tracking-wider text-slate-900 focus:border-blue-600 focus:outline-none dark:border-blue-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        disabled={codeDraft.trim().length < 3}
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        Desar
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingCode(false)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        Cancel·lar
                      </button>
                    </div>
                  </form>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(room.code, "code")}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {copiedCode ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedCode ? "Codi copiat" : "Copiar codi"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopy(shareUrl, "link")}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {copiedLink ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedLink ? "Enllaç copiat" : "Copiar enllaç"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onPreviewStudentView}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                  >
                    <span>Veure com a alumne</span>
                  </button>
                </div>

                {/* Presència en línia */}
                <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                  <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="tabular-nums">
                      {room.studentCount}{" "}
                      {room.studentCount === 1
                        ? "alumne connectat"
                        : "alumnes connectats"}
                    </span>
                  </div>
                  {activeLanguageEntries.length > 0 && (
                    <p className="mt-1.5 leading-relaxed">
                      {activeLanguageEntries.map(([code, count], idx) => (
                        <React.Fragment key={code}>
                          {idx > 0 && <span aria-hidden="true"> · </span>}
                          <span className="tabular-nums">
                            {count} {langLookup.get(code) ?? code}
                          </span>
                        </React.Fragment>
                      ))}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Ajustos de precisió i vocabulari */}
          <form
            onSubmit={handleSaveSettings}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Precisió de la transcripció
            </h2>

            <div className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="setting-title"
                  className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Tema de la classe
                </label>
                <input
                  id="setting-title"
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="setting-lang"
                  className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Idioma en què parles
                </label>
                <select
                  id="setting-lang"
                  value={langDraft}
                  onChange={(e) =>
                    setLangDraft(e.target.value as TeacherSpeechLanguage)
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {TEACHER_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="setting-glossary"
                  className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Vocabulari de l'assignatura (termes clau)
                </label>
                <textarea
                  id="setting-glossary"
                  rows={2}
                  value={glossaryDraft}
                  onChange={(e) => setGlossaryDraft(e.target.value)}
                  placeholder="Ex. sintagma nominal, hipotenusa, fotosíntesi..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={smartDraft}
                  onChange={(e) => setSmartDraft(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>
                  Ajustar puntuació i vocabulari tècnic mantenint exactament les meves
                  paraules
                </span>
              </label>

              <button
                type="submit"
                className="inline-flex min-h-[38px] w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                {settingsSavedFeedback ? "Canvis aplicats" : "Aplicar canvis"}
              </button>
            </div>
          </form>

          {/* Exportar i netejar */}
          <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={handleDownloadTranscript}
              disabled={room.segments.length === 0}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Descarregar transcripció (.txt)</span>
            </button>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                disabled={room.segments.length === 0}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Netejar pissarra</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearBoard();
                    setConfirmClear(false);
                  }}
                  className="flex-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Confirmar esborrat
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel·lar
                </button>
              </div>
            )}

            {!isLocalMode && (
              <button
                type="button"
                onClick={onCloseRoom}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50/70 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300 dark:hover:bg-red-950/60"
              >
                <span>Tancar classe i treure de la llista</span>
              </button>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
};
