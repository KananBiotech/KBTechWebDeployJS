import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Eye,
  HandCoins,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  Store,
  Truck,
} from "lucide-react";
import { Link } from "react-router-dom";
import FishCard from "../community/FishCard.jsx";
import ListingDetailModal from "../community/ListingDetailModal.jsx";
import OrdersPanel from "../community/OrdersPanel.jsx";
import SellFishForm from "../community/SellFishForm.jsx";
import {
  deleteCommunityListing,
  fetchCommunityListings,
  fetchCommunityOrders,
  fetchSellerSummary,
  formatINR,
  updateCommunityListingWithMeta,
  updateCommunityOrderStatus,
} from "../../services/community.js";
import { useUI } from "../../context/UIContext.jsx";

export default function SellerDashboardView({ user, onUnauthorized }) {
  const { showToast } = useUI();
  const [subTab, setSubTab] = useState("orders"); // orders | listings | sell
  const [summary, setSummary] = useState(null);
  const [listings, setListings] = useState([]);
  const [buyerOrders, setBuyerOrders] = useState([]);
  const [sellerOrders, setSellerOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [selectedListing, setSelectedListing] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [sumData, listData, orderData] = await Promise.all([
        fetchSellerSummary(),
        fetchCommunityListings({ mine: "true", include_sold: "true" }),
        fetchCommunityOrders("all"),
      ]);
      setSummary(sumData);
      setListings(listData.listings || []);
      setBuyerOrders(orderData.buyer_orders || []);
      setSellerOrders(orderData.seller_orders || []);
    } catch (err) {
      if (onUnauthorized?.(err)) return;
      setError(err.message || "Could not load your sales & tracking data.");
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const flashNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 3200);
  };

  const handleUpdateOrder = async (orderId, payload) => {
    setUpdatingOrderId(orderId);
    setError("");
    try {
      await updateCommunityOrderStatus(orderId, payload);
      flashNotice("Order tracking updated and shared with the buyer.");
      showToast("Order tracking updated and sent to the buyer.", {
        title: "Order updated",
        notify: true,
        url: "/dashboard",
        notifType: "order-update",
      });
      await loadAll();
    } catch (err) {
      if (onUnauthorized?.(err)) return;
      setError(err.message || "Could not update order tracking.");
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleListingStatus = async (listing, status) => {
    try {
      const payload = { status };
      const isRestocking =
        (listing.status === "sold" || Number(listing.quantity || 0) <= 0) &&
        (status === "available" || status === "limited");

      if (isRestocking && Number(listing.quantity || 0) <= 0) {
        const input = window.prompt(
          `"${listing.fish_name}" has 0 ${listing.unit || "kg"} left.\nEnter the new available stock (${listing.unit || "kg"}):`,
          String(listing.min_order || 10),
        );
        if (input === null) return;
        const parsedQty = Number.parseFloat(input);
        if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
          setError(`Please enter a valid stock quantity greater than 0 ${listing.unit || "kg"}.`);
          return;
        }
        payload.quantity = parsedQty;
      }

      const res = await updateCommunityListingWithMeta(listing.id, payload);
      if (res?.was_restocked) {
        const sent = Number(res?.push_notification?.sent || 0);
        const msg =
          sent > 0
            ? `"${listing.fish_name}" is back in stock! Sent notification to ${sent} Android/iOS device${sent === 1 ? "" : "s"}.`
            : `"${listing.fish_name}" is back in stock and published for buyers!`;
        flashNotice(msg);
        showToast(msg, { title: "Back in Stock Published" });
      } else {
        flashNotice(`Updated "${listing.fish_name}" status to ${status}.`);
      }
      await loadAll();
    } catch (err) {
      if (onUnauthorized?.(err)) return;
      setError(err.message || "Could not update listing status.");
    }
  };

  const handleDeleteListing = async (listing) => {
    if (!window.confirm(`Delete "${listing.fish_name}" listing permanently?`)) return;
    try {
      await deleteCommunityListing(listing.id);
      flashNotice(`Deleted "${listing.fish_name}".`);
      await loadAll();
    } catch (err) {
      if (onUnauthorized?.(err)) return;
      setError(err.message || "Could not delete listing.");
    }
  };

  const filteredSellerOrders =
    statusFilter === "all"
      ? sellerOrders
      : sellerOrders.filter((o) => o.status === statusFilter);

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-emerald uppercase">
            <Truck className="size-3.5" aria-hidden="true" />
            Seller Console & Live Tracking
          </p>
          <h1 className="mt-1 flex items-center gap-3 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            <img
              src="/fish-market-logo.png"
              alt="Fish Market logo"
              className="size-11 shrink-0 rounded-xl border border-ink/10 bg-white object-contain p-1 shadow-xs"
            />
            <span>My Fish Sales & Tracking</span>
          </h1>
          <p className="mt-1 text-sm text-ink/60">
            Control stock, confirm buyer orders, add delivery/driver details, and update live tracking stages.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-ink/15 bg-paper px-4 text-xs font-semibold text-ink hover:border-emerald hover:text-emerald"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          <Link
            to="/community"
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-ink/15 bg-paper px-4 text-xs font-semibold text-ink hover:border-emerald hover:text-emerald"
          >
            Community Market
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => setSubTab("sell")}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-5 text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Sell Fish
          </button>
        </div>
      </div>

      {/* Notifications */}
      {notice && (
        <p role="status" className="flex items-center gap-2 rounded-2xl border border-emerald/25 bg-sage px-4 py-3 text-xs font-semibold text-emerald">
          <CheckCircle2 className="size-4" aria-hidden="true" />
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </p>
      )}

      {/* Seller KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {[
          {
            label: "Active Listings",
            value: summary?.active_listings ?? "0",
            sub: `${summary?.total_listings ?? 0} total`,
            icon: Store,
            accent: "bg-sage text-emerald",
          },
          {
            label: "Pending Approval",
            value: summary?.pending_orders ?? "0",
            sub: "Needs confirmation",
            icon: Clock,
            accent: "bg-amber/20 text-amber-900",
          },
          {
            label: "In Progress",
            value: summary?.in_transit_orders ?? "0",
            sub: "Confirmed / Packed / Out",
            icon: Truck,
            accent: "bg-ink text-mint",
          },
          {
            label: "Revenue Earned",
            value: formatINR(summary?.total_revenue ?? 0),
            sub: `${summary?.delivered_orders ?? 0} delivered`,
            icon: HandCoins,
            accent: "bg-emerald text-cream",
          },
          {
            label: "Listing Views",
            value: summary?.total_views ?? "0",
            sub: `${summary?.total_orders ?? 0} total orders`,
            icon: Eye,
            accent: "bg-paper text-ink border border-ink/10",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-[22px] border border-ink/10 bg-paper p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-ink/55">{card.label}</p>
                <span className={`grid size-8 place-items-center rounded-xl ${card.accent}`}>
                  <Icon className="size-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tracking-tight text-ink">{card.value}</p>
              <p className="mt-0.5 text-[11px] text-ink/45">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 pb-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "orders", label: `Order Tracking (${sellerOrders.length})`, icon: ShoppingBag },
            { id: "listings", label: `My Listings (${listings.length})`, icon: Package },
            { id: "sell", label: "Sell New Fish", icon: Plus },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                  active
                    ? "bg-ink text-mint"
                    : "border border-ink/12 bg-paper text-ink/70 hover:border-emerald"
                }`}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {subTab === "orders" && (
          <select
            aria-label="Filter orders by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-full border border-ink/15 bg-paper px-3.5 text-xs font-semibold text-ink outline-none focus:border-emerald"
          >
            <option value="all">All Order Stages</option>
            <option value="pending">Pending Confirmation</option>
            <option value="confirmed">Confirmed</option>
            <option value="packed">Harvested & Packed</option>
            <option value="out_for_delivery">Out for Delivery / Ready</option>
            <option value="delivered">Delivered / Picked Up</option>
            <option value="cancelled">Cancelled</option>
          </select>
        )}
      </div>

      {/* Sub-tab: Order Tracking */}
      {subTab === "orders" && (
        <OrdersPanel
          buyerOrders={buyerOrders}
          sellerOrders={filteredSellerOrders}
          loading={loading}
          onUpdateStatus={handleUpdateOrder}
          updatingId={updatingOrderId}
          defaultView="seller"
          sellerMode
        />
      )}

      {/* Sub-tab: Manage Listings */}
      {subTab === "listings" && (
        <div>
          {loading ? (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-96 animate-pulse rounded-[26px] border border-ink/10 bg-paper" />
              ))}
            </div>
          ) : listings.length === 0 ? (
            <div className="rounded-[26px] border border-dashed border-ink/20 bg-paper px-6 py-16 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage text-emerald">
                <Store className="size-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-ink">No fish listings published yet</h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-ink/55">
                List your fish with photo, price, and farm GPS details to start receiving nearby buyer orders.
              </p>
              <button
                type="button"
                onClick={() => setSubTab("sell")}
                className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-sm font-bold text-mint hover:bg-emerald hover:text-cream"
              >
                <Plus className="size-4" aria-hidden="true" />
                Create First Listing
              </button>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {listings.map((item) => (
                <FishCard
                  key={item.id}
                  listing={item}
                  isOwnerView
                  onSelect={setSelectedListing}
                  onStatusChange={handleListingStatus}
                  onDelete={handleDeleteListing}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab: Sell New Fish */}
      {subTab === "sell" && (
        <SellFishForm
          user={user}
          onCreated={() => {
            flashNotice("Fish listing published! You can track orders right here.");
            setSubTab("listings");
            loadAll();
          }}
        />
      )}

      {selectedListing && (
        <ListingDetailModal
          listing={selectedListing}
          onClose={() => setSelectedListing(null)}
        />
      )}
    </div>
  );
}
