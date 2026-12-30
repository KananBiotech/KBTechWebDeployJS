import { useEffect, useState } from "react";
import {
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Droplets,
  Fish,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Scale,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  X,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import {
  buildBuyerOrderMessage,
  buildSmsHref,
  buildTelHref,
  buildWhatsAppHref,
  DELIVERY_SLOTS,
  formatINR,
  PAYMENT_METHODS,
  placeCommunityOrder,
} from "../../services/community.js";
import OrderTracker from "./OrderTracker.jsx";

export default function ListingDetailModal({
  listing,
  onClose,
  onOrderSuccess,
  initialQuantity = null,
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const minQty = Number(listing?.min_order || 1);
  const maxQty = Number(listing?.quantity || minQty);

  const [quantity, setQuantity] = useState(() => {
    const num = Number(initialQuantity);
    if (Number.isFinite(num) && num >= minQty) return Math.min(maxQty, num);
    return minQty;
  });
  const [deliveryType, setDeliveryType] = useState(
    listing?.delivery_option === "Local Delivery" ? "Local Delivery" : "Farm Pickup",
  );
  const [paymentMethod, setPaymentMethod] = useState(
    listing?.delivery_option === "Local Delivery" ? "Cash on Delivery" : "Pay at Farm Pickup",
  );
  const [deliverySlot, setDeliverySlot] = useState(DELIVERY_SLOTS[0]);
  const [buyerName, setBuyerName] = useState(user?.name || "");
  const [buyerPhone, setBuyerPhone] = useState(user?.phone || "");
  const [buyerAltPhone, setBuyerAltPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState(user?.location?.display_name || "");
  const [landmark, setLandmark] = useState("");
  const [pincode, setPincode] = useState(user?.location?.pincode || "");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [placedOrder, setPlacedOrder] = useState(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  if (!listing) return null;

  const isOwner = user && String(user.id) === String(listing.seller_id);
  const loc = listing.farm?.location;
  const fullLocation =
    loc?.display_name ||
    [loc?.area, loc?.city, loc?.district, loc?.state, loc?.pincode]
      .filter(Boolean)
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .join(", ") ||
    "Location provided by seller";

  const phoneRaw = listing.farm?.phone || "";
  const waTarget = listing.farm?.whatsapp || phoneRaw;
  const numericQty = Math.max(0, Number(quantity) || 0);
  const totalAmount = numericQty * Number(listing.price || 0);

  const inquiryMessage = buildBuyerOrderMessage({
    listing,
    quantity: numericQty || minQty,
    buyerName: buyerName.trim() || user?.name || "",
    buyerPhone: buyerPhone.trim() || user?.phone || "",
    buyerAltPhone: buyerAltPhone.trim(),
    deliveryType,
    deliverySlot,
    paymentMethod,
    deliveryAddress: deliveryAddress.trim(),
    landmark: landmark.trim(),
    pincode: pincode.trim(),
    note: note.trim(),
  });
  const callHref = buildTelHref(phoneRaw);
  const smsHref = buildSmsHref(phoneRaw || waTarget, inquiryMessage);
  const waHref = buildWhatsAppHref(waTarget, inquiryMessage);

  const placedMessage = placedOrder ? buildBuyerOrderMessage({ order: placedOrder }) : "";
  const placedWaTarget = placedOrder?.farm_whatsapp || placedOrder?.farm_phone || waTarget;
  const placedPhone = placedOrder?.farm_phone || phoneRaw || placedWaTarget;
  const placedCallHref = buildTelHref(placedPhone);
  const placedSmsHref = buildSmsHref(placedPhone, placedMessage);
  const placedWaHref = buildWhatsAppHref(placedWaTarget, placedMessage);

  const handleCopyMessage = async () => {
    if (!placedMessage) return;
    try {
      await navigator.clipboard.writeText(placedMessage);
      setCopiedMsg(true);
      window.setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleOrder = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate("/login", { state: { from: location.pathname } });
      return;
    }
    setError("");
    if (numericQty < minQty) {
      setError(`Minimum order is ${minQty} ${listing.unit}.`);
      return;
    }
    if (numericQty > maxQty) {
      setError(`Only ${maxQty} ${listing.unit} available right now.`);
      return;
    }
    if (buyerPhone.replace(/\D/g, "").length < 7) {
      setError("Please enter a valid phone number so the farmer can reach you.");
      return;
    }
    if (deliveryType === "Local Delivery" && deliveryAddress.trim().length < 5) {
      setError("Please enter your full delivery address.");
      return;
    }

    setSubmitting(true);
    try {
      const order = await placeCommunityOrder(listing.id, {
        quantity: numericQty,
        delivery_type: deliveryType,
        payment_method: paymentMethod,
        delivery_slot: deliverySlot,
        buyer_name: buyerName.trim() || user.name,
        buyer_phone: buyerPhone.trim(),
        buyer_alt_phone: buyerAltPhone.trim(),
        delivery_address: deliveryAddress.trim(),
        landmark: landmark.trim(),
        pincode: pincode.trim(),
        note: note.trim(),
      });
      setPlacedOrder(order);
      onOrderSuccess?.(order);

      // Automatically prepare & open the 1st WhatsApp order message with company name & full order details
      const autoMsg = buildBuyerOrderMessage({ order });
      const autoWaUrl = buildWhatsAppHref(
        order.farm_whatsapp || order.farm_phone || waTarget,
        autoMsg,
      );
      if (autoWaUrl) {
        window.open(autoWaUrl, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      setError(err.message || "Could not place order right now.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={listing.fish_name}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-3 backdrop-blur-sm sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="relative max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-[28px] border border-cream/15 bg-paper text-ink shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close listing details"
          className="absolute top-4 right-4 z-10 grid size-10 place-items-center rounded-full border border-cream/20 bg-ink/80 text-cream transition-colors hover:bg-emerald"
        >
          <X className="size-5" />
        </button>

        <div className="grid lg:grid-cols-12">
          {/* Left: Product Photo + specs + Farm Details & Contact */}
          <div className="lg:col-span-6">
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-ink-2 via-ink-3 to-emerald/70 lg:rounded-tl-[28px]">
              {listing.image_url ? (
                <img
                  src={listing.image_url}
                  alt={listing.fish_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-mint">
                  <Fish className="size-16" aria-hidden="true" />
                  <span className="text-sm text-cream/70">{listing.category}</span>
                </div>
              )}

              <div className="absolute bottom-3.5 left-3.5 flex flex-wrap gap-1.5">
                {listing.is_best_match && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-mint px-2.5 py-1 text-[11px] font-bold text-ink">
                    <Sparkles className="size-3" aria-hidden="true" />
                    Best Match
                  </span>
                )}
                {listing.is_lowest_nearby && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber px-2.5 py-1 text-[11px] font-bold text-ink">
                    <Award className="size-3" aria-hidden="true" />
                    Lowest Nearby
                  </span>
                )}
                {listing.proximity_label && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-ink/85 px-2.5 py-1 text-[11px] font-semibold text-mint backdrop-blur-md">
                    <MapPin className="size-3" aria-hidden="true" />
                    {listing.proximity_label}
                  </span>
                )}
              </div>
            </div>

            <div className="p-6 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold tracking-wider text-emerald uppercase">
                    {listing.category}
                  </p>
                  <h2 className="mt-0.5 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                    {listing.fish_name}
                  </h2>
                </div>
                <div className="rounded-2xl bg-ink px-4 py-2 text-right text-cream">
                  <p className="text-xl font-bold text-mint">{formatINR(listing.price)}</p>
                  <p className="text-[11px] text-cream/65">per {listing.unit}</p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div className="rounded-2xl border border-ink/10 bg-cream/65 p-3">
                  <p className="flex items-center gap-1 text-[11px] text-ink/55">
                    <Scale className="size-3.5 text-emerald" aria-hidden="true" />
                    Stock
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-ink">
                    {listing.quantity} {listing.unit}
                  </p>
                </div>
                <div className="rounded-2xl border border-ink/10 bg-cream/65 p-3">
                  <p className="flex items-center gap-1 text-[11px] text-ink/55">
                    <Droplets className="size-3.5 text-emerald" aria-hidden="true" />
                    Culture
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-ink">{listing.farming_type}</p>
                </div>
                <div className="rounded-2xl border border-ink/10 bg-cream/65 p-3">
                  <p className="flex items-center gap-1 text-[11px] text-ink/55">
                    <Truck className="size-3.5 text-emerald" aria-hidden="true" />
                    Fulfillment
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-ink">{listing.delivery_option}</p>
                </div>
                {listing.avg_weight && (
                  <div className="rounded-2xl border border-ink/10 bg-cream/65 p-3">
                    <p className="text-[11px] text-ink/55">Size / Grade</p>
                    <p className="mt-0.5 text-sm font-bold text-ink">{listing.avg_weight}</p>
                  </div>
                )}
                {listing.freshness && (
                  <div className="rounded-2xl border border-ink/10 bg-cream/65 p-3">
                    <p className="text-[11px] text-ink/55">Freshness</p>
                    <p className="mt-0.5 text-sm font-bold text-ink">{listing.freshness}</p>
                  </div>
                )}
                {listing.harvest_date && (
                  <div className="rounded-2xl border border-ink/10 bg-cream/65 p-3">
                    <p className="flex items-center gap-1 text-[11px] text-ink/55">
                      <Calendar className="size-3.5 text-emerald" aria-hidden="true" />
                      Harvest
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-ink">{listing.harvest_date}</p>
                  </div>
                )}
              </div>

              {listing.description && (
                <p className="mt-4 text-sm leading-relaxed text-ink/70">{listing.description}</p>
              )}

              {/* Verified Farm Details & Direct Contact */}
              <div className="mt-5 rounded-2xl border border-emerald/20 bg-sage/55 p-4">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-emerald uppercase">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Seller & Farm Contact
                </p>
                <h3 className="mt-1 flex items-center gap-2 text-base font-bold text-ink">
                  <Store className="size-4 text-emerald" aria-hidden="true" />
                  {listing.farm?.name}
                </h3>
                <p className="text-xs text-ink/70">
                  Owner: <span className="font-semibold text-ink">{listing.farm?.owner_name}</span>
                  {listing.farm?.farm_size ? ` · ${listing.farm.farm_size}` : ""}
                </p>
                <p className="mt-2 flex items-start gap-1.5 text-xs text-ink/75">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-emerald" aria-hidden="true" />
                  <span>{fullLocation}</span>
                </p>
                {(callHref || waHref || smsHref) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {callHref && (
                      <a
                        href={callHref}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-ink px-3.5 text-xs font-semibold text-cream transition-colors hover:bg-emerald"
                      >
                        <Phone className="size-3.5" aria-hidden="true" />
                        Call {phoneRaw}
                      </a>
                    )}
                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 text-xs font-bold text-ink transition-colors hover:bg-emerald hover:text-cream"
                      >
                        <MessageCircle className="size-3.5" aria-hidden="true" />
                        WhatsApp
                      </a>
                    )}
                    {smsHref && (
                      <a
                        href={smsHref}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald/30 bg-paper px-3.5 text-xs font-semibold text-emerald transition-colors hover:bg-emerald hover:text-cream"
                      >
                        <MessageSquare className="size-3.5" aria-hidden="true" />
                        SMS
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Flipkart / Amazon-Style Checkout & Order Confirmation */}
          <div className="border-t border-ink/10 bg-cream/65 p-6 sm:p-7 lg:col-span-6 lg:border-t-0 lg:border-l">
            {placedOrder ? (
              <div className="space-y-5 py-2">
                <div className="text-center">
                  <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-emerald text-mint">
                    <CheckCircle2 className="size-8" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-2xl font-bold text-ink">Order Confirmed!</h3>
                  <p className="mt-1 text-xs text-ink/60">
                    Your order has been sent directly to <strong>{placedOrder.farm_name}</strong>.
                  </p>
                  <span className="mt-3 inline-block rounded-xl bg-ink px-4 py-1.5 font-mono text-sm font-bold text-mint">
                    Order ID: {placedOrder.order_code}
                  </span>
                </div>

                {/* Live Tracker right in confirmation */}
                <OrderTracker order={placedOrder} defaultExpanded />

                {/* Receipt Summary */}
                <div className="space-y-1.5 rounded-2xl border border-ink/10 bg-paper p-4 text-xs">
                  <div className="flex justify-between">
                    <span className="text-ink/60">Item</span>
                    <span className="font-semibold text-ink">
                      {placedOrder.quantity} {placedOrder.unit} {placedOrder.fish_name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink/60">Payment</span>
                    <span className="font-semibold text-ink">{placedOrder.payment_method}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink/60">Delivery Slot</span>
                    <span className="font-semibold text-ink">{placedOrder.delivery_slot}</span>
                  </div>
                  <div className="flex justify-between border-t border-ink/8 pt-2 text-sm">
                    <span className="font-bold text-ink">Total Payable</span>
                    <span className="font-bold text-emerald">
                      {formatINR(placedOrder.total_price)}
                    </span>
                  </div>
                </div>

                {/* Auto-generated WhatsApp / SMS order message preview */}
                {placedMessage && (
                  <div className="rounded-2xl border border-emerald/25 bg-sage/45 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-emerald uppercase">
                        <MessageCircle className="size-3.5" aria-hidden="true" />
                        Auto WhatsApp Order Message Ready
                      </p>
                      <button
                        type="button"
                        onClick={handleCopyMessage}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald/25 bg-paper px-2.5 text-[11px] font-semibold text-emerald transition-colors hover:bg-emerald hover:text-cream"
                      >
                        {copiedMsg ? (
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
                    <pre className="mt-2 max-h-36 overflow-y-auto rounded-xl border border-ink/8 bg-paper p-3 font-sans text-[11px] leading-relaxed whitespace-pre-wrap text-ink/80">
                      {placedMessage}
                    </pre>
                  </div>
                )}

                <div className="space-y-2">
                  {(placedWaHref || placedSmsHref || placedCallHref) && (
                    <div className="grid gap-2 sm:grid-cols-3">
                      {placedWaHref && (
                        <a
                          href={placedWaHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-3 text-xs font-bold text-ink transition-colors hover:bg-emerald hover:text-cream"
                        >
                          <MessageCircle className="size-4" aria-hidden="true" />
                          WhatsApp
                        </a>
                      )}
                      {placedSmsHref && (
                        <a
                          href={placedSmsHref}
                          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald/30 bg-paper px-3 text-xs font-bold text-emerald transition-colors hover:bg-emerald hover:text-cream"
                        >
                          <MessageSquare className="size-4" aria-hidden="true" />
                          SMS Seller
                        </a>
                      )}
                      {placedCallHref && (
                        <a
                          href={placedCallHref}
                          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-ink/15 bg-paper px-3 text-xs font-bold text-ink transition-colors hover:border-emerald hover:text-emerald"
                        >
                          <Phone className="size-4" aria-hidden="true" />
                          Call Farm
                        </a>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-11 w-full rounded-xl bg-ink px-6 text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
                  >
                    Track in My Orders
                  </button>
                </div>
              </div>
            ) : isOwner ? (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                <span className="grid size-14 place-items-center rounded-2xl bg-sage text-emerald">
                  <Store className="size-6" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-xl font-bold text-ink">This is your listing</h3>
                <p className="mt-2 max-w-xs text-sm text-ink/60">
                  Track incoming buyer orders and update delivery status from your{" "}
                  <strong>Dashboard → Sales & Tracking</strong> panel.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    navigate("/dashboard");
                  }}
                  className="mt-5 h-10 rounded-full bg-ink px-5 text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
                >
                  Open Seller Dashboard
                </button>
              </div>
            ) : listing.status === "sold" ? (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                <h3 className="text-xl font-bold text-ink">Currently Sold Out</h3>
                <p className="mt-2 text-sm text-ink/60">
                  Check other nearby farms for {listing.fish_name} at the lowest prices.
                </p>
              </div>
            ) : (
              <form onSubmit={handleOrder} className="space-y-3.5">
                <div>
                  <p className="text-[11px] font-bold tracking-wider text-emerald uppercase">
                    Express Farm Checkout
                  </p>
                  <h3 className="mt-0.5 text-2xl font-bold tracking-tight text-ink">
                    Order Now
                  </h3>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink/75">
                      Quantity ({listing.unit})
                    </label>
                    <input
                      type="number"
                      min={minQty}
                      max={maxQty}
                      step="any"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-paper px-3 text-sm font-bold outline-none focus:border-emerald"
                    />
                    <p className="mt-0.5 text-[10px] text-ink/50">
                      Min {minQty} · Max {maxQty} {listing.unit}
                    </p>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink/75">
                      <Clock className="mr-1 inline size-3 text-emerald" aria-hidden="true" />
                      Preferred Slot
                    </label>
                    <select
                      value={deliverySlot}
                      onChange={(e) => setDeliverySlot(e.target.value)}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-paper px-2.5 text-xs font-medium outline-none focus:border-emerald"
                    >
                      {DELIVERY_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Delivery Type */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink/75">
                    Delivery Method
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {["Farm Pickup", "Local Delivery"].map((opt) => {
                      const disabled =
                        (listing.delivery_option === "Farm Pickup" && opt === "Local Delivery") ||
                        (listing.delivery_option === "Local Delivery" && opt === "Farm Pickup");
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            setDeliveryType(opt);
                            setPaymentMethod(
                              opt === "Farm Pickup" ? "Pay at Farm Pickup" : "Cash on Delivery",
                            );
                          }}
                          className={`h-9 rounded-xl border text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                            deliveryType === opt
                              ? "border-ink bg-ink text-mint"
                              : "border-ink/15 bg-paper text-ink/70 hover:border-emerald"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Payment Method */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink/75">
                    <CreditCard className="mr-1 inline size-3 text-emerald" aria-hidden="true" />
                    Payment Option
                  </label>
                  <div className="grid gap-1.5 sm:grid-cols-3">
                    {PAYMENT_METHODS.map((pm) => (
                      <button
                        key={pm}
                        type="button"
                        onClick={() => setPaymentMethod(pm)}
                        className={`rounded-xl border px-2 py-2 text-[11px] font-semibold transition-colors ${
                          paymentMethod === pm
                            ? "border-emerald bg-sage text-emerald"
                            : "border-ink/12 bg-paper text-ink/65 hover:border-emerald/50"
                        }`}
                      >
                        {pm}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Buyer Contact Info */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink/75">
                      Full Name
                    </label>
                    <input
                      type="text"
                      placeholder="Your name"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-paper px-3 text-xs outline-none focus:border-emerald"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink/75">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      placeholder="+91 98765 43210"
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-paper px-3 text-xs outline-none focus:border-emerald"
                    />
                  </div>
                </div>

                {deliveryType === "Local Delivery" && (
                  <div className="space-y-2.5">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-ink/75">
                        Full Delivery Address *
                      </label>
                      <input
                        type="text"
                        placeholder="House/Shop, Street, Area, District"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        className="h-10 w-full rounded-xl border border-ink/15 bg-paper px-3 text-xs outline-none focus:border-emerald"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder="Landmark"
                        value={landmark}
                        onChange={(e) => setLandmark(e.target.value)}
                        className="h-9 rounded-xl border border-ink/15 bg-paper px-3 text-xs outline-none focus:border-emerald"
                      />
                      <input
                        type="text"
                        placeholder="Pincode"
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value)}
                        className="h-9 rounded-xl border border-ink/15 bg-paper px-3 text-xs outline-none focus:border-emerald"
                      />
                      <input
                        type="tel"
                        placeholder="Alt Phone"
                        value={buyerAltPhone}
                        onChange={(e) => setBuyerAltPhone(e.target.value)}
                        className="h-9 rounded-xl border border-ink/15 bg-paper px-3 text-xs outline-none focus:border-emerald"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <textarea
                    rows={2}
                    placeholder="Order note for farmer (live packing, cutting preference, gate instructions)..."
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full resize-none rounded-xl border border-ink/15 bg-paper px-3 py-2 text-xs outline-none focus:border-emerald"
                  />
                </div>

                {/* Amazon / Flipkart Price Details Box */}
                <div className="space-y-1.5 rounded-2xl border border-ink/10 bg-paper p-3.5 text-xs">
                  <div className="flex justify-between text-ink/65">
                    <span>
                      Price ({numericQty} {listing.unit} × {formatINR(listing.price)})
                    </span>
                    <span className="font-semibold text-ink">{formatINR(totalAmount)}</span>
                  </div>
                  <div className="flex justify-between text-ink/65">
                    <span>Platform Fee</span>
                    <span className="font-bold text-emerald">FREE</span>
                  </div>
                  <div className="flex justify-between border-t border-ink/8 pt-2">
                    <span className="text-sm font-bold text-ink">Total Payable</span>
                    <span className="text-xl font-bold text-emerald">
                      {formatINR(totalAmount)}
                    </span>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="h-12 w-full rounded-xl bg-ink text-sm font-bold text-mint shadow-md transition-colors hover:bg-emerald hover:text-cream disabled:opacity-60"
                >
                  {submitting
                    ? "Placing your order..."
                    : user
                      ? `Buy Now · ${formatINR(totalAmount)}`
                      : "Sign in to Buy Now"}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
