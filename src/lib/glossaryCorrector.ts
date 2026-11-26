function stripAccents(input: string): string {
  return input.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const DICTATION_PUNCTUATION_COMMANDS: Array<[RegExp, string]> = [
  [/\bpunto y seguido\b/gi, "."],
  [/\bpunto y aparte\b/gi, "."],
  [/\bpunt i seguit\b/gi, "."],
  [/\bpunt i a part\b/gi, "."],
  [/\bsigno de interrogación\b/gi, "?"],
  [/\bsigne d'interrogació\b/gi, "?"],
  [/\bsigno de exclamación\b/gi, "!"],
  [/\bsigne d'exclamació\b/gi, "!"],
];

export function applyLocalGlossaryAndPunctuation(
  rawText: string,
  glossary: string,
  applyCorrection: boolean
): string {
  let text = rawText.replace(/\s+/g, " ").trim();
  if (!text) return "";

  if (applyCorrection) {
    for (const [pattern, mark] of DICTATION_PUNCTUATION_COMMANDS) {
      text = text.replace(pattern, mark);
    }
  }

  if (applyCorrection && glossary.trim()) {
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
        const words = text.split(/(\s+|[.,;:!?¿¡()]+)/);
        for (let i = 0; i < words.length; i++) {
          const token = words[i];
          if (stripAccents(token).toLowerCase() === normalizedTerm) {
            words[i] = term;
          }
        }
        text = words.join("");
      }
    }
  }

  if (applyCorrection) {
    text = text.replace(/\s+([.,;:!?])/g, "$1");
    text = text.replace(/\s+/g, " ").trim();
    if (text) {
      text = text.charAt(0).toUpperCase() + text.slice(1);
    }
  }

  return text;
}
