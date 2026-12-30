import { useState } from "react";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  MessageCircle,
  MessageSquare,
  Package,
  Phone,
  ShoppingBag,
  Store,
  Truck,
  XCircle,
} from "lucide-react";
import {
  buildBuyerOrderMessage,
  buildSellerOrderMessage,
  buildSmsHref,
  buildTelHref,
  buildWhatsAppHref,
  formatINR,
} from "../../services/community.js";
import OrderTracker from "./OrderTracker.jsx";

const ORDER_BADGE = {
  pending: "bg-amber/20 text-amber-900 border-amber/40",
  confirmed: "bg-sage text-emerald border-emerald/25",
  packed: "bg-emerald/15 text-emerald border-emerald/30",
  out_for_delivery: "bg-ink text-mint border-ink",
  delivered: "bg-emerald text-cream border-emerald",
  cancelled: "bg-red-50 text-red-600 border-red-200",
};

const NEXT_STAGE = {
  pending: { status: "confirmed", label: "Confirm Order" },
  confirmed: { status: "packed", label: "Mark Harvested & Packed" },
  packed: { status: "out_for_delivery", label: "Dispatch / Mark Ready" },
  out_for_delivery: { status: "delivered", label: "Mark Delivered" },
};

function SellerTrackingEditor({ order, onSave, saving }) {
  const [status, setStatus] = useState(order.status || "pending");
  const [courierName, setCourierName] = useState(order.courier_name || "");
  const [courierPhone, setCourierPhone] = useState(order.courier_phone || "");
  const [vehicleNumber, setVehicleNumber] = useState(order.vehicle_number || "");
  const [eta, setEta] = useState(order.estimated_delivery || "");
  const [note, setNote] = useState("");

  const isPickup = order.delivery_type === "Farm Pickup";

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      status,
      courier_name: courierName,
      courier_phone: courierPhone,
      vehicle_number: vehicleNumber,
      estimated_delivery: eta,
      tracking_note: note,
    });
    setNote("");
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-3 space-y-3 rounded-2xl border border-emerald/25 bg-sage/45 p-4"
    >
      <p className="text-[11px] font-bold tracking-wider text-emerald uppercase">
        Update Live Order Tracking
      </p>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-ink/70">Order Stage</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-9 w-full rounded-xl border border-ink/15 bg-white px-2.5 text-xs font-semibold outline-none focus:border-emerald"
          >
            <option value="pending">Order Placed (Pending)</option>
            <option value="confirmed">Confirmed by Farm</option>
            <option value="packed">Harvested & Packed</option>
            <option value="out_for_delivery">
              {isPickup ? "Ready for Pickup" : "Out for Delivery"}
            </option>
            <option value="delivered">{isPickup ? "Picked Up" : "Delivered"}</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-ink/70">
            Estimated {isPickup ? "Pickup" : "Delivery"} Time
          </label>
          <input
            type="text"
            placeholder="e.g. Tomorrow, 8:00 AM"
            value={eta}
            onChange={(e) => setEta(e.target.value)}
            className="h-9 w-full rounded-xl border border-ink/15 bg-white px-3 text-xs outline-none focus:border-emerald"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-ink/70">
            Driver / Courier Name
          </label>
          <input
            type="text"
            placeholder="Optional driver name"
            value={courierName}
            onChange={(e) => setCourierName(e.target.value)}
            className="h-9 w-full rounded-xl border border-ink/15 bg-white px-3 text-xs outline-none focus:border-emerald"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-ink/70">Driver Phone</label>
            <input
              type="tel"
              placeholder="Phone"
              value={courierPhone}
              onChange={(e) => setCourierPhone(e.target.value)}
              className="h-9 w-full rounded-xl border border-ink/15 bg-white px-2.5 text-xs outline-none focus:border-emerald"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-ink/70">Vehicle No.</label>
            <input
              type="text"
              placeholder="WB-01-..."
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value)}
              className="h-9 w-full rounded-xl border border-ink/15 bg-white px-2.5 text-xs outline-none focus:border-emerald"
            />
          </div>
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-[11px] font-semibold text-ink/70">
            Tracking Note (visible to buyer)
          </label>
          <input
            type="text"
            placeholder="e.g. Harvested fresh at 5:30 AM, packed in insulated ice box."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-9 w-full rounded-xl border border-ink/15 bg-white px-3 text-xs outline-none focus:border-emerald"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-bold text-mint transition-colors hover:bg-emerald hover:text-cream disabled:opacity-60"
        >
          <Truck className="size-3.5" aria-hidden="true" />
          {saving ? "Saving..." : "Save Tracking Update"}
        </button>
      </div>
    </form>
  );
}

