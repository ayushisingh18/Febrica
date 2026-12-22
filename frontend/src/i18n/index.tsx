import React, { createContext, useContext, useEffect, useState } from 'react';
import { en, type TranslationSchema } from './en';
import { hi } from './hi';

export type Language = 'en' | 'hi';

const LANG_KEY = 'febrica_lang';
const RESOURCES: Record<Language, TranslationSchema> = { en, hi };

interface LanguageContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (path: string, vars?: Record<string, string | number>) => string;
  dict: TranslationSchema;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

function getNestedValue(obj: unknown, path: string): string {
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (typeof current === 'object' && current !== null && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return path;
    }
  }
  return typeof current === 'string' ? current : path;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'hi' ? 'hi' : 'en';
  });

  const setLang = (next: Language) => {
    setLangState(next);
    localStorage.setItem(LANG_KEY, next);
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const dict = RESOURCES[lang];

  const t = (path: string, vars?: Record<string, string | number>) => {
    let str = getNestedValue(dict, path);
    if (str === path) {
      str = getNestedValue(en, path);
    }
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang, t, dict }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useTranslation must be used inside LanguageProvider');
  }
  return ctx;
}
