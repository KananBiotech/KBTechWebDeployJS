import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  Droplets,
  Fish,
  Lock,
  MapPin,
  Sparkles,
  Trash2,
  Truck,
} from "lucide-react";
import { formatINR } from "../../services/community.js";

const STATUS_STYLE = {
  available: "bg-emerald/12 text-emerald border-emerald/25",
  limited: "bg-amber/20 text-amber-900 border-amber/40",
  sold: "bg-ink/10 text-ink/55 border-ink/15",
};

const STATUS_LABEL = {
  available: "Available",
  limited: "Limited Stock",
  sold: "Sold Out",
};

export default function FishCard({
  listing,
  onSelect,
  highlight = false,
  isOwnerView = false,
  onStatusChange,
  onDelete,
  preview = false,
  privacyLocked = false,
  onRequireSignIn,
}) {
  const isLocked = Boolean(!preview && !isOwnerView && (privacyLocked || listing?.privacy_locked));
  const loc = listing?.farm?.location;
  const locationText =
    [loc?.area || loc?.city, loc?.district, loc?.state]
      .filter(Boolean)
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .join(", ") || "Farm location pending";

  const statusKey = listing?.status || "available";
  const statusClasses = STATUS_STYLE[statusKey] || STATUS_STYLE.available;

  const handleCardAction = () => {
    if (preview) return;
    if (isLocked) {
      onRequireSignIn?.();
      return;
    }
    onSelect?.(listing);
  };

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-[26px] border bg-paper text-ink transition-all duration-300 ${
        highlight
          ? "border-emerald/45 shadow-[0_22px_55px_-28px_rgba(11,122,83,0.42)] ring-1 ring-emerald/15"
          : "border-ink/10 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.28)] hover:-translate-y-1 hover:border-emerald/35 hover:shadow-[0_24px_60px_-28px_rgba(7,17,14,0.34)]"
      }`}
    >
      {/* Image area */}
      <div
        onClick={handleCardAction}
        className={`relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-ink-2 via-ink-3 to-emerald/60 ${
          !preview ? "cursor-pointer" : ""
        }`}
      >
        {listing?.image_url ? (
          <img
            src={listing.image_url}
            alt={listing.fish_name || "Fish listing"}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-mint/80">
            <span className="grid size-16 place-items-center rounded-2xl border border-mint/25 bg-ink/40 backdrop-blur-sm">
              <Fish className="size-8" aria-hidden="true" />
            </span>
            <span className="text-xs font-medium tracking-wide text-cream/65">
              {listing?.category || "Fresh Fish"}
            </span>
          </div>
        )}

        {/* Top gradient scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-ink/65 via-ink/25 to-transparent"
        />

        {/* Top badges */}
        <div className="absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {listing?.is_best_match && (
              <span className="inline-flex items-center gap-1 rounded-full bg-mint px-2.5 py-1 text-[11px] font-bold text-ink shadow-sm">
                <Sparkles className="size-3" aria-hidden="true" />
                Best Match
              </span>
            )}
            {!listing?.is_best_match && listing?.is_lowest_nearby && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber px-2.5 py-1 text-[11px] font-bold text-ink shadow-sm">
                <Award className="size-3" aria-hidden="true" />
                Lowest Nearby
              </span>
            )}
            <span className="rounded-full border border-cream/20 bg-ink/65 px-2.5 py-1 text-[11px] font-medium text-cream backdrop-blur-md">
              {listing?.category || "Fresh Fish"}
            </span>
          </div>

          {listing?.proximity_label && (
            <span className="inline-flex items-center gap-1 rounded-full bg-ink/78 px-2.5 py-1 text-[11px] font-semibold text-mint backdrop-blur-md">
              <MapPin className="size-3" aria-hidden="true" />
              {listing.proximity_label}
            </span>
          )}
        </div>

        {/* Bottom price pill */}
        <div className="absolute bottom-3 left-3 flex items-baseline gap-1 rounded-2xl border border-cream/15 bg-ink/85 px-3.5 py-1.5 text-cream shadow-lg backdrop-blur-md">
          <span className="text-lg font-bold tracking-tight text-mint">
            {formatINR(listing?.price || 0)}
          </span>
          <span className="text-xs font-medium text-cream/70">/ {listing?.unit || "kg"}</span>
        </div>

        <span
          className={`absolute right-3 bottom-3 rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-wide uppercase backdrop-blur-md ${
            statusKey === "available"
              ? "border-mint/35 bg-ink/75 text-mint"
              : statusKey === "limited"
                ? "border-amber/50 bg-ink/80 text-amber"
                : "border-cream/20 bg-ink/80 text-cream/60"
          }`}
        >
          {STATUS_LABEL[statusKey] || "Available"}
        </span>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-xl font-bold tracking-tight text-ink">
              {listing?.fish_name || "Your Fish Name"}
            </h3>
            {isLocked ? (
              <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-emerald/80">
                <Lock className="size-3 shrink-0" aria-hidden="true" />
                <span aria-hidden="true" className="select-none blur-[4px]">
                  Hidden Aqua Farm
                </span>
                <span className="sr-only">Sign in to view farm name</span>
              </p>
            ) : (
              <p className="mt-0.5 truncate text-xs font-medium text-emerald">
                {listing?.farm?.name || "Your Farm Name"}
              </p>
            )}
          </div>
          {listing?.avg_weight && (
            <span className="shrink-0 rounded-lg border border-ink/10 bg-cream px-2 py-1 text-[11px] font-semibold text-ink/70">
              {listing.avg_weight}
            </span>
          )}
        </div>

        {/* Specs row */}
        <div className="mt-3.5 flex flex-wrap gap-1.5 text-[11px] font-medium text-ink/70">
          <span className="inline-flex items-center gap-1 rounded-full bg-sage/70 px-2.5 py-1 text-emerald">
            <Droplets className="size-3" aria-hidden="true" />
            {listing?.farming_type || "Earthen Pond"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2.5 py-1">
            <Truck className="size-3 text-ink/50" aria-hidden="true" />
            {listing?.delivery_option || "Both"}
          </span>
          {Number(listing?.quantity) > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2.5 py-1">
              {listing.quantity} {listing.unit || "kg"} left
            </span>
          )}
        </div>

        {isLocked ? (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-ink/10 bg-cream/75 px-2.5 py-1.5">
            <div className="flex min-w-0 items-center gap-1.5 text-xs text-ink/60">
              <MapPin className="size-3.5 shrink-0 text-emerald" aria-hidden="true" />
              <span aria-hidden="true" className="truncate select-none blur-[5px]">
                Village, District, West Bengal
              </span>
              <span className="sr-only">Farm location is hidden for privacy. Sign in to view.</span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink/8 px-2 py-0.5 text-[10px] font-bold text-ink/65">
              <Lock className="size-2.5" aria-hidden="true" />
              Private
            </span>
          </div>
        ) : (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-ink/60">
            <MapPin className="size-3.5 shrink-0 text-emerald" aria-hidden="true" />
            <span className="truncate">{locationText}</span>
          </p>
        )}

        {listing?.description && (
          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-ink/55">
            {listing.description}
          </p>
        )}

        {/* Footer action */}
        <div className="mt-auto pt-4">
          {isOwnerView ? (
            <div className="flex items-center gap-2 border-t border-ink/8 pt-3.5">
              <select
                aria-label="Update listing status"
                value={statusKey}
                onChange={(e) => onStatusChange?.(listing, e.target.value)}
                className={`h-9 flex-1 rounded-xl border px-3 text-xs font-semibold outline-none ${statusClasses}`}
              >
                <option value="available">Available</option>
                <option value="limited">Limited Stock</option>
                <option value="sold">Sold Out</option>
              </select>
              <button
                type="button"
                onClick={() => onSelect?.(listing)}
                className="h-9 rounded-xl border border-ink/12 bg-cream px-3 text-xs font-semibold text-ink transition-colors hover:bg-ink hover:text-cream"
              >
                View
              </button>
              <button
                type="button"
                aria-label="Delete listing"
                onClick={() => onDelete?.(listing)}
                className="grid size-9 place-items-center rounded-xl border border-red-200 bg-red-50 text-red-600 transition-colors hover:bg-red-600 hover:text-white"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          ) : isLocked ? (
            <div className="relative overflow-hidden rounded-xl border border-ink/15">
              {/* Blurred action preview behind privacy veil */}
              <div
                aria-hidden="true"
                className="flex h-11 w-full items-center justify-between bg-ink px-4 text-sm font-semibold text-cream blur-[3px] opacity-65 select-none pointer-events-none"
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-mint" />
                  View Farm & Buy
                </span>
                <ArrowUpRight className="size-4 text-cream/65" />
              </div>
              <button
                type="button"
                onClick={handleCardAction}
                className="absolute inset-0 flex items-center justify-center gap-2 bg-ink/55 px-4 text-xs font-bold text-cream backdrop-blur-[2px] transition-colors hover:bg-emerald/90"
              >
                <Lock className="size-3.5 text-mint" aria-hidden="true" />
                Sign in to View Farm &amp; Buy
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={preview || statusKey === "sold"}
              onClick={() => !preview && onSelect?.(listing)}
              className="group/btn flex h-11 w-full items-center justify-between rounded-xl bg-ink px-4 text-sm font-semibold text-cream transition-colors hover:bg-emerald disabled:cursor-not-allowed disabled:bg-ink/25 disabled:text-ink/55"
            >
              <span className="flex items-center gap-2">
                {statusKey === "sold" ? (
                  "Sold Out"
                ) : (
                  <>
                    <CheckCircle2 className="size-4 text-mint" aria-hidden="true" />
                    {preview ? "Buyer Preview Card" : "View Farm & Buy"}
                  </>
                )}
              </span>
              <ArrowUpRight
                className="size-4 text-cream/65 transition-transform group-hover/btn:rotate-45 group-hover/btn:text-mint"
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