export default function OrdersPanel({
  buyerOrders = [],
  sellerOrders = [],
  loading = false,
  onUpdateStatus,
  updatingId = null,
  defaultView = null,
  sellerMode = false,
  buyerOnly = false,
}) {
  const initialView = buyerOnly
    ? "buyer"
    : defaultView || (sellerOrders.length > 0 && buyerOrders.length === 0 ? "seller" : "buyer");
  const [view, setView] = useState(initialView);
  const [openEditorId, setOpenEditorId] = useState(null);

  const effectiveView = buyerOnly ? "buyer" : sellerMode ? "seller" : view;
  const list = effectiveView === "seller" ? sellerOrders : buyerOrders;

  return (
    <div className="space-y-6">
      {!sellerMode && !buyerOnly && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-full border border-ink/12 bg-paper p-1">
            <button
              type="button"
              onClick={() => setView("buyer")}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                view === "buyer" ? "bg-ink text-mint" : "text-ink/65 hover:text-ink"
              }`}
            >
              <ShoppingBag className="size-3.5" aria-hidden="true" />
              My Orders ({buyerOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setView("seller")}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                view === "seller" ? "bg-ink text-mint" : "text-ink/65 hover:text-ink"
              }`}
            >
              <Store className="size-3.5" aria-hidden="true" />
              Incoming Orders ({sellerOrders.length})
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-[26px] border border-ink/10 bg-paper" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-[26px] border border-dashed border-ink/20 bg-paper px-6 py-16 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage text-emerald">
            <Package className="size-6" aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-lg font-bold text-ink">
            {effectiveView === "seller" ? "No buyer orders to track yet" : "No orders placed yet"}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-ink/55">
            {effectiveView === "seller"
              ? "When nearby buyers place orders on your fish listings, live tracking and delivery controls appear here."
              : "Browse the Farmer Community marketplace to order fresh fish directly from nearby farms."}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {list.map((order) => {
            const isSellerView = effectiveView === "seller";
            const contactPhone = isSellerView ? order.buyer_phone : order.farm_phone;
            const waTarget = isSellerView
              ? order.buyer_phone
              : order.farm_whatsapp || order.farm_phone;
            const contactLabel = isSellerView
              ? `Buyer: ${order.buyer_name}`
              : `Farm: ${order.farm_name}`;
            const orderMessage = isSellerView
              ? buildSellerOrderMessage(order)
              : buildBuyerOrderMessage({ order });
            const callUrl = buildTelHref(contactPhone);
            const smsUrl = buildSmsHref(contactPhone || waTarget, orderMessage);
            const waUrl = buildWhatsAppHref(waTarget, orderMessage);
            const nextStage = NEXT_STAGE[order.status];
            const isOpen = openEditorId === order.id;

            const statusDisplay =
              order.status === "out_for_delivery"
                ? order.delivery_type === "Farm Pickup"
                  ? "Ready for Pickup"
                  : "Out for Delivery"
                : order.status === "delivered"
                  ? order.delivery_type === "Farm Pickup"
                    ? "Picked Up"
                    : "Delivered"
                  : order.status;

            return (
              <article
                key={order.id}
                className="overflow-hidden rounded-[26px] border border-ink/10 bg-paper shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)]"
              >
                {/* Flipkart / Amazon style top order header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/8 bg-cream/65 px-5 py-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <span className="rounded-lg bg-ink px-2.5 py-1 font-mono text-[11px] font-bold text-mint">
                      {order.order_code}
                    </span>
                    <span className="inline-flex items-center gap-1 text-ink/60">
                      <Clock className="size-3.5" aria-hidden="true" />
                      {order.created_at
                        ? new Date(order.created_at).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : "Just now"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-ink/65">
                      <CreditCard className="size-3.5 text-emerald" aria-hidden="true" />
                      {order.payment_method}
                    </span>
                  </div>
                  <span
                    className={`rounded-full border px-3 py-1 text-[11px] font-bold capitalize ${
                      ORDER_BADGE[order.status] || ORDER_BADGE.pending
                    }`}
                  >
                    {statusDisplay}
                  </span>
                </div>

                {/* Body */}
                <div className="space-y-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {order.image_url ? (
                        <img
                          src={order.image_url}
                          alt={order.fish_name}
                          className="size-16 shrink-0 rounded-2xl border border-ink/10 object-cover"
                        />
                      ) : (
                        <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-ink-2 text-mint">
                          <Package className="size-6" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <h4 className="truncate text-lg font-bold tracking-tight text-ink">
                          {order.fish_name}
                        </h4>
                        <p className="text-xs font-medium text-emerald">
                          {order.quantity} {order.unit} × {formatINR(order.unit_price)} ·{" "}
                          {order.delivery_type}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink/55">
                          Slot: {order.delivery_slot}
                        </p>
                      </div>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-[11px] font-medium text-ink/50">Total Payable</p>
                      <p className="text-2xl font-bold tracking-tight text-ink">
                        {formatINR(order.total_price)}
                      </p>
                    </div>
                  </div>

                  {/* Live 5-step Tracker */}
                  <OrderTracker order={order} />

                  {/* Contact & Delivery Details */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/8 bg-white p-3.5 text-xs">
                    <div className="space-y-1 text-ink/75 min-w-0">
                      <p className="font-bold text-ink">{contactLabel}</p>
                      <p className="flex items-start gap-1.5">
                        <MapPin className="mt-0.5 size-3.5 shrink-0 text-emerald" aria-hidden="true" />
                        <span>
                          {order.delivery_type === "Local Delivery" && order.delivery_address
                            ? `${order.delivery_address}${order.landmark ? `, Near ${order.landmark}` : ""}${order.pincode ? ` - ${order.pincode}` : ""}`
                            : order.farm_location || "Contact farmer for exact address"}
                        </span>
                      </p>
                      {order.buyer_alt_phone && isSellerView && (
                        <p className="text-[11px] text-ink/55">Alt phone: {order.buyer_alt_phone}</p>
                      )}
                      {order.note && <p className="italic text-ink/55">“{order.note}”</p>}
                    </div>

                    {(callUrl || waUrl || smsUrl) && (
                      <div className="flex flex-wrap gap-2">
                        {callUrl && (
                          <a
                            href={callUrl}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-ink px-3.5 text-xs font-semibold text-cream transition-colors hover:bg-emerald"
                          >
                            <Phone className="size-3.5" aria-hidden="true" />
                            Call
                          </a>
                        )}
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 text-xs font-bold text-ink transition-colors hover:bg-emerald hover:text-cream"
                          >
                            <MessageCircle className="size-3.5" aria-hidden="true" />
                            WhatsApp
                          </a>
                        )}
                        {smsUrl && (
                          <a
                            href={smsUrl}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald/30 bg-sage/60 px-3.5 text-xs font-semibold text-emerald transition-colors hover:bg-emerald hover:text-cream"
                          >
                            <MessageSquare className="size-3.5" aria-hidden="true" />
                            SMS
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {isSellerView ? (
                      <div className="flex flex-wrap gap-2">
                        {nextStage && order.status !== "cancelled" && (
                          <button
                            type="button"
                            disabled={updatingId === order.id}
                            onClick={() =>
                              onUpdateStatus?.(order.id, { status: nextStage.status })
                            }
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald px-4 text-xs font-bold text-cream transition-colors hover:bg-ink disabled:opacity-60"
                          >
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                            {nextStage.label}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setOpenEditorId(isOpen ? null : order.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink/15 bg-cream px-3.5 text-xs font-semibold text-ink transition-colors hover:border-emerald hover:text-emerald"
                        >
                          <Truck className="size-3.5" aria-hidden="true" />
                          {isOpen ? "Close Tracking Editor" : "Add Tracking / Driver Info"}
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] font-medium text-ink/45">
                        Live status updates automatically from the farm.
                      </span>
                    )}

                    {(order.status === "pending" ||
                      (isSellerView &&
                        (order.status === "confirmed" || order.status === "packed"))) && (
                      <button
                        type="button"
                        disabled={updatingId === order.id}
                        onClick={() =>
                          onUpdateStatus?.(order.id, { status: "cancelled" })
                        }
                        className="inline-flex h-9 items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-600 transition-colors hover:bg-red-600 hover:text-white disabled:opacity-60"
                      >
                        <XCircle className="size-3.5" aria-hidden="true" />
                        Cancel Order
                      </button>
                    )}
                  </div>

                  {isSellerView && isOpen && (
                    <SellerTrackingEditor
                      order={order}
                      saving={updatingId === order.id}
                      onSave={(payload) => {
                        onUpdateStatus?.(order.id, payload);
                        setOpenEditorId(null);
                      }}
                    />
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
