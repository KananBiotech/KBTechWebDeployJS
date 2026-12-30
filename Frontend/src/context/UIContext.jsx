import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Info, RefreshCw, X } from "lucide-react";

const UIContext = createContext(null);
const APP_MODE_KEY = "kbtech-app-mode";

function detectInitialAppMode() {
  if (typeof window === "undefined") return false;
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    window.navigator?.standalone === true;
  if (isStandalone) return true;
  try {
    const param = new URLSearchParams(window.location.search).get("mode");
    if (param === "app") {
      window.sessionStorage.setItem(APP_MODE_KEY, "1");
      return true;
    }
    if (param === "web") {
      window.sessionStorage.removeItem(APP_MODE_KEY);
      return false;
    }
    return window.sessionStorage.getItem(APP_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

export function UIProvider({ children }) {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [toast, setToast] = useState(null);
  const [isAppMode] = useState(detectInitialAppMode);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const [waitingWorker, setWaitingWorker] = useState(null);
  const [updateBannerOpen, setUpdateBannerOpen] = useState(false);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [isAppInstalled, setIsAppInstalled] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia?.("(display-mode: standalone)")?.matches ||
      window.navigator?.standalone === true
    );
  });
  const toastTimer = useRef(null);

  const isIos = useMemo(() => {
    if (typeof window === "undefined") return false;
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent || "");
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    const onAppInstalled = () => {
      setIsAppInstalled(true);
      setDeferredInstallPrompt(null);
    };
    const onUpdateAvailable = (e) => {
      const reg = e?.detail || window.__kbtechSwReg;
      if (reg?.waiting) {
        setWaitingWorker(reg.waiting);
        setUpdateBannerOpen(true);
      }
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    window.addEventListener("kbtech:update-available", onUpdateAvailable);
    if (window.__kbtechSwReg?.waiting) {
      setWaitingWorker(window.__kbtechSwReg.waiting);
      setUpdateBannerOpen(true);
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
      window.removeEventListener("kbtech:update-available", onUpdateAvailable);
    };
  }, []);

  const openChat = useCallback((draft = "") => {
    setChatDraft(draft);
    setChatOpen(true);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = null;
    setToast(null);
  }, []);

  const showToast = useCallback((message, options = {}) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    const id = Date.now();
    const { title = "Notification", type = "success", duration = 6500 } = options;
    setToast({ id, title, message, type });
    toastTimer.current = setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
      toastTimer.current = null;
    }, duration);
  }, []);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const checkForAppUpdate = useCallback(async () => {
    try {
      const reg = window.__kbtechSwReg || (await navigator.serviceWorker?.getRegistration?.());
      if (!reg) {
        showToast("You're on the latest version.", { title: "App up to date", type: "info" });
        return false;
      }
      await reg.update();
      if (reg.waiting) {
        setWaitingWorker(reg.waiting);
        setUpdateBannerOpen(true);
        return true;
      }
      showToast("Your KBTech app is already up to date.", { title: "Up to date" });
      return false;
    } catch {
      showToast("Could not check for updates right now. Try again online.", {
        title: "Update check",
        type: "info",
      });
      return false;
    }
  }, [showToast]);

  const applyAppUpdate = useCallback(async () => {
    setUpdatingApp(true);
    try {
      const target = waitingWorker || window.__kbtechSwReg?.waiting;
      if (target) {
        target.postMessage({ type: "SKIP_WAITING" });
        // Safety fallback reload in case controllerchange doesn't fire within 2.5s
        window.setTimeout(() => window.location.reload(), 2500);
        return;
      }
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      window.location.reload();
    } catch {
      window.location.reload();
    }
  }, [waitingWorker]);

  const promptInstallApp = useCallback(async () => {
    if (!deferredInstallPrompt) return { outcome: "unavailable" };
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice.catch(() => ({ outcome: "dismissed" }));
    if (choice?.outcome === "accepted") {
      setIsAppInstalled(true);
      setDeferredInstallPrompt(null);
    }
    return choice || { outcome: "dismissed" };
  }, [deferredInstallPrompt]);

  const value = useMemo(
    () => ({
      chatOpen,
      setChatOpen,
      chatDraft,
      setChatDraft,
      openChat,
      showToast,
      dismissToast,
      canInstallApp: Boolean(deferredInstallPrompt),
      isAppInstalled,
      isAppMode,
      isIos,
      promptInstallApp,
      updateAvailable: Boolean(waitingWorker),
      checkForAppUpdate,
      applyAppUpdate,
    }),
    [
      chatOpen,
      chatDraft,
      openChat,
      showToast,
      dismissToast,
      deferredInstallPrompt,
      isAppInstalled,
      isAppMode,
      isIos,
      promptInstallApp,
      waitingWorker,
      checkForAppUpdate,
      applyAppUpdate,
    ],
  );

  const ToastIcon = toast?.type === "error" ? CircleAlert : toast?.type === "info" ? Info : CircleCheck;
  const accent = toast?.type === "error" ? "bg-red-500" : toast?.type === "info" ? "bg-sky-500" : "bg-emerald";

  return (
    <UIContext.Provider value={value}>
      {children}
      {updateBannerOpen && (
        <div
          role="status"
          aria-live="polite"
          className="pop-in fixed top-4 right-4 left-4 z-[115] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-mint/30 bg-ink px-4 py-3 text-cream shadow-2xl md:top-auto md:right-6 md:bottom-6 md:left-auto"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-mint/15 text-mint">
            <RefreshCw className={`size-4 ${updatingApp ? "animate-spin" : ""}`} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-cream">New KBTech update ready</p>
            <p className="text-[11px] text-cream/65">Tap Update to get the latest features.</p>
          </div>
          <button
            type="button"
            disabled={updatingApp}
            onClick={applyAppUpdate}
            className="h-8 shrink-0 rounded-full bg-mint px-3.5 text-[11px] font-bold text-ink transition-colors hover:bg-cream disabled:opacity-60"
          >
            {updatingApp ? "Updating..." : "Update Now"}
          </button>
          <button
            type="button"
            aria-label="Dismiss update notification"
            onClick={() => setUpdateBannerOpen(false)}
            className="grid size-7 shrink-0 place-items-center rounded-full text-cream/50 hover:bg-cream/10 hover:text-cream"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
      {toast && (
        <div
          role={toast.type === "error" ? "alert" : "status"}
          aria-live={toast.type === "error" ? "assertive" : "polite"}
          className="pop-in fixed right-4 top-4 z-[110] flex w-[calc(100%-2rem)] max-w-sm gap-3 overflow-hidden rounded-2xl border border-ink/10 bg-white p-4 pr-3 text-ink shadow-[0_20px_60px_-20px_rgba(7,17,14,0.35)]"
        >
          <span className={`w-1 shrink-0 self-stretch rounded-full ${accent}`} aria-hidden="true" />
          <ToastIcon className={`mt-0.5 size-5 shrink-0 ${toast.type === "error" ? "text-red-600" : toast.type === "info" ? "text-sky-600" : "text-emerald"}`} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{toast.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-ink/65">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="grid size-8 shrink-0 place-items-center rounded-lg text-ink/45 transition-colors hover:bg-ink/5 hover:text-ink"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </UIContext.Provider>
  );
}

export function useUI() {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error("useUI must be used inside UIProvider");
  return ctx;
}
