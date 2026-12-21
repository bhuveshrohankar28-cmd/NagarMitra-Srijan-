import type { Language } from './translations';

const LANGUAGE_STORAGE_KEY = 'nagarmitra_lang';
const LEGACY_LANGUAGE_STORAGE_KEY = 'civicpulse_lang';
const LANGUAGE_CHANGE_EVENT = 'nagarmitra-language-change';

function isLanguage(value: string | null): value is Language {
  return value === 'en' || value === 'hi' || value === 'mr';
}

export function getLanguageSnapshot(): Language {
  const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (isLanguage(saved)) return saved;

  const legacySaved = window.localStorage.getItem(LEGACY_LANGUAGE_STORAGE_KEY);
  return isLanguage(legacySaved) ? legacySaved : 'en';
}

export function migrateLanguagePreference(): void {
  const current = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  const legacy = window.localStorage.getItem(LEGACY_LANGUAGE_STORAGE_KEY);
  if (!isLanguage(current) && isLanguage(legacy)) {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, legacy);
  }
  if (legacy !== null) window.localStorage.removeItem(LEGACY_LANGUAGE_STORAGE_KEY);
}

export function subscribeToLanguageChanges(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  window.addEventListener(LANGUAGE_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(LANGUAGE_CHANGE_EVENT, onChange);
  };
}

export function getServerLanguageSnapshot(): Language {
  return 'en';
}

export function saveLanguagePreference(language: Language): void {
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  window.localStorage.removeItem(LEGACY_LANGUAGE_STORAGE_KEY);
  window.dispatchEvent(new Event(LANGUAGE_CHANGE_EVENT));
}
