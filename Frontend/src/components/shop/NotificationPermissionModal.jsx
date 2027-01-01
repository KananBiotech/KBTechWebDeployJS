import { useEffect, useRef } from "react";
import { Bell, BellOff, BellRing, Check, Loader2, ShieldAlert, X } from "lucide-react";

const BENEFITS = [
  "Order confirmations & live delivery tracking",
  "Fresh fish arrivals & price alerts",
  "Important KBTech app updates",
];

export default function NotificationPermissionModal({
  open,
  permission = "default",
  enabling = false,
  isIos = false,
  onEnable,
  onDisable,
  onClose,
}) {
  const enableBtnRef = useRef(null);
  const isBlocked = permission === "denied";

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      enableBtnRef.current?.focus();
    }, 50);

    const onKeyDown = (e) => {
      if (e.key === "Escape" && !enabling) {
        onClose?.();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, enabling, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-ink/60 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kbtech-notif-modal-title"
      aria-describedby="kbtech-notif-modal-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget && !enabling) {
          onClose?.();
        }
      }}
    >
      <div className="pop-in relative w-full max-w-[360px] overflow-hidden rounded-[28px] border border-ink/10 bg-paper p-6 text-ink shadow-[0_30px_90px_-24px_rgba(7,17,14,0.45)]">
        <div
          className="pointer-events-none absolute -top-20 -right-20 size-48 rounded-full bg-mint/35 blur-3xl"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onClose}
          disabled={enabling}
          aria-label="Close notification prompt"
          className="absolute top-4 right-4 grid size-8 place-items-center rounded-full border border-ink/10 bg-paper text-ink/55 transition-colors hover:bg-ink hover:text-cream disabled:opacity-50"
        >
          <X className="size-4" aria-hidden="true" />
        </button>

        <div className="relative flex flex-col items-center text-center">
          <div className="relative flex size-16 items-center justify-center rounded-2xl border border-emerald/20 bg-sage shadow-sm">
            {isBlocked ? (
              <ShieldAlert className="size-8 text-amber-600" aria-hidden="true" />
            ) : (
              <BellRing className="size-8 text-emerald" aria-hidden="true" />
            )}
            <img
              src="/kbtech-icon-192.png"
              alt=""
              aria-hidden="true"
              className="absolute -right-1.5 -bottom-1.5 size-6 rounded-lg border border-paper bg-white object-cover shadow-sm"
            />
          </div>

          <p className="mt-4 text-[10px] font-bold tracking-[0.14em] text-emerald uppercase">
            KBTech App Alerts
          </p>
          <h2
            id="kbtech-notif-modal-title"
            className="mt-1 text-xl font-bold tracking-tight text-ink"
          >
            {isBlocked ? "Notifications Are Blocked" : "Turn on Notifications"}
          </h2>
          <p
            id="kbtech-notif-modal-desc"
            className="mt-2 text-xs leading-relaxed text-ink/65"
          >
            {isBlocked
              ? "Notifications are currently disabled in your device settings. Allow KBTech notifications to receive live alerts."
              : "Enable notifications for order alerts, fresh fish arrivals, and app updates."}
          </p>
        </div>

        {isBlocked ? (
          <div className="relative mt-4 rounded-2xl border border-amber-300/60 bg-amber-50/90 px-3.5 py-2.5 text-left text-[11px] leading-relaxed text-amber-950">
            {isIos
              ? "On iPhone/iPad: open Settings → Notifications → KBTech and turn on Allow Notifications."
              : "On Android: open App/Browser Settings → Site settings → Notifications → Allow KBTech."}
          </div>
        ) : (
          <ul className="relative mt-5 space-y-2 rounded-2xl border border-ink/8 bg-cream/70 p-3.5 text-left">
            {BENEFITS.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-xs text-ink/80">
                <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-emerald/15 text-emerald">
                  <Check className="size-2.5" strokeWidth={3} aria-hidden="true" />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="relative mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={enabling}
            onClick={onDisable}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-ink/15 bg-cream px-3 text-xs font-bold text-ink/80 transition-colors hover:border-ink/30 hover:bg-ink/5 disabled:opacity-50"
          >
            <BellOff className="size-4 shrink-0" aria-hidden="true" />
            Disable
          </button>
          <button
            ref={enableBtnRef}
            type="button"
            disabled={enabling}
            onClick={onEnable}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-ink px-3 text-xs font-bold text-mint transition-colors hover:bg-emerald hover:text-cream disabled:opacity-70"
          >
            {enabling ? (
              <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Bell className="size-4 shrink-0" aria-hidden="true" />
            )}
            {enabling ? "Enabling..." : "Enable"}
          </button>
        </div>

        <p className="relative mt-3 text-center text-[10px] leading-snug text-ink/45">
          If you choose Disable, this card will appear again next time you open the app.
        </p>
      </div>
    </div>
  );
}
