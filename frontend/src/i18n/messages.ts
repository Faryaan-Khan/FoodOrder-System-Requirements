import en from './messages.en.json';
import ms from './messages.ms.json';

export type Language = 'en' | 'ms';
export type MessageKey = keyof typeof en;

// NFR14: both files hold the same keys. A key missing from either file fails
// the type check, so the build stops before a screen can show a bare key.
const msHasEveryKey: Record<MessageKey, string> = ms;
const enHasEveryKey: Record<keyof typeof ms, string> = en;

export const messages: Record<Language, Record<MessageKey, string>> = { en: enHasEveryKey, ms: msHasEveryKey };
