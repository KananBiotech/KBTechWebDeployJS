import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CircleAlert, CircleCheck, Info, RefreshCw, X } from "lucide-react";
import { useAuth } from "./AuthContext.jsx";
import { fetchCommunityOrders, fetchLatestCommunityListings } from "../services/community.js";
import {
  clearOrderNotificationSnapshot,
  diffAndBuildNewProductNotifications,
  diffAndBuildOrderNotifications,
  getNotificationPermission,
  getNotificationPreference,
  getStoredProductSnapshot,
  notifyAppUpdateAvailable,
  queryServiceWorkerVersion,
  requestAppNotificationPermission,
  sendAppNotification,
  sendServerTestPush,
  setNotificationPreference,
  syncWebPushSubscription,
  unsubscribeDeviceFromWebPush,
} from "../services/notifications.js";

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
  const { user } = useAuth();
  const navigate = useNavigate();
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [toast, setToast] = useState(null);
  const [isAppMode] = useState(detectInitialAppMode);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const [waitingWorker, setWaitingWorker] = useState(null);
  const [updateBannerOpen, setUpdateBannerOpen] = useState(false);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState(getNotificationPermission);
  const [notificationPref, setNotificationPref] = useState(getNotificationPreference);
  const [backgroundPushActive, setBackgroundPushActive] = useState(false);
  const [isAppInstalled, setIsAppInstalled] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia?.("(display-mode: standalone)")?.matches ||
      window.navigator?.standalone === true
    );
  });
  const toastTimer = useRef(null);
  const checkingOrdersRef = useRef(false);
  const checkingProductsRef = useRef(false);

  const notificationsEnabled = notificationPermission === "granted" && notificationPref;

  const isIos = useMemo(() => {
    if (typeof window === "undefined") return false;
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent || "");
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
    const {
      title = "Notification",
      type = "success",
      duration = 6500,
      notify = false,
      url = "/app?mode=app",
      tag,
      notifType = "general",
      image = "",
      requireInteraction = false,
      actionLabel = "",
      onAction = null,
    } = options;
    setToast({ id, title, message, type, actionLabel, onAction });
    toastTimer.current = setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
      toastTimer.current = null;
    }, duration);

    if (notify) {
      sendAppNotification({
        title,
        body: message,
        tag: tag || `kbtech-${notifType}-${id}`,
        url,
        type: notifType,
        image,
        requireInteraction,
      }).catch(() => {});
    }
  }, []);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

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

  const handleUpdateReady = useCallback(async (worker) => {
    if (!worker) return;
    setWaitingWorker(worker);
    setUpdateBannerOpen(true);
    const version = await queryServiceWorkerVersion(worker);
    await notifyAppUpdateAvailable(version);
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
      showToast("KBTech App installed! Enable notifications for order & update alerts.", {
        title: "App Installed",
        notify: true,
        url: "/app?mode=app",
        notifType: "installed",
      });
    };
    const onUpdateAvailable = (e) => {
      const reg = e?.detail || window.__kbtechSwReg;
      if (reg?.waiting) {
        handleUpdateReady(reg.waiting);
      }
    };
    const onSwMessage = (event) => {
      if (event.data?.type === "KBTECH_APPLY_UPDATE") {
        applyAppUpdate();
      } else if (event.data?.type === "KBTECH_NAVIGATE" && event.data?.url) {
        try {
          const parsed = new URL(event.data.url, window.location.origin);
          if (parsed.origin === window.location.origin) {
            navigate(`${parsed.pathname}${parsed.search}`);
          }
        } catch {
          // ignore malformed URL
        }
      }
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    window.addEventListener("kbtech:update-available", onUpdateAvailable);
    navigator.serviceWorker?.addEventListener("message", onSwMessage);

    if (window.__kbtechSwReg?.waiting) {
      handleUpdateReady(window.__kbtechSwReg.waiting);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
      window.removeEventListener("kbtech:update-available", onUpdateAvailable);
      navigator.serviceWorker?.removeEventListener("message", onSwMessage);
    };
  }, [applyAppUpdate, handleUpdateReady, navigate, showToast]);

  // Sync permission state when returning to the app (e.g., after changing Android settings)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncPermission = () => setNotificationPermission(getNotificationPermission());
    document.addEventListener("visibilitychange", syncPermission);
    return () => document.removeEventListener("visibilitychange", syncPermission);
  }, []);

  // Automatically register/sync background Web Push subscription on app load, login/logout,
  // app resume, and reconnect so Android & iOS phones receive notifications even when CLOSED.
  useEffect(() => {
    if (!notificationsEnabled) {
      setBackgroundPushActive(false);
      return;
    }
    let cancelled = false;
    const syncPush = async () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const res = await syncWebPushSubscription().catch(() => ({ ok: false }));
      if (!cancelled) {
        setBackgroundPushActive(Boolean(res?.ok));
      }
    };
    syncPush();
    const onResume = () => {
      if (document.visibilityState === "visible") syncPush();
    };
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("online", syncPush);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("online", syncPush);
    };
  }, [notificationsEnabled, user?.id]);

  // Poll orders gently for signed-in users so sellers get notified when someone buys
  // and buyers get notified when order status changes.
  useEffect(() => {
    if (!user?.id) {
      clearOrderNotificationSnapshot();
      return;
    }

    let cancelled = false;
    const checkOrdersForNotifications = async () => {
      if (cancelled || checkingOrdersRef.current) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      checkingOrdersRef.current = true;
      try {
        const data = await fetchCommunityOrders("all");
        if (cancelled) return;
        const events = diffAndBuildOrderNotifications({
          userId: user.id,
          buyerOrders: data?.buyer_orders || [],
          sellerOrders: data?.seller_orders || [],
        });
        for (const ev of events) {
          showToast(ev.body, {
            title: ev.title,
            type: ev.type === "order-cancelled" ? "info" : "success",
            notify: true,
            url: ev.url,
            tag: ev.tag,
            notifType: ev.type,
            requireInteraction: Boolean(ev.requireInteraction),
          });
        }
      } catch {
        // Silent background check; ignore transient offline errors
      } finally {
        checkingOrdersRef.current = false;
      }
    };

    checkOrdersForNotifications();
    const interval = window.setInterval(checkOrdersForNotifications, 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") checkOrdersForNotifications();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", checkOrdersForNotifications);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", checkOrdersForNotifications);
    };
  }, [showToast, user?.id]);

  // Broadcast new fish product alerts to ALL Android, iOS, and Web app users
  // (both signed-in and guest buyers; backend respects guest privacy redaction).
  useEffect(() => {
    let cancelled = false;
    const checkNewProducts = async () => {
      if (cancelled || checkingProductsRef.current) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      checkingProductsRef.current = true;
      try {
        const snapshot = getStoredProductSnapshot();
        const data = await fetchLatestCommunityListings({
          since: snapshot?.lastSeenAt || "",
          limit: 10,
        });
        if (cancelled) return;
        const events = diffAndBuildNewProductNotifications(
          data?.listings || [],
          data?.server_time || "",
        );
        for (const ev of events) {
          showToast(ev.body, {
            title: ev.title,
            type: "success",
            duration: 9000,
            notify: true,
            url: ev.url,
            tag: ev.tag,
            notifType: ev.type,
            image: ev.image,
            actionLabel: ev.actionLabel || "View & Buy",
            onAction: () => navigate(ev.url),
          });
        }
      } catch {
        // Silent background check; ignore transient offline errors
      } finally {
        checkingProductsRef.current = false;
      }
    };

    checkNewProducts();
    const interval = window.setInterval(checkNewProducts, 45 * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") checkNewProducts();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", checkNewProducts);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", checkNewProducts);
    };
  }, [navigate, showToast, user?.id]);

  const enableAppNotifications = useCallback(async () => {
    const result = await requestAppNotificationPermission();
    setNotificationPermission(result);
    if (result === "granted") {
      setNotificationPref(true);
      showToast("You'll receive alerts for orders, updates, and app updates.", {
        title: "App notifications enabled",
      });
    } else if (result === "denied") {
      showToast(
        "Notifications are blocked in browser settings. Enable them for KBTech in your phone settings.",
        { title: "Notifications blocked", type: "info" },
      );
    } else if (result === "unsupported") {
      showToast("This browser does not support system notifications.", {
        title: "Not supported",
        type: "info",
      });
    }
    return result;
  }, [showToast]);

  const disableAppNotifications = useCallback(() => {
    setNotificationPreference(false);
    setNotificationPref(false);
    setBackgroundPushActive(false);
    unsubscribeDeviceFromWebPush().catch(() => {});
    showToast("App notifications turned off. You can re-enable them anytime.", {
      title: "Notifications muted",
      type: "info",
    });
  }, [showToast]);

  const toggleAppNotifications = useCallback(async () => {
    if (notificationsEnabled) {
      disableAppNotifications();
      return "disabled";
    }
    return enableAppNotifications();
  }, [disableAppNotifications, enableAppNotifications, notificationsEnabled]);

  const sendTestNotification = useCallback(async () => {
    if (getNotificationPermission() !== "granted") {
      const perm = await enableAppNotifications();
      return perm === "granted";
    }
    // Prefer real server-side background Web Push so user can confirm closed-app delivery
    const pushRes = await sendServerTestPush();
    setBackgroundPushActive(Boolean(pushRes?.ok));
    if (pushRes.ok) {
      showToast("Sent via background push — works even when the app is closed.", {
        title: "Test notification sent",
      });
      return true;
    }
    const ok = await sendAppNotification({
      title: "Notifications are live! ✅",
      body: "Fresh fish arrivals, orders & app updates will show right here.",
      tag: "kbtech-test-notification",
      url: "/app?mode=app",
      type: "test",
      actions: [
        { action: "open", title: "Open Market" },
        { action: "dismiss", title: "Dismiss" },
      ],
      renotify: true,
      force: true,
    });
    if (pushRes.reason === "server_not_configured") {
      showToast(
        "Local alert sent, but background closed-app push needs VAPID keys set in Vercel Backend.",
        { title: "Background push pending", type: "info" },
      );
    } else if (ok) {
      showToast("Check your device notification bar.", { title: "Test notification sent" });
    } else {
      showToast("Could not show a system notification on this device.", {
        title: "Notification test",
        type: "info",
      });
    }
    return ok;
  }, [enableAppNotifications, showToast]);

  const checkForAppUpdate = useCallback(async () => {
    try {
      const reg = window.__kbtechSwReg || (await navigator.serviceWorker?.getRegistration?.());
      if (!reg) {
        showToast("You're on the latest version.", { title: "App up to date", type: "info" });
        return false;
      }
      await reg.update();
      if (reg.waiting) {
        await handleUpdateReady(reg.waiting);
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
  }, [handleUpdateReady, showToast]);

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
      notificationPermission,
      notificationsEnabled,
      backgroundPushActive,
      enableAppNotifications,
      disableAppNotifications,
      toggleAppNotifications,
      sendTestNotification,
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
      notificationPermission,
      notificationsEnabled,
      backgroundPushActive,
      enableAppNotifications,
      disableAppNotifications,
      toggleAppNotifications,
      sendTestNotification,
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
          className="pop-in fixed right-4 bottom-20 left-4 z-[115] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-mint/30 bg-ink px-4 py-3 text-cream shadow-2xl md:right-6 md:bottom-6 md:left-auto"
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
            {toast.actionLabel && typeof toast.onAction === "function" && (
              <button
                type="button"
                onClick={() => {
                  const fn = toast.onAction;
                  dismissToast();
                  fn();
                }}
                className="mt-2.5 inline-flex h-8 items-center rounded-full bg-ink px-3.5 text-xs font-bold text-mint transition-colors hover:bg-emerald hover:text-cream"
              >
                {toast.actionLabel}
              </button>
            )}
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
