import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  MessageCircle,
  MessageSquare,
  Package,
  Phone,
  ShoppingBag,
} from "lucide-react";
import {
  buildBuyerOrderMessage,
  buildSmsHref,
  buildTelHref,
  buildWhatsAppHref,
  formatINR,
} from "../../services/community.js";
import OrderTracker from "../community/OrderTracker.jsx";

export default function ShopOrderConfirmView({
  placedOrders = [],
  failedItems = [],
  onTrackOrders,
  onContinueShopping,
}) {
  const [copiedId, setCopiedId] = useState(null);

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-[28px] border border-emerald/25 bg-paper p-6 text-center shadow-[0_18px_50px_-28px_rgba(11,122,83,0.3)] sm:p-8">
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-emerald text-mint shadow-md">
          <CheckCircle2 className="size-9" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {placedOrders.length === 1
            ? "Order Confirmed!"
            : `${placedOrders.length} Orders Confirmed!`}
        </h1>
        <p className="mx-auto mt-1.5 max-w-lg text-sm text-ink/60">
          Your order details have been sent directly to the farm(s). Connect instantly below via{" "}
          <strong>WhatsApp</strong>, <strong>SMS</strong>, or <strong>Call</strong>.
        </p>

        {failedItems.length > 0 && (
          <div className="mx-auto mt-4 max-w-lg rounded-2xl border border-amber/40 bg-amber/15 p-3 text-left text-xs text-amber-950">
            <p className="font-bold">Some items could not be ordered:</p>
            <ul className="mt-1 list-disc pl-4">
              {failedItems.map((msg, i) => (
                <li key={i}>{msg}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onTrackOrders}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-xs font-bold text-mint transition-colors hover:bg-emerald hover:text-cream"
          >
            <Package className="size-4" aria-hidden="true" />
            Track My Orders
          </button>
          <button
            type="button"
            onClick={onContinueShopping}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-ink/15 bg-cream px-6 text-xs font-bold text-ink transition-colors hover:border-emerald hover:text-emerald"
          >
            <ShoppingBag className="size-4" aria-hidden="true" />
            Continue Shopping
          </button>
        </div>
      </div>

      {/* Individual placed order cards with live tracker + auto WhatsApp message */}
      <div className="space-y-5">
        {placedOrders.map(({ order, listing }) => {
          const msg = buildBuyerOrderMessage({ order });
          const waTarget = order.farm_whatsapp || order.farm_phone || listing?.farm?.whatsapp || listing?.farm?.phone;
          const phoneTarget = order.farm_phone || listing?.farm?.phone || waTarget;
          const waUrl = buildWhatsAppHref(waTarget, msg);
          const smsUrl = buildSmsHref(phoneTarget, msg);
          const callUrl = buildTelHref(phoneTarget);

          return (
            <article
              key={order.id}
              className="space-y-4 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)] sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/8 pb-3">
                <div>
                  <span className="inline-block rounded-lg bg-ink px-3 py-1 font-mono text-xs font-bold text-mint">
                    Order ID: {order.order_code}
                  </span>
                  <h2 className="mt-2 text-lg font-bold text-ink">{order.fish_name}</h2>
                  <p className="text-xs text-ink/60">
                    {order.quantity} {order.unit} × {formatINR(order.unit_price)} ·{" "}
                    {order.farm_name}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-[11px] text-ink/50">Total Payable</p>
                  <p className="text-2xl font-bold text-emerald">{formatINR(order.total_price)}</p>
                  <p className="text-[11px] text-ink/55">{order.payment_method}</p>
                </div>
              </div>

              <OrderTracker order={order} defaultExpanded />

              {/* Auto-generated WhatsApp message preview */}
              <div className="rounded-2xl border border-emerald/25 bg-sage/45 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-emerald uppercase">
                    <MessageCircle className="size-3.5" aria-hidden="true" />
                    Auto WhatsApp Order Message
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopy(order.id, msg)}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald/25 bg-paper px-2.5 text-[11px] font-semibold text-emerald hover:bg-emerald hover:text-cream"
                  >
                    {copiedId === order.id ? (
                      <>
                        <Check className="size-3" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="size-3" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-ink/8 bg-paper p-3 font-sans text-[11px] leading-relaxed whitespace-pre-wrap text-ink/80">
                  {msg}
                </pre>
              </div>

              {(waUrl || smsUrl || callUrl) && (
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-xs font-bold text-ink transition-colors hover:bg-emerald hover:text-cream"
                    >
                      <MessageCircle className="size-4" aria-hidden="true" />
                      Send on WhatsApp
                    </a>
                  )}
                  {smsUrl && (
                    <a
                      href={smsUrl}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-emerald/30 bg-paper px-4 text-xs font-bold text-emerald transition-colors hover:bg-emerald hover:text-cream"
                    >
                      <MessageSquare className="size-4" aria-hidden="true" />
                      SMS Seller
                    </a>
                  )}
                  {callUrl && (
                    <a
                      href={callUrl}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-ink/15 bg-paper px-4 text-xs font-bold text-ink transition-colors hover:border-emerald hover:text-emerald"
                    >
                      <Phone className="size-4" aria-hidden="true" />
                      Call Farm
                    </a>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
