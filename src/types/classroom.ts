export type TeacherSpeechLanguage = 'es-ES' | 'ca-ES' | 'en-US' | 'fr-FR' | 'auto';

export type TranscriptionEngine = 'whisper-local' | 'browser-live' | 'elevenlabs';

export interface LanguageOption {
  code: string;
  nameEs: string;
  nativeName: string;
  rtl?: boolean;
}

export const TEACHER_LANGUAGES: Array<{ code: TeacherSpeechLanguage; label: string }> = [
  { code: 'es-ES', label: 'Español (España / Latinoamérica)' },
  { code: 'ca-ES', label: 'Català' },
  { code: 'en-US', label: 'English' },
  { code: 'fr-FR', label: 'Français' },
  { code: 'auto', label: 'Detección automática' },
];

export const STUDENT_LANGUAGES: LanguageOption[] = [
  { code: 'none', nameEs: 'Solo texto original del aula', nativeName: 'Original (sin traducir)' },
  { code: 'es', nameEs: 'Español', nativeName: 'Español' },
  { code: 'ca', nameEs: 'Catalán', nativeName: 'Català' },
  { code: 'ar', nameEs: 'Árabe', nativeName: 'العربية', rtl: true },
  { code: 'uk', nameEs: 'Ucraniano', nativeName: 'Українська' },
  { code: 'ur', nameEs: 'Urdu', nativeName: 'اردو', rtl: true },
  { code: 'fr', nameEs: 'Francés', nativeName: 'Français' },
  { code: 'en', nameEs: 'Inglés', nativeName: 'English' },
  { code: 'ro', nameEs: 'Rumano', nativeName: 'Română' },
  { code: 'zh', nameEs: 'Chino simplificado', nativeName: '简体中文' },
  { code: 'pt', nameEs: 'Portugués', nativeName: 'Português' },
  { code: 'bn', nameEs: 'Bengalí', nativeName: 'বাংলা' },
  { code: 'ru', nameEs: 'Ruso', nativeName: 'Русский' },
  { code: 'pa', nameEs: 'Punyabí', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'am', nameEs: 'Amhárico', nativeName: 'አማርኛ' },
  { code: 'it', nameEs: 'Italiano', nativeName: 'Italiano' },
  { code: 'de', nameEs: 'Alemán', nativeName: 'Deutsch' },
];

export interface TranscriptSegment {
  id: string;
  originalText: string;
  refinedText: string;
  translations: Record<string, string>;
  timestamp: number;
  kind: 'speech' | 'note';
  isRefining?: boolean;
}

export interface RoomSummary {
  code: string;
  title: string;
  teacherLanguage: TeacherSpeechLanguage;
  glossary: string;
  smartCorrection: boolean;
  isLive: boolean;
  interimText: string;
  segments: TranscriptSegment[];
  studentCount: number;
  languageCounts: Record<string, number>;
}

export type ServerWsMessage =
  | { type: 'room:state'; room: RoomSummary }
  | { type: 'room:status'; isLive: boolean; title: string; teacherLanguage: TeacherSpeechLanguage; glossary: string; smartCorrection: boolean }
  | { type: 'room:presence'; studentCount: number; languageCounts: Record<string, number> }
  | { type: 'room:cleared' }
  | { type: 'teacher:mic_ready' }
  | { type: 'transcript:interim'; text: string }
  | { type: 'segment:created'; segment: TranscriptSegment }
  | { type: 'segment:updated'; id: string; refinedText: string; translations: Record<string, string>; isRefining?: boolean }
  | { type: 'segments:translations'; updates: Array<{ id: string; translations: Record<string, string> }> }
  | { type: 'error'; message: string; code?: string };

export type ClientWsMessage =
  | { type: 'teacher:join'; roomCode: string; teacherToken: string }
  | { type: 'teacher:start_mic' }
  | { type: 'teacher:stop_mic' }
  | { type: 'teacher:interim'; text: string }
  | { type: 'teacher:commit_transcript'; text: string }
  | { type: 'teacher:update_settings'; title?: string; teacherLanguage?: TeacherSpeechLanguage; glossary?: string; smartCorrection?: boolean }
  | { type: 'teacher:add_note'; text: string }
  | { type: 'teacher:edit_segment'; id: string; text: string }
  | { type: 'teacher:clear' }
  | { type: 'student:join'; roomCode: string; lang: string }
  | { type: 'student:set_lang'; lang: string };
