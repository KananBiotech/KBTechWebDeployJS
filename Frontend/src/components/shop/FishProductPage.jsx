import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Droplets,
  Fish,
  Heart,
  Lock,
  LogIn,
  MapPin,
  MessageCircle,
  MessageSquare,
  Minus,
  Phone,
  Plus,
  Scale,
  Share2,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  Truck,
} from "lucide-react";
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
import OrderTracker from "../community/OrderTracker.jsx";

export default function FishProductPage({
  listing,
  allListings = [],
  user,
  isSaved = false,
  initialQuantity = null,
  backLabel = "Back",
  onBack,
  onToggleWishlist,
  onAddToCart,
  onSelectProduct,
  onRequireSignIn,
  onAskAiAboutProduct,
  onOrderSuccess,
  onOpenCart,
  cartCount = 0,
  onNotify,
}) {
  const minQty = Number(listing?.min_order || 1);
  const maxQty = Number(listing?.quantity || minQty);
  const isLocked = !user || Boolean(listing?.privacy_locked);
  const isOwner = user && String(user.id) === String(listing?.seller_id);

  const [quantity, setQuantity] = useState(() => {
    const num = Number(initialQuantity);
    if (Number.isFinite(num) && num >= minQty) return Math.min(maxQty, num);
    return minQty;
  });
  const [checkoutOpen, setCheckoutOpen] = useState(false);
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

  const checkoutRef = useRef(null);

  useEffect(() => {
    const num = Number(initialQuantity);
    setQuantity(
      Number.isFinite(num) && num >= minQty ? Math.min(maxQty, num) : minQty,
    );
    setCheckoutOpen(false);
    setPlacedOrder(null);
    setError("");
  }, [listing?.id, initialQuantity, minQty, maxQty]);

  const relatedProducts = useMemo(() => {
    if (!listing) return [];
    const sameCat = allListings.filter(
      (item) =>
        String(item.id) !== String(listing.id) &&
        item.category === listing.category,
    );
    const others = allListings.filter(
      (item) =>
        String(item.id) !== String(listing.id) &&
        item.category !== listing.category,
    );
    return [...sameCat, ...others].slice(0, 6);
  }, [allListings, listing]);

  if (!listing) return null;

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
  const numericQty = Math.max(minQty, Math.min(maxQty, Number(quantity) || minQty));
  const totalAmount = numericQty * Number(listing.price || 0);

  const inquiryMessage = buildBuyerOrderMessage({
    listing,
    quantity: numericQty,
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
  const callHref = !isLocked ? buildTelHref(phoneRaw) : "";
  const smsHref = !isLocked ? buildSmsHref(phoneRaw || waTarget, inquiryMessage) : "";
  const waHref = !isLocked ? buildWhatsAppHref(waTarget, inquiryMessage) : "";

  const placedMessage = placedOrder ? buildBuyerOrderMessage({ order: placedOrder }) : "";
  const placedWaTarget = placedOrder?.farm_whatsapp || placedOrder?.farm_phone || waTarget;
  const placedPhone = placedOrder?.farm_phone || phoneRaw || placedWaTarget;

  const quickQtys = [...new Set([minQty, 2, 5, 10, 20].filter((q) => q >= minQty && q <= maxQty))].slice(0, 4);

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/app?mode=app&product=${encodeURIComponent(listing.id)}`;
    const shareText = `${listing.fish_name} — ${formatINR(listing.price)}/${listing.unit} on KBTech Fresh Fish Store`;
    try {
      if (navigator.share) {
        await navigator.share({ title: listing.fish_name, text: shareText, url: shareUrl });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        onNotify?.("Product link copied to clipboard.", { title: "Link Copied" });
      }
    } catch {
      // ignore cancel
    }
  };

  const handleOpenCheckout = () => {
    if (isLocked) {
      onRequireSignIn?.();
      return;
    }
    setCheckoutOpen(true);
    window.setTimeout(() => {
      checkoutRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (isLocked) {
      onRequireSignIn?.();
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

  const handleCopyMessage = async () => {
    if (!placedMessage) return;
    try {
      await navigator.clipboard.writeText(placedMessage);
      setCopiedMsg(true);
      window.setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      // ignore
    }
  };

  const specCards = [
    { icon: Scale, label: "Stock", value: `${listing.quantity} ${listing.unit}` },
    { icon: Droplets, label: "Culture", value: listing.farming_type || "Earthen Pond" },
    { icon: Truck, label: "Fulfillment", value: listing.delivery_option || "Both" },
    ...(listing.avg_weight ? [{ label: "Size / Grade", value: listing.avg_weight }] : []),
    ...(listing.freshness ? [{ label: "Freshness", value: listing.freshness }] : []),
    ...(listing.harvest_date
      ? [{ icon: Calendar, label: "Harvest", value: listing.harvest_date }]
      : []),
  ];

  return (
    <article className="space-y-6 pb-8">
      {/* Sticky Breadcrumb / Product Action Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-paper px-3.5 text-xs font-bold text-ink transition-colors hover:border-emerald hover:text-emerald"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          {backLabel}
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleShare}
            aria-label="Share product"
            className="grid size-9 place-items-center rounded-full border border-ink/15 bg-paper text-ink/75 hover:border-emerald hover:text-emerald"
          >
            <Share2 className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onToggleWishlist?.(listing.id)}
            aria-label={isSaved ? "Remove from saved" : "Save item"}
            className={`grid size-9 place-items-center rounded-full border transition-colors ${
              isSaved
                ? "border-red-200 bg-red-500 text-white"
                : "border-ink/15 bg-paper text-ink/75 hover:text-red-500"
            }`}
          >
            <Heart className={`size-4 ${isSaved ? "fill-current" : ""}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onOpenCart}
            aria-label="Open cart"
            className="relative grid size-9 place-items-center rounded-full border border-ink/15 bg-paper text-ink/75 hover:border-emerald hover:text-emerald"
          >
            <ShoppingCart className="size-4" aria-hidden="true" />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 grid size-4.5 place-items-center rounded-full bg-emerald text-[9px] font-bold text-white">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Main E-Commerce Product Split Layout (SS Supplement / D2C Product Page style) */}
      <div className="overflow-hidden rounded-[28px] border border-ink/10 bg-paper shadow-[0_18px_50px_-30px_rgba(7,17,14,0.28)]">
        <div className="grid lg:grid-cols-12">
          {/* LEFT: Large Hero Product Image + Badges + Trust Row */}
          <div className="lg:col-span-6">
            <div className="relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-ink-2 via-ink-3 to-emerald/70 sm:aspect-[16/11] lg:h-full lg:min-h-[420px]">
              {listing.image_url ? (
                <img
                  src={listing.image_url}
                  alt={listing.fish_name}
                  className="size-full object-cover"
                />
              ) : (
                <div className="flex size-full flex-col items-center justify-center gap-2 text-mint">
                  <Fish className="size-20" aria-hidden="true" />
                  <span className="text-sm text-cream/75">{listing.category}</span>
                </div>
              )}

              <div className="absolute bottom-4 left-4 flex flex-wrap gap-1.5">
                {listing.is_best_match && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-mint px-3 py-1 text-[11px] font-bold text-ink shadow-md">
                    <Sparkles className="size-3" aria-hidden="true" />
                    Best Match
                  </span>
                )}
                {listing.is_lowest_nearby && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber px-3 py-1 text-[11px] font-bold text-ink shadow-md">
                    <Award className="size-3" aria-hidden="true" />
                    Lowest Nearby
                  </span>
                )}
                {listing.proximity_label && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-ink/88 px-3 py-1 text-[11px] font-semibold text-mint backdrop-blur-md">
                    <MapPin className="size-3" aria-hidden="true" />
                    {listing.proximity_label}
                  </span>
                )}
              </div>

              <span className="absolute top-4 left-4 rounded-full border border-white/25 bg-ink/75 px-3 py-1 text-[10px] font-bold tracking-wider text-mint uppercase backdrop-blur-md">
                {listing.status === "sold"
                  ? "Sold Out"
                  : listing.status === "limited"
                    ? "Limited Stock"
                    : "In Stock"}
              </span>
            </div>
          </div>

          {/* RIGHT: Title, Price Box, Specs, Quantity & Buy CTAs */}
          <div className="flex flex-col p-5 sm:p-7 lg:col-span-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold tracking-wider text-emerald uppercase">
                  {listing.category}
                </p>
                <h1 className="mt-0.5 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
                  {listing.fish_name}
                </h1>
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  {isLocked ? (
                    <span className="text-ink/60">Verified Farm Seller (Sign in to reveal)</span>
                  ) : (
                    <span>{listing.farm?.name || "Verified Farm"}</span>
                  )}
                </p>
              </div>

              <div className="rounded-2xl bg-ink px-4 py-2.5 text-right text-cream shadow-md">
                <p className="text-2xl font-extrabold text-mint">{formatINR(listing.price)}</p>
                <p className="text-[11px] text-cream/65">per {listing.unit}</p>
              </div>
            </div>

            {/* 6-Card Spec Grid matching the user's exact screenshot */}
            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {specCards.map((sp) => {
                const Icon = sp.icon;
                return (
                  <div
                    key={sp.label}
                    className="rounded-2xl border border-ink/10 bg-cream/65 p-3"
                  >
                    <p className="flex items-center gap-1 text-[11px] text-ink/55">
                      {Icon && <Icon className="size-3.5 text-emerald" aria-hidden="true" />}
                      {sp.label}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-ink">{sp.value}</p>
                  </div>
                );
              })}
            </div>

            {/* Description */}
            {listing.description && (
              <p className="mt-4 text-sm leading-relaxed text-ink/75">
                {listing.description}
              </p>
            )}

            {/* Quantity Picker + Subtotal */}
            <div className="mt-5 rounded-2xl border border-ink/10 bg-cream/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-ink">
                    Select Quantity ({listing.unit})
                  </p>
                  <p className="text-[11px] text-ink/55">
                    Min {minQty} {listing.unit} • Available {maxQty} {listing.unit}
                  </p>
                </div>

                <div className="flex items-center gap-1 rounded-xl border border-ink/15 bg-white p-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((q) => Math.max(minQty, (Number(q) || minQty) - 1))}
                    className="grid size-8 place-items-center rounded-lg text-ink hover:bg-cream"
                  >
                    <Minus className="size-4" />
                  </button>
                  <input
                    type="number"
                    min={minQty}
                    max={maxQty}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    aria-label="Quantity"
                    className="h-8 w-14 text-center text-sm font-extrabold text-ink outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((q) => Math.min(maxQty, (Number(q) || minQty) + 1))}
                    className="grid size-8 place-items-center rounded-lg text-ink hover:bg-cream"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              </div>

              {quickQtys.length > 1 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {quickQtys.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuantity(q)}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                        Number(quantity) === q
                          ? "bg-ink text-mint"
                          : "border border-ink/12 bg-white text-ink/70 hover:border-emerald"
                      }`}
                    >
                      {q} {listing.unit}
                    </button>
                  ))}
                  <span className="ml-auto text-sm font-extrabold text-emerald">
                    Total: {formatINR(totalAmount)}
                  </span>
                </div>
              )}
            </div>

            {/* Primary E-Commerce Action Buttons */}
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (isLocked) return onRequireSignIn?.();
                  onAddToCart?.(listing, numericQty);
                }}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border-2 border-emerald/40 bg-sage/65 px-4 text-xs font-extrabold text-emerald transition-colors hover:bg-emerald hover:text-cream sm:text-sm"
              >
                <ShoppingCart className="size-4" aria-hidden="true" />
                Add to Cart
              </button>
              <button
                type="button"
                onClick={handleOpenCheckout}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-ink px-4 text-xs font-extrabold text-mint transition-colors hover:bg-emerald hover:text-cream sm:text-sm"
              >
                <ShoppingBag className="size-4" aria-hidden="true" />
                {isLocked ? "Sign In to Buy" : `Buy Now · ${formatINR(totalAmount)}`}
              </button>
            </div>

            {/* Ask KBTech Assistant shortcut */}
            <button
              type="button"
              onClick={() =>
                onAskAiAboutProduct?.(
                  `Tell me about ${listing.fish_name} (${listing.category}), ideal freshness checks, and how to cook or store it.`,
                )
              }
              className="mt-2.5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-ink/12 bg-cream/70 text-xs font-bold text-ink transition-colors hover:border-emerald hover:text-emerald"
            >
              <Sparkles className="size-3.5 text-emerald" aria-hidden="true" />
              Ask Your KBTech Assistant about {listing.fish_name}
            </button>
          </div>
        </div>
      </div>

      {/* Seller & Farm Contact Card */}
      <div className="rounded-[26px] border border-emerald/25 bg-sage/55 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-emerald uppercase">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Seller &amp; Farm Contact
            </p>
            {isLocked ? (
              <div className="mt-1.5 space-y-1">
                <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
                  <Lock className="size-4 text-emerald" aria-hidden="true" />
                  <span className="blur-[4px] select-none">Verified KBTech Aqua Farm</span>
                </p>
                <p className="text-xs text-ink/65">
                  Sign in to view the farm name, exact address, phone number, WhatsApp &amp; SMS contact.
                </p>
              </div>
            ) : (
              <>
                <h2 className="mt-1 flex items-center gap-2 text-lg font-bold text-ink">
                  <Store className="size-4.5 text-emerald" aria-hidden="true" />
                  {listing.farm?.name}
                </h2>
                <p className="text-xs text-ink/75">
                  Owner:{" "}
                  <span className="font-semibold text-ink">
                    {listing.farm?.owner_name || "Verified Farmer"}
                  </span>
                  {listing.farm?.farm_size ? ` · ${listing.farm.farm_size}` : ""}
                </p>
                <p className="mt-1.5 flex items-start gap-1.5 text-xs text-ink/75">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-emerald" aria-hidden="true" />
                  <span>{fullLocation}</span>
                </p>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {isLocked ? (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-5 text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
              >
                <LogIn className="size-4" aria-hidden="true" />
                Sign In to Contact Seller
              </button>
            ) : (
              <>
                {callHref && (
                  <a
                    href={callHref}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-bold text-cream hover:bg-emerald"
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
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#25D366] px-4 text-xs font-bold text-ink hover:bg-emerald hover:text-cream"
                  >
                    <MessageCircle className="size-3.5" aria-hidden="true" />
                    WhatsApp
                  </a>
                )}
                {smsHref && (
                  <a
                    href={smsHref}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald/35 bg-paper px-4 text-xs font-bold text-emerald hover:bg-emerald hover:text-cream"
                  >
                    <MessageSquare className="size-3.5" aria-hidden="true" />
                    SMS
                  </a>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Inline Order & Checkout Section (when Buy Now is clicked or order placed) */}
      {(checkoutOpen || placedOrder) && !isLocked && (
        <section
          ref={checkoutRef}
          className="scroll-mt-20 rounded-[28px] border border-emerald/25 bg-paper p-5 shadow-md sm:p-7"
        >
          {placedOrder ? (
            <div className="mx-auto max-w-xl space-y-5 py-2">
              <div className="text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-emerald text-mint">
                  <CheckCircle2 className="size-8" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-2xl font-bold text-ink">Order Confirmed!</h2>
                <p className="mt-1 text-xs text-ink/60">
                  Sent directly to <strong>{placedOrder.farm_name}</strong>.
                </p>
                <span className="mt-3 inline-block rounded-xl bg-ink px-4 py-1.5 font-mono text-sm font-bold text-mint">
                  Order ID: {placedOrder.order_code}
                </span>
              </div>

              <OrderTracker order={placedOrder} defaultExpanded />

              <div className="flex flex-wrap justify-center gap-2">
                {buildWhatsAppHref(placedWaTarget, placedMessage) && (
                  <a
                    href={buildWhatsAppHref(placedWaTarget, placedMessage)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#25D366] px-4 text-xs font-bold text-ink"
                  >
                    <MessageCircle className="size-4" />
                    Send on WhatsApp
                  </a>
                )}
                {buildTelHref(placedPhone) && (
                  <a
                    href={buildTelHref(placedPhone)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-bold text-cream"
                  >
                    <Phone className="size-4" />
                    Call Farm
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-ink/15 bg-cream px-4 text-xs font-bold text-ink"
                >
                  {copiedMsg ? <Check className="size-4 text-emerald" /> : <Copy className="size-4" />}
                  {copiedMsg ? "Copied" : "Copy Order Text"}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handlePlaceOrder} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/8 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-ink">Complete Your Order</h2>
                  <p className="text-xs text-ink/60">
                    {numericQty} {listing.unit} {listing.fish_name} • Total{" "}
                    <strong className="text-emerald">{formatINR(totalAmount)}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(false)}
                  className="text-xs font-bold text-ink/55 hover:text-ink"
                >
                  Close
                </button>
              </div>

              {isOwner && (
                <div className="rounded-xl border border-amber/40 bg-amber/15 px-3.5 py-2.5 text-xs font-medium text-amber-950">
                  This is your own listing. Switch to a buyer account to place an order.
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  {error}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">Fulfillment</span>
                  <select
                    value={deliveryType}
                    onChange={(e) => setDeliveryType(e.target.value)}
                    className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                  >
                    {(listing.delivery_option === "Farm Pickup"
                      ? ["Farm Pickup"]
                      : listing.delivery_option === "Local Delivery"
                        ? ["Local Delivery"]
                        : ["Farm Pickup", "Local Delivery"]
                    ).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs">
                  <span className="mb-1 flex items-center gap-1 font-semibold text-ink/70">
                    <CreditCard className="size-3 text-emerald" /> Payment Method
                  </span>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">Your Name</span>
                  <input
                    type="text"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                  />
                </label>
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">Phone *</span>
                  <input
                    type="tel"
                    required
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                  />
                </label>
                <label className="block text-xs">
                  <span className="mb-1 flex items-center gap-1 font-semibold text-ink/70">
                    <Clock className="size-3 text-emerald" /> Slot
                  </span>
                  <select
                    value={deliverySlot}
                    onChange={(e) => setDeliverySlot(e.target.value)}
                    className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                  >
                    {DELIVERY_SLOTS.map((sl) => (
                      <option key={sl} value={sl}>
                        {sl}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {deliveryType === "Local Delivery" && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="block text-xs sm:col-span-2">
                    <span className="mb-1 block font-semibold text-ink/70">
                      Delivery Address *
                    </span>
                    <input
                      type="text"
                      required
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Village / street, house no., city"
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Pincode</span>
                    <input
                      type="text"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>
                  <label className="block text-xs sm:col-span-2">
                    <span className="mb-1 block font-semibold text-ink/70">Landmark</span>
                    <input
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Alt Phone</span>
                    <input
                      type="tel"
                      value={buyerAltPhone}
                      onChange={(e) => setBuyerAltPhone(e.target.value)}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>
                </div>
              )}

              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-ink/70">Note for Farmer</span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional cutting/packing/timing instructions..."
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                />
              </label>

              <button
                type="submit"
                disabled={submitting || isOwner}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink text-sm font-extrabold text-mint transition-colors hover:bg-emerald hover:text-cream disabled:opacity-50"
              >
                <CheckCircle2 className="size-4" aria-hidden="true" />
                {submitting
                  ? "Placing Order..."
                  : `Confirm Order · ${formatINR(totalAmount)}`}
              </button>
            </form>
          )}
        </section>
      )}

      {/* Related / Similar Products */}
      {relatedProducts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold tracking-tight text-ink">
            Similar Products You May Like
          </h2>
          <div className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {relatedProducts.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectProduct?.(item)}
                className="group w-44 shrink-0 overflow-hidden rounded-2xl border border-ink/10 bg-paper text-left transition-all hover:border-emerald/50 sm:w-48"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-ink-2">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.fish_name}
                      loading="lazy"
                      className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="grid size-full place-items-center text-mint/70">
                      <Fish className="size-8" />
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <p className="text-[10px] font-bold text-emerald uppercase">
                    {item.category}
                  </p>
                  <p className="truncate text-xs font-bold text-ink">{item.fish_name}</p>
                  <p className="mt-1 text-sm font-extrabold text-ink">
                    {formatINR(item.price)}
                    <span className="text-[10px] font-normal text-ink/55"> / {item.unit}</span>
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
