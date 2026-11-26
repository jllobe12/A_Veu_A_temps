export type TeacherSpeechLanguage = 'es-ES' | 'ca-ES' | 'en-US' | 'fr-FR' | 'auto';

export type TranscriptionEngine = 'whisper-local' | 'browser-live' | 'elevenlabs';

export interface LanguageOption {
  code: string;
  nameEs: string;
  nativeName: string;
  rtl?: boolean;
}

export const TEACHER_LANGUAGES: Array<{ code: TeacherSpeechLanguage; label: string }> = [
  { code: 'ca-ES', label: 'Català' },
  { code: 'es-ES', label: 'Castellà' },
  { code: 'en-US', label: 'Anglès' },
  { code: 'fr-FR', label: 'Francès' },
  { code: 'auto', label: 'Detecció automàtica' },
];

export const STUDENT_LANGUAGES: LanguageOption[] = [
  { code: 'none', nameEs: "Només text original de l'aula", nativeName: 'Original (sense traduir)' },
  { code: 'ca', nameEs: 'Català', nativeName: 'Català' },
  { code: 'es', nameEs: 'Castellà', nativeName: 'Español' },
  { code: 'ar', nameEs: 'Àrab', nativeName: 'العربية', rtl: true },
  { code: 'uk', nameEs: 'Ucraïnès', nativeName: 'Українська' },
  { code: 'ur', nameEs: 'Urdú', nativeName: 'اردو', rtl: true },
  { code: 'fr', nameEs: 'Francès', nativeName: 'Français' },
  { code: 'en', nameEs: 'Anglès', nativeName: 'English' },
  { code: 'ro', nameEs: 'Romanès', nativeName: 'Română' },
  { code: 'zh', nameEs: 'Xinès simplificat', nativeName: '简体中文' },
  { code: 'pt', nameEs: 'Portuguès', nativeName: 'Português' },
  { code: 'bn', nameEs: 'Bengalí', nativeName: 'বাংলা' },
  { code: 'ru', nameEs: 'Rus', nativeName: 'Русский' },
  { code: 'pa', nameEs: 'Panjabi', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'am', nameEs: 'Amhàric', nativeName: 'አማርኛ' },
  { code: 'it', nameEs: 'Italià', nativeName: 'Italiano' },
  { code: 'de', nameEs: 'Alemany', nativeName: 'Deutsch' },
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

export interface PublicRoomSummary {
  code: string;
  title: string;
  teacherLanguage: TeacherSpeechLanguage;
  isLive: boolean;
  studentCount: number;
  createdAt: number;
}

export type ServerWsMessage =
  | { type: 'lobby:rooms'; rooms: PublicRoomSummary[] }
  | { type: 'room:state'; room: RoomSummary }
  | { type: 'room:code_changed'; code: string }
  | { type: 'room:closed' }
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
  | { type: 'lobby:subscribe' }
  | { type: 'lobby:unsubscribe' }
  | { type: 'teacher:join'; roomCode: string; teacherToken: string }
  | { type: 'teacher:start_mic' }
  | { type: 'teacher:stop_mic' }
  | { type: 'teacher:interim'; text: string }
  | { type: 'teacher:commit_transcript'; text: string }
  | { type: 'teacher:update_settings'; title?: string; teacherLanguage?: TeacherSpeechLanguage; glossary?: string; smartCorrection?: boolean }
  | { type: 'teacher:set_code'; nextCode: string }
  | { type: 'teacher:close_room' }
  | { type: 'teacher:add_note'; text: string }
  | { type: 'teacher:edit_segment'; id: string; text: string }
  | { type: 'teacher:clear' }
  | { type: 'student:join'; roomCode: string; lang: string }
  | { type: 'student:set_lang'; lang: string };
