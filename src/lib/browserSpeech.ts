import type { TeacherSpeechLanguage } from "../types/classroom";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isBrowserSpeechSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export interface BrowserSpeechController {
  stop: () => void;
  setLanguage: (language: TeacherSpeechLanguage) => void;
}

export function startBrowserSpeechRecognition(options: {
  language: TeacherSpeechLanguage;
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
}): BrowserSpeechController {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    throw new Error(
      "El motor de Google / SpeechTexter requereix Google Chrome o Microsoft Edge. En aquest navegador pots fer servir Whisper IA Local."
    );
  }

  let active = true;
  let currentLanguage: TeacherSpeechLanguage = options.language;
  let recognition: SpeechRecognitionInstanceLike | null = null;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;
  let stallTimer: ReturnType<typeof setTimeout> | null = null;
  let lastInterimText = "";

  const clearTimers = () => {
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
    if (stallTimer) {
      clearTimeout(stallTimer);
      stallTimer = null;
    }
  };

  const scheduleStallCommit = () => {
    if (stallTimer) clearTimeout(stallTimer);
    if (lastInterimText.length < 95) return;
    stallTimer = setTimeout(() => {
      if (active && lastInterimText.length >= 95) {
        try {
          recognition?.stop();
        } catch {
          // ignore
        }
      }
    }, 1700);
  };

  const startSession = () => {
    if (!active) return;
    const rec = new Ctor();
    recognition = rec;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.lang =
      currentLanguage === "auto"
        ? navigator.language || "ca-ES"
        : currentLanguage;

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      if (!active) return;
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript ?? "";
        if (result.isFinal) {
          const cleanFinal = transcript.trim();
          if (cleanFinal) {
            lastInterimText = "";
            if (stallTimer) {
              clearTimeout(stallTimer);
              stallTimer = null;
            }
            options.onInterim("");
            options.onFinal(cleanFinal);
          }
        } else {
          interim += transcript;
        }
      }
      const cleanInterim = interim.trim();
      if (cleanInterim !== lastInterimText) {
        lastInterimText = cleanInterim;
        options.onInterim(cleanInterim);
        scheduleStallCommit();
      }
    };

    rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (!active) return;
      if (event.error === "no-speech" || event.error === "aborted") {
        return;
      }
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        active = false;
        clearTimers();
        options.onError(
          "Permís de micròfon o servei de veu bloquejat al navegador. Permet el micròfon o fes servir Whisper IA Local."
        );
        return;
      }
      if (event.error === "network") {
        options.onError(
          "El motor Google / SpeechTexter ha perdut la connexió a internet. Revisa la xarxa o canvia a Whisper IA Local."
        );
      }
    };

    rec.onend = () => {
      if (!active) return;
      if (stallTimer) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
      if (lastInterimText) {
        options.onFinal(lastInterimText);
        lastInterimText = "";
        options.onInterim("");
      }
      restartTimer = setTimeout(() => {
        if (active) {
          try {
            startSession();
          } catch {
            // ignore transient restart errors
          }
        }
      }, 60);
    };

    try {
      rec.start();
    } catch {
      // already started
    }
  };

  startSession();

  return {
    setLanguage: (nextLang: TeacherSpeechLanguage) => {
      if (nextLang === currentLanguage) return;
      currentLanguage = nextLang;
      if (active && recognition) {
        try {
          recognition.stop();
        } catch {
          // ignore
        }
      }
    },
    stop: () => {
      active = false;
      clearTimers();
      if (lastInterimText) {
        options.onFinal(lastInterimText);
        lastInterimText = "";
      }
      options.onInterim("");
      try {
        recognition?.stop();
      } catch {
        // ignore
      }
      recognition = null;
    },
  };
}
