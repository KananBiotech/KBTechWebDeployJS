import { useCallback, useEffect, useState } from "react";
import {
  Award,
  CheckCircle2,
  Fish,
  HandCoins,
  Loader2,
  LocateFixed,
  MapPin,
  Package,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  TrendingDown,
  X,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import FishCard from "../components/community/FishCard.jsx";
import ListingDetailModal from "../components/community/ListingDetailModal.jsx";
import OrdersPanel from "../components/community/OrdersPanel.jsx";
import SellFishForm from "../components/community/SellFishForm.jsx";
import Reveal from "../components/Reveal.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useUI } from "../context/UIContext.jsx";
import {
  deleteCommunityListing,
  DISTANCE_FILTERS,
  FARMING_TYPES,
  fetchCommunityListings,
  fetchCommunityOrders,
  formatINR,
  geocodeLocation,
  POPULAR_FISH,
  SORT_OPTIONS,
  updateCommunityListingWithMeta,
  updateCommunityOrderStatus,
} from "../services/community.js";
import { reverseGeocode } from "../services/dashboard.js";

function initBuyerLocation(user) {
  const loc = user?.location;
  if (!loc) return null;
  if (loc.lat != null || loc.city || loc.district || loc.state) {
    return {
      lat: loc.lat ?? null,
      lon: loc.lon ?? null,
      area: loc.area || "",
      city: loc.city || "",
      district: loc.district || "",
      state: loc.state || "",
      label:
        loc.display_name ||
        [loc.area || loc.city, loc.district, loc.state].filter(Boolean).join(", ") ||
        "Saved location",
    };
  }
  return null;
}

export default function Community() {
  const { user } = useAuth();
  const { showToast } = useUI();
  const navigate = useNavigate();
  const routeLoc = useLocation();

  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window === "undefined") return "market";
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    if (tabParam === "orders" || tabParam === "sell" || tabParam === "my-listings") return tabParam;
    return "market";
  }); // market | sell | my-listings | orders

  // Smart buyer search & location
  const [searchInput, setSearchInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [buyerLoc, setBuyerLoc] = useState(() => initBuyerLocation(user));
  const [locQuery, setLocQuery] = useState("");
  const [locResults, setLocResults] = useState([]);
  const [locSearching, setLocSearching] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [showSearchPanel, setShowSearchPanel] = useState(false);
  const [searchOverflowVisible, setSearchOverflowVisible] = useState(false);

  // Filters & sorting
  const [category, setCategory] = useState("All");
  const [farmingType, setFarmingType] = useState("All");
  const [maxKm, setMaxKm] = useState("");
  const [sort, setSort] = useState("recommended");
  const [showFilters, setShowFilters] = useState(false);

  // Data
  const [listings, setListings] = useState([]);
  const [recommended, setRecommended] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Owner listings & orders
  const [myListings, setMyListings] = useState([]);
  const [myListingsLoading, setMyListingsLoading] = useState(false);
  const [buyerOrders, setBuyerOrders] = useState([]);
  const [sellerOrders, setSellerOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);

  // Detail modal
  const [selectedListing, setSelectedListing] = useState(null);

  // Hydrate saved user location if user logs in after page load
  useEffect(() => {
    if (!buyerLoc && user?.location) {
      setBuyerLoc(initBuyerLocation(user));
    }
  }, [user, buyerLoc]);

  useEffect(() => {
    if (!showSearchPanel) {
      setSearchOverflowVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setSearchOverflowVisible(true), 320);
    return () => window.clearTimeout(timer);
  }, [showSearchPanel]);

  const loadMarket = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {
        sort,
        ...(appliedQuery ? { q: appliedQuery } : {}),
        ...(category !== "All" ? { category } : {}),
        ...(farmingType !== "All" ? { farming_type: farmingType } : {}),
        ...(maxKm && buyerLoc?.lat != null ? { max_km: maxKm } : {}),
        ...(buyerLoc?.lat != null ? { lat: buyerLoc.lat, lon: buyerLoc.lon } : {}),
        ...(buyerLoc?.area ? { area: buyerLoc.area } : {}),
        ...(buyerLoc?.city ? { city: buyerLoc.city } : {}),
        ...(buyerLoc?.district ? { district: buyerLoc.district } : {}),
        ...(buyerLoc?.state ? { state: buyerLoc.state } : {}),
      };
      const data = await fetchCommunityListings(params);
      setListings(data.listings || []);
      setRecommended(data.recommended || []);
      setMeta(data.meta || null);
    } catch (err) {
      setError(err.message || "Unable to load community listings right now.");
    } finally {
      setLoading(false);
    }
  }, [appliedQuery, buyerLoc, category, farmingType, maxKm, sort, user?.id]);

  const loadMyListings = useCallback(async () => {
    if (!user) return;
    setMyListingsLoading(true);
    try {
      const data = await fetchCommunityListings({ mine: "true", include_sold: "true" });
      setMyListings(data.listings || []);
    } catch (err) {
      showToast(err.message || "Could not load your listings.", { title: "Error" });
    } finally {
      setMyListingsLoading(false);
    }
  }, [showToast, user]);

  const loadOrders = useCallback(async () => {
    if (!user) return;
    setOrdersLoading(true);
    try {
      const data = await fetchCommunityOrders("all");
      setBuyerOrders(data.buyer_orders || []);
      setSellerOrders(data.seller_orders || []);
    } catch (err) {
      showToast(err.message || "Could not load orders.", { title: "Error" });
    } finally {
      setOrdersLoading(false);
    }
  }, [showToast, user]);

  useEffect(() => {
    loadMarket();
  }, [loadMarket]);

  useEffect(() => {
    if (activeTab === "my-listings") loadMyListings();
    if (activeTab === "orders") loadOrders();
  }, [activeTab, loadMyListings, loadOrders]);

  const redirectToSignIn = useCallback(() => {
    navigate("/login", { state: { from: routeLoc.pathname } });
  }, [navigate, routeLoc.pathname]);

  const requireAuthTab = (tab) => {
    if (!user && tab !== "market") {
      redirectToSignIn();
      return;
    }
    setActiveTab(tab);
  };

  const handleUseBuyerGps = () => {
    if (!navigator.geolocation) {
      showToast("GPS is not supported by your browser.", { title: "Location" });
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const addr = await reverseGeocode(lat, lon);
          const next = {
            lat: addr.lat ?? lat,
            lon: addr.lon ?? lon,
            area: addr.area || "",
            city: addr.city || "",
            district: addr.district || "",
            state: addr.state || "",
            label:
              addr.display_name ||
              [addr.area || addr.city, addr.district, addr.state].filter(Boolean).join(", ") ||
              "Live GPS",
          };
          setBuyerLoc(next);
          setLocQuery("");
          setLocResults([]);
          setSort("recommended");
          showToast(`Showing nearby fish near ${next.label} (low to high price).`, {
            title: "GPS location set",
          });
        } catch (err) {
          showToast(err.message || "Could not resolve GPS address.", { title: "Location" });
        } finally {
          setGpsLoading(false);
        }
      },
      () => {
        setGpsLoading(false);
        showToast("Please allow location access or search your city/district.", {
          title: "Location denied",
        });
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleLocSearch = async (e) => {
    e?.preventDefault();
    if (locQuery.trim().length < 2) return;
    setLocSearching(true);
    try {
      const results = await geocodeLocation(locQuery.trim());
      setLocResults(results);
      if (results.length === 0) {
        showToast("No matching place found. Try a nearby district or city.", {
          title: "Location search",
        });
      }
    } catch (err) {
      showToast(err.message || "Could not search location.", { title: "Location search" });
    } finally {
      setLocSearching(false);
    }
  };

  const handleSelectLocResult = (item) => {
    setBuyerLoc({
      lat: item.lat,
      lon: item.lon,
      area: "",
      city: item.city || "",
      district: item.district || "",
      state: item.state || "",
      label: item.display_name,
    });
    setLocQuery("");
    setLocResults([]);
    setSort("recommended");
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setAppliedQuery(searchInput.trim());
    setActiveTab("market");
  };

  const handleStatusChange = async (listing, status) => {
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
          showToast(`Enter a valid quantity greater than 0 ${listing.unit || "kg"}.`, {
            title: "Stock required",
            type: "info",
          });
          return;
        }
        payload.quantity = parsedQty;
      }

      const res = await updateCommunityListingWithMeta(listing.id, payload);
      if (res?.was_restocked) {
        const sent = Number(res?.push_notification?.sent || 0);
        showToast(
          sent > 0
            ? `"${listing.fish_name}" is back in stock! Notified ${sent} Android/iOS device${sent === 1 ? "" : "s"}.`
            : `"${listing.fish_name}" is back in stock and published for buyers!`,
          { title: "Back in Stock Published" },
        );
      } else {
        showToast(`Updated "${listing.fish_name}" to ${status}.`, { title: "Listing updated" });
      }
      loadMyListings();
      loadMarket();
    } catch (err) {
      showToast(err.message || "Could not update status.", { title: "Error" });
    }
  };

  const handleDeleteListing = async (listing) => {
    if (!window.confirm(`Delete listing "${listing.fish_name}"?`)) return;
    try {
      await deleteCommunityListing(listing.id);
      showToast(`Deleted "${listing.fish_name}".`, { title: "Listing removed" });
      loadMyListings();
      loadMarket();
    } catch (err) {
      showToast(err.message || "Could not delete listing.", { title: "Error" });
    }
  };

  const handleOrderStatus = async (orderId, statusOrPayload) => {
    setUpdatingOrderId(orderId);
    try {
      await updateCommunityOrderStatus(orderId, statusOrPayload);
      const label = typeof statusOrPayload === "string" ? statusOrPayload : statusOrPayload?.status;
      showToast(`Order tracking updated${label ? ` (${label})` : ""}.`, {
        title: "Order updated",
        notify: true,
        url: "/community",
        notifType: "order-update",
      });
      loadOrders();
    } catch (err) {
      showToast(err.message || "Could not update order.", { title: "Error" });
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const clearAllFilters = () => {
    setSearchInput("");
    setAppliedQuery("");
    setCategory("All");
    setFarmingType("All");
    setMaxKm("");
    setSort("recommended");
  };

  const hasActiveFilters = Boolean(
    appliedQuery || category !== "All" || farmingType !== "All" || maxKm,
  );

  return (
    <div className="min-w-0 overflow-x-clip">
      {/* ── Atmospheric Dark Hero + Smart Buyer Finder ─────────── */}
      <section className="relative overflow-hidden bg-ink pt-28 pb-16 text-cream md:pt-36 md:pb-24">
        <div className="grid-lines absolute inset-0 opacity-45" aria-hidden="true" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[-140px] left-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full bg-mint/14 blur-[120px]"
        />

        <div className="relative mx-auto max-w-7xl px-5 md:px-8">
          <div className="flex flex-wrap items-end justify-between gap-8">
            <div className="max-w-3xl">
              <h1 className="text-[clamp(2.5rem,6vw,4.75rem)] leading-[0.94] font-bold tracking-[-0.04em] text-balance">
                Direct from nearby farms.{" "}
                <span className="text-mint">Fair farm-gate prices.</span>
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-cream/65 sm:text-lg">
                Farmers upload fresh fish, fingerlings, feed, and aquaculture supplies with full farm
                details. Buyers instantly get the best nearby matches ranked{" "}
                <strong className="text-cream">closest first, low to high price</strong>.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => requireAuthTab("sell")}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-mint px-6 text-sm font-bold text-ink transition-colors hover:bg-cream"
              >
                <Plus className="size-4" aria-hidden="true" />
                Sell Your Fish
              </button>
              <button
                type="button"
                onClick={() => setShowSearchPanel((prev) => !prev)}
                aria-expanded={showSearchPanel}
                aria-controls="community-search-panel"
                className={`inline-flex h-12 items-center gap-2 rounded-full border px-5 text-sm font-semibold backdrop-blur-md transition-all duration-200 ${
                  showSearchPanel
                    ? "border-mint bg-mint/15 text-mint"
                    : "border-cream/20 bg-cream/5 text-cream hover:border-mint hover:text-mint"
                }`}
              >
                <span
                  className={`grid place-items-center transition-transform duration-300 ${
                    showSearchPanel ? "rotate-90" : "rotate-0"
                  }`}
                >
                  {showSearchPanel ? (
                    <X className="size-4 text-mint" aria-hidden="true" />
                  ) : (
                    <Search className="size-4 text-mint" aria-hidden="true" />
                  )}
                </span>
                Search
              </button>
            </div>
          </div>

          {/* Smart Buyer Recommendation Bar (smooth open/close toggled by hero Search button) */}
          <div
            id="community-search-panel"
            aria-hidden={!showSearchPanel}
            inert={!showSearchPanel}
            className={`grid transition-[grid-template-rows,opacity,margin-top] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              showSearchPanel
                ? "relative z-20 mt-10 grid-rows-[1fr] opacity-100"
                : "pointer-events-none mt-0 grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className={`min-h-0 ${searchOverflowVisible ? "overflow-visible" : "overflow-hidden"}`}>
              <div
                className={`rounded-[28px] border border-cream/12 bg-ink-2/90 p-4 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.85)] backdrop-blur-xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:p-5 ${
                  showSearchPanel ? "translate-y-0 scale-100" : "-translate-y-3 scale-[0.98]"
                }`}
              >
            <div className="grid gap-3 lg:grid-cols-12">
              <form onSubmit={handleSearchSubmit} className="relative lg:col-span-6">
                <Search
                  className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-mint"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Which fish do you need? (e.g. Rohu, Catla, Tilapia, Prawn, Fingerlings...)"
                  className="h-12 w-full rounded-2xl border border-cream/12 bg-ink px-11 pr-24 text-sm text-cream placeholder:text-cream/40 outline-none focus:border-mint"
                />
                <button
                  type="submit"
                  className="absolute top-1/2 right-1.5 h-9 -translate-y-1/2 rounded-xl bg-mint px-4 text-xs font-bold text-ink transition-colors hover:bg-cream"
                >
                  Suggest
                </button>
              </form>

              <form onSubmit={handleLocSearch} className="relative lg:col-span-6">
                <MapPin
                  className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-mint"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={locQuery}
                  onChange={(e) => setLocQuery(e.target.value)}
                  placeholder={
                    buyerLoc?.label
                      ? `Near: ${buyerLoc.label} (type to change)`
                      : "Enter your city, district, or area..."
                  }
                  className="h-12 w-full rounded-2xl border border-cream/12 bg-ink px-11 pr-36 text-sm text-cream placeholder:text-cream/55 outline-none focus:border-mint"
                />
                <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleUseBuyerGps}
                    disabled={gpsLoading}
                    title={buyerLoc ? "Update location using GPS" : "Use my current GPS location"}
                    aria-label={buyerLoc ? "Update location using GPS" : "Use my current GPS location"}
                    className="grid h-9 w-9 place-items-center rounded-xl border border-cream/15 bg-ink-3 text-mint transition-colors hover:border-mint hover:bg-mint/15 disabled:opacity-60"
                  >
                    {gpsLoading ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <LocateFixed className="size-4" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="submit"
                    disabled={locSearching}
                    className="h-9 rounded-xl border border-cream/15 bg-ink-3 px-3.5 text-xs font-semibold text-cream transition-colors hover:border-mint hover:text-mint disabled:opacity-60"
                  >
                    {locSearching ? "..." : "Set Area"}
                  </button>
                </div>

                {locResults.length > 0 && (
                  <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-cream/15 bg-ink-2 shadow-2xl">
                    {locResults.map((item, idx) => (
                      <button
                        key={`${item.display_name}-${idx}`}
                        type="button"
                        onClick={() => handleSelectLocResult(item)}
                        className="flex w-full items-center gap-2 border-b border-cream/8 px-4 py-3 text-left text-xs text-cream/85 last:border-none hover:bg-ink-3 hover:text-mint"
                      >
                        <MapPin className="size-3.5 shrink-0 text-mint" aria-hidden="true" />
                        <span className="truncate">{item.display_name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </form>
            </div>

            {/* Quick species suggestion chips + active buyer location pill */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-semibold tracking-wider text-cream/40 uppercase">
                  Popular:
                </span>
                {POPULAR_FISH.slice(0, 7).map((fish) => {
                  const active = appliedQuery.toLowerCase() === fish.toLowerCase();
                  return (
                    <button
                      key={fish}
                      type="button"
                      onClick={() => {
                        const next = active ? "" : fish;
                        setSearchInput(next);
                        setAppliedQuery(next);
                        setActiveTab("market");
                      }}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-mint text-ink font-bold"
                          : "border border-cream/12 bg-ink/70 text-cream/75 hover:border-mint/60 hover:text-mint"
                      }`}
                    >
                      {fish}
                    </button>
                  );
                })}
              </div>

              {buyerLoc && (
                <button
                  type="button"
                  onClick={() => setBuyerLoc(null)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-mint/30 bg-mint/10 px-3 py-1 text-xs font-semibold text-mint hover:bg-mint/20"
                >
                  <MapPin className="size-3" aria-hidden="true" />
                  <span className="max-w-[200px] truncate">{buyerLoc.label}</span>
                  <X className="size-3" aria-hidden="true" />
                </button>
              )}
              </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Main Marketplace Canvas ────────────────────────────── */}
      <section className="bg-cream py-12 text-ink md:py-16">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          {/* Toolbar: Sort, Filters & Orders */}
          <div className="flex flex-wrap items-center justify-end gap-2 border-b border-ink/10 pb-5">
            {activeTab === "market" && (
              <>
                <select
                  aria-label="Sort listings"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="h-10 rounded-full border border-ink/15 bg-paper px-4 text-xs font-semibold text-ink outline-none focus:border-emerald"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors ${
                    showFilters
                      ? "border-ink bg-ink text-cream"
                      : "border-ink/15 bg-paper text-ink/75 hover:border-emerald"
                  }`}
                >
                  <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                  Filters
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => requireAuthTab("orders")}
              className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-all ${
                activeTab === "orders"
                  ? "border-ink bg-ink text-mint shadow-md"
                  : "border-ink/15 bg-paper text-ink/75 hover:border-emerald hover:text-ink"
              }`}
            >
              <ShoppingBag className="size-3.5" aria-hidden="true" />
              Orders
            </button>
          </div>

          {/* ── TAB: EXPLORE MARKET ── */}
          {activeTab === "market" && (
            <div className="mt-8 space-y-10">
              {/* Optional Filter Drawer */}
              {showFilters && (
                <div className="grid gap-4 rounded-[24px] border border-ink/10 bg-paper p-5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-ink/70">
                      Max Distance (requires GPS/Area)
                    </label>
                    <select
                      value={maxKm}
                      onChange={(e) => setMaxKm(e.target.value)}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-white px-3 text-sm outline-none focus:border-emerald"
                    >
                      {DISTANCE_FILTERS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-ink/70">
                      Farming / Culture Type
                    </label>
                    <select
                      value={farmingType}
                      onChange={(e) => setFarmingType(e.target.value)}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-white px-3 text-sm outline-none focus:border-emerald"
                    >
                      <option value="All">All Farming Types</option>
                      {FARMING_TYPES.map((ft) => (
                        <option key={ft} value={ft}>
                          {ft}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream text-xs font-bold text-ink transition-colors hover:bg-ink hover:text-cream"
                    >
                      Reset All Filters
                    </button>
                  </div>
                </div>
              )}

              {/* Smart Recommendations Spotlight */}
              {recommended.length > 0 && !loading && (
                <div className="rounded-[28px] border border-emerald/25 bg-gradient-to-br from-sage/85 via-paper to-cream p-6 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-emerald uppercase">
                        <Award className="size-4" aria-hidden="true" />
                        Smart Suggestion Engine
                      </p>
                      <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                        Top Recommended {appliedQuery ? `for “${appliedQuery}”` : "Near You"}
                      </h2>
                      <p className="mt-1 text-sm text-ink/65">
                        {buyerLoc
                          ? `Prioritizing farms near ${buyerLoc.label} first, sorted from lowest to highest price.`
                          : "Sorted by best relevance and lowest price first. Set your GPS to prioritize nearby farms!"}
                      </p>
                    </div>
                    {meta?.lowest_price != null && (
                      <div className="rounded-2xl bg-ink px-4 py-2.5 text-right text-cream">
                        <p className="flex items-center gap-1 text-[11px] text-mint">
                          <TrendingDown className="size-3.5" aria-hidden="true" />
                          Best available rate
                        </p>
                        <p className="text-xl font-bold">{formatINR(meta.lowest_price)}</p>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {recommended.map((item) => (
                      <FishCard
                        key={`rec-${item.id}`}
                        listing={item}
                        highlight={item.is_best_match}
                        privacyLocked={!user || item.privacy_locked}
                        onRequireSignIn={redirectToSignIn}
                        onSelect={setSelectedListing}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* All Marketplace Listings */}
              <div>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight text-ink">
                      {appliedQuery
                        ? `Results for “${appliedQuery}”`
                        : category !== "All"
                          ? category
                          : "All Fresh Farm Listings"}
                    </h2>
                    <p className="text-xs text-ink/55">
                      {loading
                        ? "Finding the best nearby prices..."
                        : `${listings.length} listing${listings.length === 1 ? "" : "s"} found`}
                      {buyerLoc && !loading ? ` · Nearby preferred first (low → high)` : ""}
                    </p>
                  </div>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="inline-flex items-center gap-1 rounded-full border border-ink/15 bg-paper px-3.5 py-1.5 text-xs font-semibold text-ink/75 hover:border-emerald hover:text-emerald"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                      Clear filters
                    </button>
                  )}
                </div>

                {error ? (
                  <div className="rounded-[26px] border border-red-200 bg-red-50 p-8 text-center text-sm font-medium text-red-700">
                    {error}
                  </div>
                ) : loading ? (
                  <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <div
                        key={n}
                        className="h-[420px] animate-pulse rounded-[26px] border border-ink/10 bg-paper"
                      />
                    ))}
                  </div>
                ) : listings.length === 0 ? (
                  <div className="rounded-[28px] border border-dashed border-ink/20 bg-paper px-6 py-20 text-center">
                    <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-sage text-emerald">
                      <Fish className="size-8" aria-hidden="true" />
                    </span>
                    <h3 className="mt-5 text-2xl font-bold text-ink">
                      {hasActiveFilters
                        ? "No matching fish listings found"
                        : "Be the first farmer to list your harvest"}
                    </h3>
                    <p className="mx-auto mt-2 max-w-md text-sm text-ink/60">
                      {hasActiveFilters
                        ? "Try widening your distance radius, clearing your search term, or browsing all categories."
                        : "Upload a photo of your fish, set your price, and add your farm details so nearby buyers can buy directly from you."}
                    </p>
                    <div className="mt-6 flex flex-wrap justify-center gap-3">
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={clearAllFilters}
                          className="h-11 rounded-full border border-ink/15 bg-cream px-5 text-sm font-semibold text-ink hover:bg-ink hover:text-cream"
                        >
                          Clear Filters
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => requireAuthTab("sell")}
                        className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-mint hover:bg-emerald hover:text-cream"
                      >
                        <Plus className="size-4" aria-hidden="true" />
                        Sell Fish Now
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {listings.map((item) => (
                      <FishCard
                        key={item.id}
                        listing={item}
                        highlight={item.is_best_match}
                        privacyLocked={!user || item.privacy_locked}
                        onRequireSignIn={redirectToSignIn}
                        onSelect={setSelectedListing}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── TAB: SELL FISH ── */}
          {activeTab === "sell" && (
            <div className="mt-8">
              <SellFishForm
                user={user}
                onCreated={() => {
                  loadMarket();
                  loadMyListings();
                  setActiveTab("my-listings");
                }}
              />
            </div>
          )}

          {/* ── TAB: MY LISTINGS ── */}
          {activeTab === "my-listings" && (
            <div className="mt-8">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-bold text-ink">My Farm Listings</h2>
                  <p className="text-xs text-ink/55">
                    Update stock status or remove completed harvests anytime.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("sell")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-5 text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Add New Listing
                </button>
              </div>

              {myListingsLoading ? (
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-96 animate-pulse rounded-[26px] border border-ink/10 bg-paper" />
                  ))}
                </div>
              ) : myListings.length === 0 ? (
                <div className="rounded-[26px] border border-dashed border-ink/20 bg-paper px-6 py-16 text-center">
                  <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage text-emerald">
                    <Package className="size-6" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-lg font-bold text-ink">You have no listings yet</h3>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-ink/55">
                    Start selling fish, fingerlings, or aquaculture supplies to buyers near your farm.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("sell")}
                    className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-mint hover:bg-emerald hover:text-cream"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Post Your First Listing
                  </button>
                </div>
              ) : (
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {myListings.map((item) => (
                    <FishCard
                      key={item.id}
                      listing={item}
                      isOwnerView
                      onSelect={setSelectedListing}
                      onStatusChange={handleStatusChange}
                      onDelete={handleDeleteListing}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── TAB: ORDERS ── */}
          {activeTab === "orders" && (
            <div className="mt-8">
              <OrdersPanel
                buyerOrders={buyerOrders}
                sellerOrders={sellerOrders}
                loading={ordersLoading}
                onUpdateStatus={handleOrderStatus}
                updatingId={updatingOrderId}
              />
            </div>
          )}
        </div>
      </section>

      {/* ── Trust & Value Strip ────────────────────────────────── */}
      <section className="bg-sage py-20 text-ink">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <Reveal>
            <p className="text-xs font-bold tracking-wider text-emerald uppercase">
              Why KBTech Farmer Community
            </p>
            <h2 className="mt-3 max-w-2xl text-[clamp(1.9rem,4vw,3rem)] leading-[1.02] font-bold tracking-tight">
              Built to help farmers earn more and buyers get fresher fish.
            </h2>
          </Reveal>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              {
                icon: MapPin,
                title: "Nearby First, Low → High",
                body: "Our smart matcher puts the closest farms to your GPS location at the top, then sorts rates from lowest to highest for transparent buying.",
              },
              {
                icon: HandCoins,
                title: "Direct Farm-Gate Pricing",
                body: "Zero middleman commissions. Connect straight with pond owners by phone or WhatsApp and arrange farm pickup or local delivery.",
              },
              {
                icon: ShieldCheck,
                title: "Complete Farm Transparency",
                body: "Every listing shares species photos, farming type (Earthen Pond, Biofloc, RAS), harvest date, size grade, and farm location details.",
              },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <Reveal
                  key={item.title}
                  delay={i * 90}
                  className="rounded-[24px] border border-ink/10 bg-paper p-7"
                >
                  <span className="grid size-12 place-items-center rounded-2xl bg-ink text-mint">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 text-xl font-bold tracking-tight">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink/65">{item.body}</p>
                </Reveal>
              );
            })}
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-[24px] bg-ink px-6 py-5 text-cream">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="size-5 shrink-0 text-mint" aria-hidden="true" />
              <p className="text-sm font-medium">
                Ready to sell your pond harvest or stock supplies to nearby buyers?
              </p>
            </div>
            <button
              type="button"
              onClick={() => requireAuthTab("sell")}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-mint px-5 text-xs font-bold text-ink hover:bg-cream"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Start Selling Today
            </button>
          </div>
        </div>
      </section>

      {/* Detail & Buy Modal */}
      {selectedListing && user && !selectedListing.privacy_locked && (
        <ListingDetailModal
          listing={selectedListing}
          onClose={() => setSelectedListing(null)}
          onOrderSuccess={(order) => {
            const code = order?.order_code ? ` · ${order.order_code}` : "";
            showToast("Order confirmed! Track live updates in My Orders.", {
              title: `Order Placed${code}`,
              notify: true,
              url: "/app?mode=app&tab=orders",
              tag: `kbtech-order-placed-${order?.id || Date.now()}`,
              notifType: "order-placed",
              requireInteraction: true,
            });
            loadOrders();
            loadMarket();
          }}
        />
      )}
    </div>
  );
}
