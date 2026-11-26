import React, { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Headphones,
  Languages,
  PauseCircle,
  QrCode,
  Radio,
  Users,
} from "lucide-react";
import {
  STUDENT_LANGUAGES,
  TEACHER_LANGUAGES,
  type PublicRoomSummary,
  type TeacherSpeechLanguage,
} from "../types/classroom";

interface HomeViewProps {
  initialRoomCode?: string;
  activeRooms: PublicRoomSummary[];
  onCreateRoom: (params: {
    title: string;
    teacherLanguage: TeacherSpeechLanguage;
    glossary: string;
    customCode?: string;
  }) => Promise<void>;
  onJoinStudent: (roomCode: string, lang: string) => Promise<void>;
  onOpenLocalBoard?: (params: {
    title: string;
    teacherLanguage: TeacherSpeechLanguage;
    glossary: string;
  }) => void;
  backendStaticOnly?: boolean;
  isCreating: boolean;
  isJoining: boolean;
  errorMessage: string | null;
}

const TEACHER_LANG_SHORT: Record<TeacherSpeechLanguage, string> = {
  "ca-ES": "Català",
  "es-ES": "Castellà",
  "en-US": "Anglès",
  "fr-FR": "Francès",
  auto: "Automàtic",
};

export const HomeView: React.FC<HomeViewProps> = ({
  initialRoomCode = "",
  activeRooms,
  onCreateRoom,
  onJoinStudent,
  onOpenLocalBoard,
  backendStaticOnly = false,
  isCreating,
  isJoining,
  errorMessage,
}) => {
  const [title, setTitle] = useState("Explicació de classe");
  const [teacherLanguage, setTeacherLanguage] =
    useState<TeacherSpeechLanguage>("ca-ES");
  const [glossary, setGlossary] = useState("");
  const [customCode, setCustomCode] = useState("");

  const [studentCode, setStudentCode] = useState(initialRoomCode);
  const [studentLang, setStudentLang] = useState("ar");

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreateRoom({
      title,
      teacherLanguage,
      glossary,
      customCode: customCode.trim() || undefined,
    });
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentCode.trim()) return;
    await onJoinStudent(studentCode.trim().toUpperCase(), studentLang);
  };

  return (
    <main className="classroom-grid min-h-[calc(100vh-65px)] w-full bg-[#fbbc04] text-slate-950 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:py-10">
        {/* Capçalera alegre d'aula ESO */}
        <section className="mx-auto mb-8 max-w-3xl text-center">
          <p className="mb-2 text-sm font-bold tracking-tight text-slate-900/85 dark:text-amber-300">
            Aula d'acollida · Educació Secundària (ESO)
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-5xl dark:text-slate-50">
            La teva veu a l'aula, transcrita i entenedora per a tothom
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base leading-relaxed text-slate-900/90 dark:text-slate-300">
            L'alumnat segueix l'explicació en directe des de la pissarra en la llengua
            del centre i en el seu propi idioma.
          </p>
        </section>

        {backendStaticOnly && (
          <div
            role="status"
            className="mx-auto mb-6 flex max-w-4xl flex-col justify-between gap-4 rounded-xl border-2 border-slate-900/20 bg-[#fffdf7] px-5 py-4 text-sm text-slate-900 shadow-sm sm:flex-row sm:items-center dark:border-amber-800/70 dark:bg-slate-900 dark:text-amber-100"
          >
            <div className="space-y-1">
              <p className="font-semibold">
                Estàs obrint la versió estàtica compartida (sense servidor de sales actiu)
              </p>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-amber-200/90">
                Per connectar mòbils o Chromebooks de l'alumnat amb codi QR i traduir en
                directe, publica l'aplicació amb <strong>Deploy app (Cloud Run)</strong>.
                També pots utilitzar ara mateix la transcripció gratuïta en aquest
                ordinador per projectar-la a l'aula.
              </p>
            </div>
            {onOpenLocalBoard && (
              <button
                type="button"
                onClick={() =>
                  onOpenLocalBoard({ title, teacherLanguage, glossary })
                }
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
              >
                Obrir pissarra local (projector)
              </button>
            )}
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mx-auto mb-6 max-w-4xl rounded-xl border-2 border-red-700 bg-white px-4 py-3 text-sm font-medium text-red-800 shadow-sm dark:border-red-800 dark:bg-red-950/80 dark:text-red-200"
          >
            {errorMessage}
          </div>
        )}

        {/* ZONA PRINCIPAL GRAN A DALT: PISSARRA PER A L'ALUMNAT */}
        <section
          aria-label="Entrada de l'alumnat a la pissarra"
          className="mx-auto max-w-4xl"
        >
          <div className="rounded-2xl border-2 border-[#5c3a1b] bg-[#8b5a2b] p-3 shadow-[0_14px_30px_rgba(69,39,10,0.28)] sm:p-4">
            <div className="chalkboard-surface rounded-xl border border-[#2c6e58]/60 px-6 py-8 text-white sm:px-10 sm:py-9">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3.5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#fbbc04]/40 bg-[#fbbc04]/15 text-[#fbbc04]">
                    <Headphones className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                      Soc alumne o alumna
                    </h2>
                    <p className="mt-0.5 text-sm text-emerald-100/90 sm:text-base">
                      Escriu el codi de la classe o toca directament una de les classes
                      obertes
                    </p>
                  </div>
                </div>
              </div>

              <form
                onSubmit={handleStudentSubmit}
                className="mt-6 grid grid-cols-1 items-end gap-4 md:grid-cols-12"
              >
                <div className="md:col-span-4">
                  <label
                    htmlFor="student-room-code"
                    className="mb-2 block text-sm font-semibold text-[#fef08a]"
                  >
                    Codi de la sala
                  </label>
                  <input
                    id="student-room-code"
                    type="text"
                    value={studentCode}
                    onChange={(e) =>
                      setStudentCode(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                      )
                    }
                    placeholder="Ex. ESO2B"
                    maxLength={10}
                    required
                    className="min-h-[52px] w-full rounded-xl border-2 border-emerald-200/40 bg-white px-4 py-2.5 font-mono text-2xl font-bold uppercase tracking-widest text-slate-950 placeholder-slate-400 tabular-nums focus:border-[#fbbc04] focus:outline-none focus:ring-2 focus:ring-[#fbbc04]/40"
                  />
                </div>

                <div className="md:col-span-5">
                  <label
                    htmlFor="student-lang"
                    className="mb-2 block text-sm font-semibold text-[#fef08a]"
                  >
                    Idioma de lectura / El teu idioma
                  </label>
                  <select
                    id="student-lang"
                    value={studentLang}
                    onChange={(e) => setStudentLang(e.target.value)}
                    className="min-h-[52px] w-full rounded-xl border-2 border-emerald-200/40 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-950 focus:border-[#fbbc04] focus:outline-none focus:ring-2 focus:ring-[#fbbc04]/40"
                  >
                    {STUDENT_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.nativeName} — {lang.nameEs}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3">
                  <button
                    type="submit"
                    disabled={isJoining || !studentCode.trim()}
                    className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#fbbc04] px-5 py-3 text-sm font-bold text-slate-950 shadow-md transition-colors hover:bg-yellow-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbbc04] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
                  >
                    <span>{isJoining ? "Connectant..." : "Entrar a la classe"}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </form>

              {/* Llista en temps real de classes obertes a la pissarra */}
              <div className="mt-7 border-t border-white/15 pt-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[#fef08a]">
                    Classes que s'estan fent ara ({activeRooms.length})
                  </h3>
                  <span className="text-xs text-emerald-100/80">
                    Actualització en temps real · Tria el teu idioma a dalt i clica per
                    entrar
                  </span>
                </div>

                {activeRooms.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-white/25 bg-black/15 px-4 py-4 text-sm text-emerald-100/85">
                    Encara no hi ha cap classe oberta en aquest moment. Quan el
                    professorat n'obri una, apareixerà aquí a l'instant.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {activeRooms.map((item) => (
                      <button
                        key={item.code}
                        type="button"
                        disabled={isJoining}
                        onClick={() => void onJoinStudent(item.code, studentLang)}
                        className="group flex items-center justify-between gap-3 rounded-xl border border-emerald-200/30 bg-black/20 px-4 py-3 text-left transition-colors hover:border-[#fbbc04] hover:bg-black/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbbc04] disabled:opacity-60"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-bold tracking-wider text-[#fbbc04] tabular-nums">
                              {item.code}
                            </span>
                            <span aria-hidden="true" className="text-white/40">
                              ·
                            </span>
                            {item.isLive ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                                <Radio className="h-3 w-3" aria-hidden="true" />
                                <span>En directe</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-emerald-100/75">
                                <PauseCircle className="h-3 w-3" aria-hidden="true" />
                                <span>En espera</span>
                              </span>
                            )}
                            <span aria-hidden="true" className="text-white/40">
                              ·
                            </span>
                            <span className="inline-flex items-center gap-1 text-emerald-100/80 tabular-nums">
                              <Users className="h-3 w-3" aria-hidden="true" />
                              <span>{item.studentCount}</span>
                            </span>
                          </div>

                          <p className="mt-1 truncate font-display text-base font-bold text-white">
                            {item.title}
                          </p>
                          <p className="text-xs text-emerald-100/75">
                            Llengua:{" "}
                            {TEACHER_LANG_SHORT[item.teacherLanguage] ??
                              item.teacherLanguage}
                          </p>
                        </div>

                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#fbbc04] px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors group-hover:bg-yellow-300 whitespace-nowrap">
                          <span>Entrar</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Safata inferior de la pissarra amb guixos i esborrador */}
              <div
                aria-hidden="true"
                className="mt-6 flex items-center justify-between border-t border-white/15 pt-3 text-xs text-emerald-100/70"
              >
                <div className="flex items-center gap-2">
                  <span className="h-2 w-7 rounded-sm bg-white/90" />
                  <span className="h-2 w-6 rounded-sm bg-[#fbbc04]" />
                  <span className="h-2 w-5 rounded-sm bg-sky-300" />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-3 w-10 rounded-sm border border-[#5c3a1b] bg-[#b87a44]" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ZONA SECUNDÀRIA MÉS PETITA A BAIX: LLIBRE OBERT PER AL PROFESSORAT */}
        <section
          aria-label="Creació de sala per al professorat"
          className="mx-auto mt-10 max-w-2xl"
        >
          <form
            onSubmit={handleTeacherSubmit}
            className="relative rounded-2xl border-2 border-blue-900 bg-blue-700 p-2 shadow-[0_12px_24px_rgba(30,58,138,0.22)] sm:p-2.5"
          >
            {/* Punt de llibre vermell */}
            <div
              aria-hidden="true"
              className="absolute right-8 -top-1.5 z-10 h-6 w-3.5 rounded-b-sm bg-rose-600 shadow-sm"
            />

            <div className="book-pages-surface grid grid-cols-1 overflow-hidden rounded-xl border border-amber-200 shadow-[0_4px_0_#e5d8b8] md:grid-cols-2">
              {/* Pàgina esquerra del llibre */}
              <div className="flex flex-col justify-between p-5 text-slate-900 md:border-r md:border-amber-200/90 md:shadow-[inset_-12px_0_18px_-14px_rgba(120,90,40,0.22)]">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                      <BookOpen className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900">
                        Soc professor o professora
                      </h2>
                      <p className="text-xs text-slate-600">
                        Obre la sala i dona el codi a la classe
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <div>
                      <label
                        htmlFor="lesson-title"
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Matèria o tema
                      </label>
                      <input
                        id="lesson-title"
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Ex. Biologia · La fotosíntesi"
                        className="w-full rounded-lg border border-amber-300/90 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="teacher-lang"
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Idioma en què explicaràs
                      </label>
                      <select
                        id="teacher-lang"
                        value={teacherLanguage}
                        onChange={(e) =>
                          setTeacherLanguage(e.target.value as TeacherSpeechLanguage)
                        }
                        className="w-full rounded-lg border border-amber-300/90 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      >
                        {TEACHER_LANGUAGES.map((lang) => (
                          <option key={lang.code} value={lang.code}>
                            {lang.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <p className="mt-4 font-mono text-[11px] text-slate-400 tabular-nums">
                  Pàg. 1
                </p>
              </div>

              {/* Pàgina dreta del llibre */}
              <div className="flex flex-col justify-between border-t border-amber-200/80 p-5 text-slate-900 md:border-t-0 md:shadow-[inset_12px_0_18px_-14px_rgba(120,90,40,0.22)]">
                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="lesson-custom-code"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Codi de la classe (opcional)
                    </label>
                    <input
                      id="lesson-custom-code"
                      type="text"
                      value={customCode}
                      onChange={(e) =>
                        setCustomCode(
                          e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                        )
                      }
                      maxLength={10}
                      placeholder="Automàtic o ex. ESO2B"
                      className="w-full rounded-lg border border-amber-300/90 bg-white px-3 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="lesson-glossary"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Vocabulari clau (opcional)
                    </label>
                    <textarea
                      id="lesson-glossary"
                      rows={2}
                      value={glossary}
                      onChange={(e) => setGlossary(e.target.value)}
                      placeholder="Ex. cloroplast, estoma, fotosíntesi"
                      className="w-full rounded-lg border border-amber-300/90 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <button
                    type="submit"
                    disabled={isCreating}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span>
                      {isCreating ? "Preparant sala..." : "Obrir sala de classe"}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <p className="mt-3 text-right font-mono text-[11px] text-slate-400 tabular-nums">
                    Pàg. 2
                  </p>
                </div>
              </div>
            </div>
          </form>
        </section>

        {/* Guia breu de funcionament */}
        <section id="com-funciona" className="mx-auto mt-10 max-w-4xl pt-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-slate-900/15 bg-[#fffdf7] p-4 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
              <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-blue-700 dark:text-blue-400">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>01. Transcripció en directe</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Reconeixement continu en català i castellà amb puntuació i vocabulari
                propi de l'assignatura.
              </p>
            </div>

            <div className="rounded-xl border border-slate-900/15 bg-[#fffdf7] p-4 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
              <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                <QrCode className="h-4 w-4" aria-hidden="true" />
                <span>02. Accés amb llista, codi o QR</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                L'alumnat entra a l'instant tocant la classe a la pissarra, amb el codi o
                escanejant el QR.
              </p>
            </div>

            <div className="rounded-xl border border-slate-900/15 bg-[#fffdf7] p-4 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
              <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-rose-700 dark:text-rose-400">
                <Languages className="h-4 w-4" aria-hidden="true" />
                <span>03. Lectura bilingüe</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Mostra la frase exacta de l'aula juntament amb la traducció a la llengua
                materna de cada estudiant.
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};
