'use client';

import React, { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import {
  getLanguageSnapshot,
  getServerLanguageSnapshot,
  migrateLanguagePreference,
  saveLanguagePreference,
  subscribeToLanguageChanges,
} from './language-storage';
import { dictionary, type Language } from './translations';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
  t: (key: string) => key,
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const language = useSyncExternalStore(
    subscribeToLanguageChanges,
    getLanguageSnapshot,
    getServerLanguageSnapshot
  );

  useEffect(() => migrateLanguagePreference(), []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = (lang: Language) => {
    saveLanguagePreference(lang);
  };

  const t = (key: string): string => dictionary[key]?.[language] ?? dictionary[key]?.en ?? key;

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
