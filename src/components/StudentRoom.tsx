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
import { STUDENT_LANGUAGES, type RoomSummary } from "../types/classroom";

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
  return new Date(ts).toLocaleTimeString("ca-ES", {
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
    room.teacherLanguage === "auto" ? "ca" : room.teacherLanguage.split("-")[0];

  return (
    <div className="flex h-[calc(100vh-65px)] flex-col bg-slate-50 dark:bg-slate-950">
      {/* Barra compacta de lectura per a l'alumnat */}
      <div className="border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-mono font-bold tracking-wider text-blue-700 tabular-nums dark:text-blue-400">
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
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                <span>En directe</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>En pausa</span>
              </span>
            )}
            {connectionState === "reconnecting" && (
              <span className="text-xs text-amber-700 dark:text-amber-400">
                Reconnectant...
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Selector d'idioma */}
            <label className="sr-only" htmlFor="student-view-lang">
              Idioma de traducció
            </label>
            <div className="relative flex items-center">
              <Languages
                className="pointer-events-none absolute left-2.5 h-4 w-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <select
                id="student-view-lang"
                value={selectedLang}
                onChange={(e) => onChangeLang(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs font-medium text-slate-800 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {STUDENT_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeName} ({l.nameEs})
                  </option>
                ))}
              </select>
            </div>

            {/* Pestanyes de mode de visualització */}
            {selectedLang !== "none" && (
              <div
                className="hidden items-center gap-1 rounded-lg bg-slate-100 p-1 sm:flex dark:bg-slate-800"
                role="tablist"
                aria-label="Mode de visualització"
              >
                {(
                  [
                    { id: "bilingual", label: "Bilingüe" },
                    { id: "original", label: "Només aula" },
                    { id: "translated", label: "El meu idioma" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={displayMode === tab.id}
                    onClick={() => setDisplayMode(tab.id)}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                      displayMode === tab.id
                        ? "bg-blue-600 text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            {/* Mida de lletra */}
            <div className="flex items-center rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.max(15, s - 2))}
                aria-label="Reduir mida del text"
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
                aria-label="Augmentar mida del text"
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                A+
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label={isDark ? "Canviar a mode clar" : "Canviar a mode fosc"}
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
              <span>Sortir</span>
            </button>
          </div>
        </div>
      </div>

      {/* Zona principal de lectura sense distraccions */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="relative flex-1 overflow-y-auto px-4 py-8 sm:px-8"
      >
        <div className="mx-auto max-w-4xl">
          {room.segments.length === 0 && !room.interimText && (
            <div className="rounded-xl border border-emerald-200 bg-white p-8 text-center dark:border-emerald-900/50 dark:bg-slate-900">
              <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Connectat a la classe
              </p>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Tan aviat com el professor o la professora parli pel micròfon, les seves
                paraules apareixeran aquí en temps real.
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
                <article
                  key={seg.id}
                  className={`py-5 first:pt-0 ${
                    seg.kind === "note"
                      ? "my-2 rounded-xl bg-amber-50/80 px-4 py-4 dark:bg-amber-950/20"
                      : ""
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums">
                        {formatTime(seg.timestamp)}
                      </span>
                      {seg.kind === "note" && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-amber-700 dark:text-amber-400">
                            Nota a la pissarra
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
                      aria-label="Escoltar frase en veu alta"
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-500 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-300"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Escoltar</span>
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
                              : "font-medium text-blue-700 dark:text-blue-300"
                          }
                        >
                          {translatedText}
                        </p>
                      ) : (
                        <p className="text-sm text-slate-400 dark:text-slate-500">
                          {seg.isRefining
                            ? "Traduint..."
                            : "Traducció no disponible per a aquest fragment."}
                        </p>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Paraules en directe mentre el professor parla */}
          {room.interimText && (
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/80 p-5 dark:border-blue-900/60 dark:bg-blue-950/30">
              <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Parlant ara</span>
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
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-md hover:bg-blue-700"
            >
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Anar al directe</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
