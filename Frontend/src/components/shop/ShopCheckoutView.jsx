import { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Fish,
  Loader2,
  MapPin,
  ShieldCheck,
  Truck,
} from "lucide-react";
import {
  DELIVERY_SLOTS,
  formatINR,
  PAYMENT_METHODS,
  placeCommunityOrder,
} from "../../services/community.js";

export default function ShopCheckoutView({
  items = [],
  user,
  buyerLoc,
  onBack,
  onRequireSignIn,
  onOrdersPlaced,
}) {
  const [deliveryType, setDeliveryType] = useState("Local Delivery");
  const [paymentMethod, setPaymentMethod] = useState("Cash on Delivery");
  const [deliverySlot, setDeliverySlot] = useState(DELIVERY_SLOTS[0]);
  const [buyerName, setBuyerName] = useState(user?.name || "");
  const [buyerPhone, setBuyerPhone] = useState(user?.phone || "");
  const [buyerAltPhone, setBuyerAltPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState(
    buyerLoc?.label || user?.location?.display_name || "",
  );
  const [landmark, setLandmark] = useState("");
  const [pincode, setPincode] = useState(user?.location?.pincode || "");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const subtotal = items.reduce(
    (sum, entry) => sum + (Number(entry.qty) || 0) * Number(entry.listing?.price || 0),
    0,
  );

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (!user) {
      onRequireSignIn?.();
      return;
    }
    setError("");
    if (items.length === 0) {
      setError("No items selected for checkout.");
      return;
    }
    if (buyerName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (buyerPhone.replace(/\D/g, "").length < 7) {
      setError("Please enter a valid contact phone number.");
      return;
    }
    if (deliveryType === "Local Delivery" && deliveryAddress.trim().length < 5) {
      setError("Please enter your full delivery address.");
      return;
    }

    setSubmitting(true);
    const createdOrders = [];
    const failedItems = [];

    for (const entry of items) {
      const item = entry.listing || {};
      const itemDelivery =
        item.delivery_option === "Farm Pickup"
          ? "Farm Pickup"
          : item.delivery_option === "Local Delivery"
            ? "Local Delivery"
            : deliveryType;

      try {
        const order = await placeCommunityOrder(item.id, {
          quantity: Number(entry.qty) || Number(item.min_order || 1),
          delivery_type: itemDelivery,
          payment_method:
            itemDelivery === "Farm Pickup" && paymentMethod === "Cash on Delivery"
              ? "Pay at Farm Pickup"
              : paymentMethod,
          delivery_slot: deliverySlot,
          buyer_name: buyerName.trim(),
          buyer_phone: buyerPhone.trim(),
          buyer_alt_phone: buyerAltPhone.trim(),
          delivery_address: deliveryAddress.trim(),
          landmark: landmark.trim(),
          pincode: pincode.trim(),
          note: note.trim(),
        });
        createdOrders.push({ order, listing: item });
      } catch (err) {
        failedItems.push(`${item.fish_name}: ${err.message || "Could not place order"}`);
      }
    }

    setSubmitting(false);

    if (createdOrders.length === 0) {
      setError(failedItems.join(" · ") || "Could not place your order right now.");
      return;
    }

    onOrdersPlaced?.(createdOrders, failedItems);
  };

  return (
    <section className="space-y-6">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to Cart
        </button>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Checkout
        </h1>
        <p className="text-xs text-ink/55">
          Confirm delivery details &amp; payment method to place your order directly with verified farms.
        </p>
      </div>

      <form onSubmit={handlePlaceOrder} className="grid gap-6 lg:grid-cols-12">
        {/* Left: Delivery, Payment, Items Review */}
        <div className="space-y-5 lg:col-span-8">
          {/* Step 1: Delivery Details */}
          <div className="space-y-4 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-[0_12px_32px_-24px_rgba(7,17,14,0.22)] sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <span className="grid size-6 place-items-center rounded-full bg-ink text-[11px] font-bold text-mint">
                1
              </span>
              <Truck className="size-4 text-emerald" aria-hidden="true" />
              Delivery &amp; Contact Details
            </h2>

            <div className="grid grid-cols-2 gap-2.5">
              {["Local Delivery", "Farm Pickup"].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setDeliveryType(opt);
                    setPaymentMethod(
                      opt === "Farm Pickup" ? "Pay at Farm Pickup" : "Cash on Delivery",
                    );
                  }}
                  className={`h-11 rounded-xl border text-xs font-bold transition-colors ${
                    deliveryType === opt
                      ? "border-ink bg-ink text-mint"
                      : "border-ink/15 bg-cream/45 text-ink/70 hover:border-emerald"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-ink/70">Full Name *</span>
                <input
                  type="text"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Your full name"
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/35 px-3 text-xs outline-none focus:border-emerald focus:bg-white"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-ink/70">Phone Number *</span>
                <input
                  type="tel"
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/35 px-3 text-xs outline-none focus:border-emerald focus:bg-white"
                />
              </label>
            </div>

            {deliveryType === "Local Delivery" && (
              <div className="space-y-3">
                <label className="block">
                  <span className="mb-1 flex items-center gap-1 text-xs font-semibold text-ink/70">
                    <MapPin className="size-3.5 text-emerald" aria-hidden="true" />
                    Full Delivery Address *
                  </span>
                  <input
                    type="text"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="House/Shop, Street, Area, District"
                    className="h-10 w-full rounded-xl border border-ink/15 bg-cream/35 px-3 text-xs outline-none focus:border-emerald focus:bg-white"
                  />
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="Landmark (optional)"
                    className="h-10 rounded-xl border border-ink/15 bg-cream/35 px-3 text-xs outline-none focus:border-emerald focus:bg-white"
                  />
                  <input
                    type="text"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    placeholder="Pincode"
                    className="h-10 rounded-xl border border-ink/15 bg-cream/35 px-3 text-xs outline-none focus:border-emerald focus:bg-white"
                  />
                  <input
                    type="tel"
                    value={buyerAltPhone}
                    onChange={(e) => setBuyerAltPhone(e.target.value)}
                    placeholder="Alt Phone (optional)"
                    className="h-10 rounded-xl border border-ink/15 bg-cream/35 px-3 text-xs outline-none focus:border-emerald focus:bg-white"
                  />
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 flex items-center gap-1 text-xs font-semibold text-ink/70">
                  <Clock className="size-3.5 text-emerald" aria-hidden="true" />
                  Preferred Delivery / Pickup Slot
                </span>
                <select
                  value={deliverySlot}
                  onChange={(e) => setDeliverySlot(e.target.value)}
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/35 px-3 text-xs font-medium outline-none focus:border-emerald focus:bg-white"
                >
                  {DELIVERY_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-ink/70">
                  Order Note (optional)
                </span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Packing preference, gate note..."
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/35 px-3 text-xs outline-none focus:border-emerald focus:bg-white"
                />
              </label>
            </div>
          </div>

          {/* Step 2: Payment Method */}
          <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-[0_12px_32px_-24px_rgba(7,17,14,0.22)] sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <span className="grid size-6 place-items-center rounded-full bg-ink text-[11px] font-bold text-mint">
                2
              </span>
              <CreditCard className="size-4 text-emerald" aria-hidden="true" />
              Payment Option
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {PAYMENT_METHODS.map((pm) => {
                const selected = paymentMethod === pm;
                return (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPaymentMethod(pm)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-3 text-xs font-bold transition-colors ${
                      selected
                        ? "border-emerald bg-sage text-emerald"
                        : "border-ink/12 bg-cream/35 text-ink/70 hover:border-emerald/50"
                    }`}
                  >
                    {selected && <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />}
                    <span>{pm}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Order Items Review */}
          <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-[0_12px_32px_-24px_rgba(7,17,14,0.22)] sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <span className="grid size-6 place-items-center rounded-full bg-ink text-[11px] font-bold text-mint">
                3
              </span>
              Review Items ({items.length})
            </h2>
            <div className="divide-y divide-ink/8">
              {items.map((entry) => {
                const item = entry.listing || {};
                return (
                  <div key={entry.id} className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0">
                    <div className="flex items-center gap-3 min-w-0">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.fish_name}
                          className="size-12 shrink-0 rounded-xl border border-ink/10 object-cover"
                        />
                      ) : (
                        <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-ink text-mint">
                          <Fish className="size-5" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">{item.fish_name}</p>
                        <p className="text-xs text-ink/55">
                          {entry.qty} {item.unit || "kg"} × {formatINR(item.price)}
                        </p>
                      </div>
                    </div>
                    <p className="shrink-0 text-sm font-bold text-ink">
                      {formatINR((Number(entry.qty) || 0) * Number(item.price || 0))}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Sticky Summary & Place Order CTA */}
        <aside className="lg:col-span-4">
          <div className="sticky top-22 space-y-4 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)] sm:p-6">
            <h2 className="border-b border-ink/8 pb-3 text-base font-bold text-ink">
              Order Summary
            </h2>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-ink/70">
                <span>Subtotal ({items.length} item{items.length === 1 ? "" : "s"})</span>
                <span className="font-semibold text-ink">{formatINR(subtotal)}</span>
              </div>
              <div className="flex justify-between text-ink/70">
                <span>Platform Fee</span>
                <span className="font-bold text-emerald">FREE</span>
              </div>
              <div className="flex justify-between border-t border-ink/10 pt-3 text-base font-bold text-ink">
                <span>Total Payable</span>
                <span className="text-xl text-emerald">{formatINR(subtotal)}</span>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink text-sm font-bold text-mint shadow-md transition-colors hover:bg-emerald hover:text-cream disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Placing Order...
                </>
              ) : (
                `Place Order · ${formatINR(subtotal)}`
              )}
            </button>

            <p className="flex items-start gap-2 rounded-2xl bg-sage/50 p-3 text-[11px] leading-relaxed text-ink/70">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald" aria-hidden="true" />
              <span>
                After placing your order, WhatsApp opens automatically with your Order ID, full
                details, and <strong>Kanan Biotech Pvt. Ltd. (KBTech)</strong>.
              </span>
            </p>
          </div>
        </aside>
      </form>
    </section>
  );
}
