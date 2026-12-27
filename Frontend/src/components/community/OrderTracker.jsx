import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  Package,
  Truck,
  XCircle,
} from "lucide-react";
import { ORDER_STEPS } from "../../services/community.js";

function stepIndexFor(status) {
  if (status === "completed") return 4;
  const idx = ORDER_STEPS.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
}

export default function OrderTracker({ order, compact = false, defaultExpanded = false }) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (!order) return null;
  const isPickup = order.delivery_type === "Farm Pickup";
  const isCancelled = order.status === "cancelled";
  const currentIdx = stepIndexFor(order.status);
  const history = Array.isArray(order.tracking_history) ? [...order.tracking_history].reverse() : [];

  return (
    <div className="rounded-2xl border border-ink/10 bg-cream/65 p-4">
      {/* Cancelled banner */}
      {isCancelled ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
          <XCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>This order was cancelled.</span>
        </div>
      ) : (
        /* Amazon / Flipkart style horizontal stepper */
        <div>
          <div className="relative flex items-start justify-between gap-1">
            {/* Connecting line */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-3.5 right-6 left-6 h-0.5 bg-ink/12"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-3.5 left-6 h-0.5 bg-emerald transition-all duration-500"
              style={{
                width: `calc(${(currentIdx / (ORDER_STEPS.length - 1)) * 100}% - ${(currentIdx / (ORDER_STEPS.length - 1)) * 48}px)`,
              }}
            />

            {ORDER_STEPS.map((step, idx) => {
              const done = idx < currentIdx || (idx === currentIdx && order.status === "delivered");
              const active = idx === currentIdx && order.status !== "delivered";
              const label = isPickup && step.pickupLabel ? step.pickupLabel : step.label;
              const short = isPickup && step.pickupShort ? step.pickupShort : step.short;

              return (
                <div
                  key={step.key}
                  className="relative z-10 flex flex-1 flex-col items-center text-center"
                >
                  <span
                    className={`grid size-7 place-items-center rounded-full border-2 text-[11px] font-bold transition-all ${
                      done
                        ? "border-emerald bg-emerald text-cream"
                        : active
                          ? "border-emerald bg-mint text-ink ring-4 ring-emerald/15"
                          : "border-ink/15 bg-paper text-ink/35"
                    }`}
                  >
                    {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden="true" /> : idx + 1}
                  </span>
                  <span
                    className={`mt-1.5 text-[10px] leading-tight font-semibold sm:text-[11px] ${
                      done || active ? "text-ink" : "text-ink/40"
                    }`}
                  >
                    <span className="sm:hidden">{short}</span>
                    <span className="hidden sm:inline">{compact ? short : label}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Courier / ETA info strip */}
      {(order.estimated_delivery || order.courier_name || order.vehicle_number) && (
        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-emerald/15 bg-paper px-3 py-2 text-[11px] text-ink/75">
          {order.estimated_delivery && (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald">
              <Clock className="size-3.5" aria-hidden="true" />
              ETA: {order.estimated_delivery}
            </span>
          )}
          {order.courier_name && (
            <span className="inline-flex items-center gap-1">
              <Truck className="size-3.5 text-emerald" aria-hidden="true" />
              {order.courier_name}
              {order.courier_phone ? ` (${order.courier_phone})` : ""}
            </span>
          )}
          {order.vehicle_number && (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-ink/60">
              <Package className="size-3" aria-hidden="true" />
              {order.vehicle_number}
            </span>
          )}
        </div>
      )}

      {/* Expandable full tracking log */}
      {history.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald transition-colors hover:text-ink"
          >
            <MapPin className="size-3.5" aria-hidden="true" />
            {expanded ? "Hide tracking updates" : `View ${history.length} tracking update${history.length === 1 ? "" : "s"}`}
            {expanded ? (
              <ChevronUp className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-3.5" aria-hidden="true" />
            )}
          </button>

          {expanded && (
            <ol className="mt-3 space-y-3 border-l-2 border-emerald/25 pl-4">
              {history.map((ev, i) => (
                <li key={`${ev.status}-${i}`} className="relative">
                  <span
                    aria-hidden="true"
                    className={`absolute top-1 -left-[21px] size-2.5 rounded-full ${
                      i === 0 ? "bg-emerald ring-4 ring-emerald/15" : "bg-ink/25"
                    }`}
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-xs font-bold text-ink">{ev.label}</p>
                    <p className="text-[10px] text-ink/45">
                      {ev.at
                        ? new Date(ev.at).toLocaleString("en-IN", {
                            day: "numeric",
                            month: "short",
                            hour: "numeric",
                            minute: "2-digit",
                          })
                        : ""}
                    </p>
                  </div>
                  {ev.note && <p className="mt-0.5 text-xs text-ink/65">{ev.note}</p>}
                  {ev.by_name && (
                    <p className="mt-0.5 text-[10px] text-ink/40">
                      Updated by {ev.by_name} ({ev.by_role})
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
