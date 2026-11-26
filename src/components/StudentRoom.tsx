import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  Languages,
  LogOut,
  Moon,
  Radio,
  Sun,
  Volume2,
  PauseCircle,
} from "lucide-react";
import {
  STUDENT_LANGUAGES,
  type RoomSummary,
} from "../types/classroom";

type DisplayMode = "bilingual" | "original" | "translated";

interface StudentRoomProps {
  room: RoomSummary;
  selectedLang: string;
  onChangeLang: (lang: string) => void;
  onLeave: () => void;
  isDark: boolean;
  onToggleDark: () => void;
  connectionState: "connecting" | "connected" | "reconnecting";
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const StudentRoom: React.FC<StudentRoomProps> = ({
  room,
  selectedLang,
  onChangeLang,
  onLeave,
  isDark,
  onToggleDark,
  connectionState,
}) => {
  const [displayMode, setDisplayMode] = useState<DisplayMode>("bilingual");
  const [fontSize, setFontSize] = useState<number>(20);
  const [autoScroll, setAutoScroll] = useState(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const selectedLangInfo = useMemo(
    () => STUDENT_LANGUAGES.find((l) => l.code === selectedLang),
    [selectedLang]
  );

  const effectiveDisplayMode: DisplayMode =
    selectedLang === "none" ? "original" : displayMode;

  useEffect(() => {
    if (autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [room.segments, room.interimText, autoScroll]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAutoScroll(distanceFromBottom < 90);
  };

  const speakText = (text: string, langCode: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    if (langCode && langCode !== "none") {
      utterance.lang = langCode;
    }
    window.speechSynthesis.speak(utterance);
  };

  const teacherBaseLang =
    room.teacherLanguage === "auto"
      ? "es"
      : room.teacherLanguage.split("-")[0];

  return (
    <div className="flex h-[calc(100vh-65px)] flex-col bg-slate-50 dark:bg-slate-950">
      {/* Compact student control bar */}
      <div className="border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-mono font-semibold tracking-wider text-slate-900 tabular-nums dark:text-slate-100">
              {room.code}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
              ·
            </span>
            <span className="max-w-[200px] truncate font-medium text-slate-700 sm:max-w-xs dark:text-slate-200">
              {room.title}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
              ·
            </span>
            {room.isLive ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                <span>En directo</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>En pausa</span>
              </span>
            )}
            {connectionState === "reconnecting" && (
              <span className="text-xs text-amber-700 dark:text-amber-400">
                Reconectando...
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Language picker */}
            <label className="sr-only" htmlFor="student-view-lang">
              Idioma de traducción
            </label>
            <div className="relative flex items-center">
              <Languages
                className="pointer-events-none absolute left-2.5 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <select
                id="student-view-lang"
                value={selectedLang}
                onChange={(e) => onChangeLang(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {STUDENT_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeName} ({l.nameEs})
                  </option>
                ))}
              </select>
            </div>

            {/* Display mode segmented tabs */}
            {selectedLang !== "none" && (
              <div
                className="hidden items-center gap-1 rounded-lg bg-slate-100 p-1 sm:flex dark:bg-slate-800"
                role="tablist"
                aria-label="Modo de visualización"
              >
                {(
                  [
                    { id: "bilingual", label: "Bilingüe" },
                    { id: "original", label: "Solo aula" },
                    { id: "translated", label: "Mi idioma" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={displayMode === tab.id}
                    onClick={() => setDisplayMode(tab.id)}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      displayMode === tab.id
                        ? "bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            {/* Font size controls */}
            <div className="flex items-center rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.max(15, s - 2))}
                aria-label="Reducir tamaño de texto"
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                A-
              </button>
              <span className="border-x border-slate-200 px-2 font-mono text-xs text-slate-500 tabular-nums dark:border-slate-700 dark:text-slate-400">
                {fontSize}
              </span>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.min(34, s + 2))}
                aria-label="Aumentar tamaño de texto"
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                A+
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {isDark ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onLeave}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main distraction-free reading stage */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="relative flex-1 overflow-y-auto px-4 py-8 sm:px-8"
      >
        <div className="mx-auto max-w-4xl">
          {room.segments.length === 0 && !room.interimText && (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
              <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Conectado a la clase
              </p>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                En cuanto el profesor o la profesora hable por el micrófono, sus palabras
                aparecerán aquí en tiempo real.
              </p>
            </div>
          )}

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {room.segments.map((seg) => {
              const translatedText =
                selectedLang !== "none" ? seg.translations[selectedLang] : undefined;
              const showOriginal =
                effectiveDisplayMode === "bilingual" ||
                effectiveDisplayMode === "original";
              const showTranslation =
                (effectiveDisplayMode === "bilingual" ||
                  effectiveDisplayMode === "translated") &&
                selectedLang !== "none";

              return (
                <article key={seg.id} className="py-5 first:pt-0">
                  <div className="mb-2 flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums">
                        {formatTime(seg.timestamp)}
                      </span>
                      {seg.kind === "note" && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-sky-700 dark:text-sky-400">
                            Nota en la pizarra
                          </span>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        speakText(
                          translatedText || seg.refinedText,
                          translatedText ? selectedLang : teacherBaseLang
                        )
                      }
                      aria-label="Escuchar frase en voz alta"
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Escuchar</span>
                    </button>
                  </div>

                  {showOriginal && (
                    <p
                      style={{ fontSize: `${fontSize}px`, lineHeight: 1.55 }}
                      className="font-medium text-slate-900 dark:text-slate-50"
                    >
                      {seg.refinedText}
                    </p>
                  )}

                  {showTranslation && (
                    <div
                      dir={selectedLangInfo?.rtl ? "rtl" : "ltr"}
                      className={showOriginal ? "mt-2.5" : ""}
                    >
                      {translatedText ? (
                        <p
                          style={{
                            fontSize: `${
                              effectiveDisplayMode === "translated"
                                ? fontSize
                                : Math.max(15, fontSize - 2)
                            }px`,
                            lineHeight: 1.6,
                          }}
                          className={
                            effectiveDisplayMode === "translated"
                              ? "font-medium text-slate-900 dark:text-slate-50"
                              : "text-sky-800 dark:text-sky-300"
                          }
                        >
                          {translatedText}
                        </p>
                      ) : (
                        <p className="text-sm text-slate-400 dark:text-slate-500">
                          {seg.isRefining
                            ? "Traduciendo..."
                            : "Traducción no disponible para este fragmento."}
                        </p>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Live partial words as teacher is speaking */}
          {room.interimText && (
            <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50/70 p-5 dark:border-sky-900/60 dark:bg-sky-950/30">
              <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-sky-700 dark:text-sky-400">
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hablando ahora</span>
              </div>
              <p
                style={{ fontSize: `${fontSize}px`, lineHeight: 1.55 }}
                className="font-medium text-slate-900 dark:text-slate-100"
              >
                {room.interimText}
              </p>
            </div>
          )}

          <div ref={bottomRef} className="h-8" />
        </div>

        {!autoScroll && (
          <div className="sticky bottom-4 flex justify-center">
            <button
              type="button"
              onClick={() => {
                setAutoScroll(true);
                bottomRef.current?.scrollIntoView({ behavior: "smooth" });
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-md hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
            >
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ir al directo</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
