import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { LANGUAGES, TRANSLATIONS } from "../i18n/translations.js";
import { useAuth } from "./AuthContext.jsx";

const API_URL = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const LANG_KEY = "kbtech-language";
const VISITOR_KEY = "kbtech-visitor-id";

function validLang(code) {
  return code === "bn" || code === "hi" ? code : "en";
}

function getVisitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `vis-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

function readStoredLang() {
  try {
    const raw = localStorage.getItem(LANG_KEY);
    return raw ? validLang(raw) : "en";
  } catch {
    return "en";
  }
}

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const { user, updateUser } = useAuth();
  const [language, setLanguageState] = useState(readStoredLang);

  // Reflect chosen language on <html lang="..."> for fonts and accessibility.
  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem(LANG_KEY, language);
    } catch {
      // Ignore storage errors
    }
  }, [language]);

  // On mount / sign-in change, load saved preference from MongoDB database.
  useEffect(() => {
    let cancelled = false;
    const loadFromDB = async () => {
      if (user?.language) {
        const userLang = validLang(user.language);
        if (!cancelled) setLanguageState(userLang);
        return;
      }
      const token = localStorage.getItem("access_token") || sessionStorage.getItem("access_token");
      const visitorId = getVisitorId();
      try {
        const qs = visitorId ? `?visitor_id=${encodeURIComponent(visitorId)}` : "";
        const res = await fetch(`${API_URL}/api/auth/language/${qs}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data?.language && data.stored_in !== "default") {
          setLanguageState(validLang(data.language));
        }
      } catch {
        // Keep localStorage preference when offline
      }
    };
    loadFromDB();
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.language]);

  const setLanguage = useCallback(
    async (nextCode) => {
      const code = validLang(nextCode);
      setLanguageState(code);
      try {
        localStorage.setItem(LANG_KEY, code);
      } catch {
        // Ignore storage errors
      }

      const token = localStorage.getItem("access_token") || sessionStorage.getItem("access_token");
      const visitorId = getVisitorId();
      try {
        const res = await fetch(`${API_URL}/api/auth/language/`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ language: code, visitor_id: visitorId }),
        });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data?.user && updateUser) {
            updateUser(data.user);
          }
        }
      } catch {
        // Local state stays updated even if backend is temporarily unreachable
      }
    },
    [updateUser],
  );

  const t = useCallback(
    (key, fallback) => {
      const dict = TRANSLATIONS[language] || TRANSLATIONS.en;
      return dict[key] ?? TRANSLATIONS.en[key] ?? fallback ?? key;
    },
    [language],
  );

  const value = useMemo(
    () => ({ language, setLanguage, t, languages: LANGUAGES }),
    [language, setLanguage, t],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used inside LanguageProvider");
  return ctx;
}
