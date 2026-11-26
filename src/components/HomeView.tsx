import React, { useState } from "react";
import { ArrowRight, Headphones, Mic, Languages, QrCode, CheckCircle2 } from "lucide-react";
import {
  STUDENT_LANGUAGES,
  TEACHER_LANGUAGES,
  type TeacherSpeechLanguage,
} from "../types/classroom";

interface HomeViewProps {
  initialRoomCode?: string;
  onCreateRoom: (params: {
    title: string;
    teacherLanguage: TeacherSpeechLanguage;
    glossary: string;
  }) => Promise<void>;
  onJoinStudent: (roomCode: string, lang: string) => Promise<void>;
  isCreating: boolean;
  isJoining: boolean;
  errorMessage: string | null;
}

export const HomeView: React.FC<HomeViewProps> = ({
  initialRoomCode = "",
  onCreateRoom,
  onJoinStudent,
  isCreating,
  isJoining,
  errorMessage,
}) => {
  const [title, setTitle] = useState("Explicación de clase");
  const [teacherLanguage, setTeacherLanguage] =
    useState<TeacherSpeechLanguage>("es-ES");
  const [glossary, setGlossary] = useState("");

  const [studentCode, setStudentCode] = useState(initialRoomCode);
  const [studentLang, setStudentLang] = useState("ar");

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreateRoom({ title, teacherLanguage, glossary });
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentCode.trim()) return;
    await onJoinStudent(studentCode.trim().toUpperCase(), studentLang);
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
      <section className="mb-12 max-w-3xl">
        <p className="mb-3 text-sm font-medium text-sky-700 dark:text-sky-400">
          Aula de acogida · Educación Secundaria
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-slate-50">
          Tu voz en el aula, transcrita con fidelidad y comprensible al instante
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
          Conecta tu micrófono y explica con naturalidad. AulaVoz transcribe palabra a
          palabra lo que dices en directo y permite que cada alumno del aula de acogida
          lo lea en la lengua del centro y en su propio idioma desde su pantalla.
        </p>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="mb-8 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200"
        >
          {errorMessage}
        </div>
      )}

      <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Panel Docente */}
        <form
          onSubmit={handleTeacherSubmit}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                <Mic className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                  Soy profesor o profesora
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Crea una sala, conecta el micrófono y proyecta o comparte el código
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="lesson-title"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Materia o tema de la explicación
                </label>
                <input
                  id="lesson-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Biología · La fotosíntesis"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="teacher-lang"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Idioma en el que vas a explicar
                </label>
                <select
                  id="teacher-lang"
                  value={teacherLanguage}
                  onChange={(e) =>
                    setTeacherLanguage(e.target.value as TeacherSpeechLanguage)
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {TEACHER_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="lesson-glossary"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Vocabulario clave de la asignatura (opcional)
                </label>
                <input
                  id="lesson-glossary"
                  type="text"
                  value={glossary}
                  onChange={(e) => setGlossary(e.target.value)}
                  placeholder="Ej. cloroplasto, estoma, dióxido de carbono, savia elaborada"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                />
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  Ayuda a que los términos técnicos de tu materia se escriban sin errores.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-2">
            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              <span>{isCreating ? "Preparando sala..." : "Abrir sala de clase"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>

        {/* Panel Alumnado */}
        <form
          onSubmit={handleStudentSubmit}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Headphones className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                  Soy alumno o alumna
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Introduce el código de la pizarra para seguir la clase
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="student-room-code"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Código de la sala
                </label>
                <input
                  id="student-room-code"
                  type="text"
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value.toUpperCase())}
                  placeholder="A7K4M2"
                  maxLength={8}
                  required
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-lg font-semibold uppercase tracking-widest text-slate-900 placeholder-slate-400 tabular-nums focus:border-sky-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="student-lang"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Idioma de lectura / Tu idioma
                </label>
                <select
                  id="student-lang"
                  value={studentLang}
                  onChange={(e) => setStudentLang(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {STUDENT_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeName} — {lang.nameEs}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-2">
            <button
              type="submit"
              disabled={isJoining || !studentCode.trim()}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              <span>{isJoining ? "Conectando..." : "Entrar en la clase"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </section>

      <section
        id="como-funciona"
        className="mt-14 border-t border-slate-200 pt-10 dark:border-slate-800"
      >
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <CheckCircle2 className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <span>01. Transcripción fiel en directo</span>
            </div>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Procesamiento de audio en tiempo real con ajuste contextual de puntuación y
              vocabulario de la asignatura para evitar palabras inventadas.
            </p>
          </div>
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <QrCode className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <span>02. Acceso inmediato con QR o código</span>
            </div>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Cada alumno escanea el código desde su móvil, tableta o Chromebook sin
              necesidad de crear cuentas ni instalar programas.
            </p>
          </div>
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Languages className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <span>03. Lectura bilingüe simultánea</span>
            </div>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Muestra la frase exacta en la lengua de la clase junto a la traducción en
              el idioma materno de cada estudiante para facilitar la inmersión.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
};
