import { useEffect, useRef } from "react";
import { Check, Loader2, LocateFixed, MapPin, X } from "lucide-react";

const LOCATION_BENEFITS = [
  "Find fresh fish farms & lowest rates closest to you",
  "Accurate distance badges (Under 1 km, 5 km...)",
  "Automatic one-tap delivery area setup",
];

export default function LocationPermissionModal({
  open,
  detecting = false,
  error = "",
  onUseGps,
  onSkip,
}) {
  const gpsBtnRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      gpsBtnRef.current?.focus();
    }, 50);

    const onKeyDown = (e) => {
      if (e.key === "Escape" && !detecting) {
        onSkip?.();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, detecting, onSkip]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[94] flex items-center justify-center bg-ink/60 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kbtech-loc-modal-title"
      aria-describedby="kbtech-loc-modal-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget && !detecting) {
          onSkip?.();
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
          onClick={onSkip}
          disabled={detecting}
          aria-label="Close location prompt"
          className="absolute top-4 right-4 grid size-8 place-items-center rounded-full border border-ink/10 bg-paper text-ink/55 transition-colors hover:bg-ink hover:text-cream disabled:opacity-50"
        >
          <X className="size-4" aria-hidden="true" />
        </button>

        <div className="relative flex flex-col items-center text-center">
          <div className="relative flex size-16 items-center justify-center rounded-2xl border border-emerald/20 bg-sage shadow-sm">
            <MapPin className="size-8 text-emerald" aria-hidden="true" />
            <img
              src="/kbtech-icon-192.png"
              alt=""
              aria-hidden="true"
              className="absolute -right-1.5 -bottom-1.5 size-6 rounded-lg border border-paper bg-white object-cover shadow-sm"
            />
          </div>

          <p className="mt-4 text-[10px] font-bold tracking-[0.14em] text-emerald uppercase">
            KBTech Nearby Market
          </p>
          <h2
            id="kbtech-loc-modal-title"
            className="mt-1 text-xl font-bold tracking-tight text-ink"
          >
            Set Delivery Location
          </h2>
          <p
            id="kbtech-loc-modal-desc"
            className="mt-2 text-xs leading-relaxed text-ink/65"
          >
            Allow GPS to automatically detect your area and show the freshest fish farms nearby.
          </p>
        </div>

        <ul className="relative mt-5 space-y-2 rounded-2xl border border-ink/8 bg-cream/70 p-3.5 text-left">
          {LOCATION_BENEFITS.map((item) => (
            <li key={item} className="flex items-start gap-2.5 text-xs text-ink/80">
              <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-emerald/15 text-emerald">
                <Check className="size-2.5" strokeWidth={3} aria-hidden="true" />
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>

        {error && (
          <div className="relative mt-3 rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-center text-[11px] font-medium text-amber-950">
            {error}
          </div>
        )}

        <div className="relative mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={detecting}
            onClick={onSkip}
            className="inline-flex h-11 items-center justify-center rounded-xl border border-ink/15 bg-cream px-3 text-xs font-bold text-ink/80 transition-colors hover:border-ink/30 hover:bg-ink/5 disabled:opacity-50"
          >
            Not Now
          </button>
          <button
            ref={gpsBtnRef}
            type="button"
            disabled={detecting}
            onClick={onUseGps}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-ink px-3 text-xs font-bold text-mint transition-colors hover:bg-emerald hover:text-cream disabled:opacity-70"
          >
            {detecting ? (
              <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <LocateFixed className="size-4 shrink-0" aria-hidden="true" />
            )}
            {detecting ? "Detecting..." : "Use GPS"}
          </button>
        </div>

        <p className="relative mt-3 text-center text-[10px] leading-snug text-ink/45">
          You can also change your delivery area anytime from the top bar.
        </p>
      </div>
    </div>
  );
}
