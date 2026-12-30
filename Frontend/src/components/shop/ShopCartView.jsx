import {
  ArrowLeft,
  ArrowRight,
  Fish,
  Heart,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { formatINR } from "../../services/community.js";

export default function ShopCartView({
  cart = [],
  subtotal = 0,
  onBack,
  onUpdateQty,
  onRemove,
  onMoveToWishlist,
  onProceedToCheckout,
}) {
  const totalUnits = cart.reduce((sum, entry) => sum + (Number(entry.qty) || 0), 0);

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald transition-colors hover:text-ink"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Continue Shopping
          </button>
          <h1 className="mt-1.5 flex items-center gap-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            <ShoppingBag className="size-6 text-emerald" aria-hidden="true" />
            My Shopping Cart
            {cart.length > 0 && (
              <span className="rounded-full bg-sage px-2.5 py-0.5 text-xs font-bold text-emerald">
                {cart.length} item{cart.length === 1 ? "" : "s"}
              </span>
            )}
          </h1>
        </div>
      </div>

      {cart.length === 0 ? (
        <div className="rounded-[28px] border border-dashed border-ink/20 bg-paper px-6 py-20 text-center">
          <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-sage text-emerald">
            <ShoppingCart className="size-8" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-xl font-bold text-ink">Your cart is empty</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-ink/60">
            Browse fresh fish, fingerlings, feed, and pond essentials directly from verified farms
            and add items to your cart to check out together.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-xs font-bold text-mint transition-colors hover:bg-emerald hover:text-cream"
          >
            Browse Products
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Cart Items List */}
          <div className="space-y-3.5 lg:col-span-8">
            {cart.map((entry) => {
              const item = entry.listing || {};
              const lineTotal = (Number(entry.qty) || 0) * Number(item.price || 0);
              const maxQty = Number(item.quantity || 999);

              return (
                <article
                  key={entry.id}
                  className="flex flex-col gap-4 rounded-[24px] border border-ink/10 bg-paper p-4 shadow-[0_10px_28px_-22px_rgba(7,17,14,0.22)] sm:flex-row sm:items-center sm:p-5"
                >
                  <div className="flex flex-1 items-start gap-4 min-w-0">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.fish_name}
                        className="size-20 shrink-0 rounded-2xl border border-ink/10 object-cover sm:size-24"
                      />
                    ) : (
                      <div className="grid size-20 shrink-0 place-items-center rounded-2xl bg-ink text-mint sm:size-24">
                        <Fish className="size-8" aria-hidden="true" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold tracking-wider text-emerald uppercase">
                        {item.category || "Fresh Fish"}
                      </p>
                      <h3 className="mt-0.5 truncate text-base font-bold text-ink sm:text-lg">
                        {item.fish_name}
                      </h3>
                      {item.farm?.name && (
                        <p className="truncate text-xs text-ink/55">Farm: {item.farm.name}</p>
                      )}
                      <div className="mt-2 flex flex-wrap items-baseline gap-2">
                        <span className="text-base font-bold text-ink">
                          {formatINR(item.price)}
                        </span>
                        <span className="text-xs text-ink/50">per {item.unit || "kg"}</span>
                        {item.quantity != null && (
                          <span className="rounded-full bg-sage/65 px-2 py-0.5 text-[10px] font-semibold text-emerald">
                            {maxQty} {item.unit || "kg"} in stock
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quantity & Line Total */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/8 pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                    <p className="text-lg font-bold text-emerald">{formatINR(lineTotal)}</p>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center rounded-xl border border-ink/15 bg-cream/60">
                        <button
                          type="button"
                          aria-label={`Decrease quantity for ${item.fish_name}`}
                          onClick={() => onUpdateQty(entry.id, -1)}
                          className="grid size-8 place-items-center text-ink/70 hover:text-ink"
                        >
                          <Minus className="size-3.5" aria-hidden="true" />
                        </button>
                        <span className="min-w-8 text-center text-xs font-bold text-ink">
                          {entry.qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity for ${item.fish_name}`}
                          disabled={entry.qty >= maxQty}
                          onClick={() => onUpdateQty(entry.id, 1)}
                          className="grid size-8 place-items-center text-ink/70 hover:text-ink disabled:opacity-35"
                        >
                          <Plus className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        type="button"
                        title="Save for later"
                        aria-label={`Save ${item.fish_name} for later`}
                        onClick={() => onMoveToWishlist(entry.id)}
                        className="grid size-8 place-items-center rounded-xl border border-ink/12 bg-paper text-ink/60 transition-colors hover:border-emerald hover:text-emerald"
                      >
                        <Heart className="size-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        title="Remove from cart"
                        aria-label={`Remove ${item.fish_name}`}
                        onClick={() => onRemove(entry.id)}
                        className="grid size-8 place-items-center rounded-xl border border-red-200 bg-red-50 text-red-600 transition-colors hover:bg-red-600 hover:text-white"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Right: Sticky Order Summary */}
          <aside className="lg:col-span-4">
            <div className="sticky top-22 space-y-4 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)] sm:p-6">
              <h2 className="border-b border-ink/8 pb-3 text-base font-bold text-ink">
                Price Details
              </h2>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between text-ink/70">
                  <span>
                    Items ({cart.length} product{cart.length === 1 ? "" : "s"}, {totalUnits} units)
                  </span>
                  <span className="font-semibold text-ink">{formatINR(subtotal)}</span>
                </div>
                <div className="flex justify-between text-ink/70">
                  <span>Platform Fee</span>
                  <span className="font-bold text-emerald">FREE</span>
                </div>
                <div className="flex justify-between text-ink/70">
                  <span>Delivery / Pickup</span>
                  <span className="text-xs font-semibold text-emerald">Confirm at checkout</span>
                </div>
                <div className="flex justify-between border-t border-ink/10 pt-3 text-base font-bold text-ink">
                  <span>Total Payable</span>
                  <span className="text-xl text-emerald">{formatINR(subtotal)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onProceedToCheckout}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink text-sm font-bold text-mint shadow-md transition-colors hover:bg-emerald hover:text-cream"
              >
                Proceed to Checkout
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>

              <p className="flex items-start gap-2 rounded-2xl bg-sage/50 p-3 text-[11px] leading-relaxed text-ink/70">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald" aria-hidden="true" />
                <span>
                  100% direct farm-gate pricing. Your first WhatsApp message with order details is
                  created automatically after placing the order.
                </span>
              </p>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
