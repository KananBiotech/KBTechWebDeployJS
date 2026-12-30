import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Fish,
  Headphones,
  Heart,
  Home,
  LayoutGrid,
  Loader2,
  LocateFixed,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Trash2,
  Truck,
  User,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import ListingDetailModal from "../components/community/ListingDetailModal.jsx";
import OrdersPanel from "../components/community/OrdersPanel.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useUI } from "../context/UIContext.jsx";
import {
  fetchCommunityListings,
  fetchCommunityOrders,
  formatINR,
  geocodeLocation,
  SORT_OPTIONS,
} from "../services/community.js";
import { reverseGeocode } from "../services/dashboard.js";

const CART_KEY = "kbtech-app-cart";
const WISHLIST_KEY = "kbtech-app-wishlist";

const HERO_SLIDES = [
  {
    id: "fresh",
    eyebrow: "Direct From Ponds",
    title: "Fresh Fish Season",
    subtitle: "Lowest nearby farm-gate prices on Rohu, Catla, Tilapia & more.",
    cta: "Shop Fresh Fish",
    category: "Fresh Fish",
    gradient: "from-ink via-[#0c2d23] to-emerald/90",
    accent: "text-mint",
    image: "/fish-market-logo.png",
  },
  {
    id: "seed",
    eyebrow: "Healthy Stocking",
    title: "Fingerlings & Seed",
    subtitle: "Certified farm seed ready for earthen ponds, biofloc & tanks.",
    cta: "Browse Seed",
    category: "Fish Seed & Fingerlings",
    gradient: "from-[#0a2330] via-ink-2 to-emerald/85",
    accent: "text-mint",
    image: "/fish-management-logo.png",
  },
  {
    id: "feed",
    eyebrow: "Farm Essentials",
    title: "Feed & Pond Care",
    subtitle: "Quality fish feed, probiotics & equipment delivered directly.",
    cta: "Explore Feed",
    category: "Fish Feed & Medicine",
    gradient: "from-[#1e2618] via-ink to-emerald/80",
    accent: "text-amber",
    image: "/feed-calculation-logo.png",
  },
  {
    id: "support",
    eyebrow: "Direct Seller Connect",
    title: "Order on WhatsApp",
    subtitle: "Instant order confirmation via WhatsApp, SMS, or direct Call.",
    cta: "Shop All",
    category: "All",
    gradient: "from-ink via-ink-2 to-[#0b7a53]",
    accent: "text-mint",
    image: "/pond-health-logo.png",
  },
];

const APP_CATEGORIES = [
  { id: "All", label: "All", image: "/kbtech-icon-192.png" },
  { id: "Fresh Fish", label: "Fresh Fish", image: "/fish-market-logo.png" },
  { id: "Fish Seed & Fingerlings", label: "Fingerlings", image: "/fish-management-logo.png" },
  { id: "Shrimp & Prawn", label: "Prawn", image: "/pond-health-logo.png" },
  { id: "Dry Fish", label: "Dry Fish", image: "/fish-health-logo.png" },
  { id: "Fish Feed & Medicine", label: "Feed", image: "/feed-calculation-logo.png" },
  { id: "Pond Equipment", label: "Equipment", image: "/farm-management-logo.png" },
];

const TRUST_FEATURES = [
  { icon: Tag, title: "Best Prices", subtitle: "Lowest nearby farm rates" },
  { icon: Truck, title: "Fast Delivery", subtitle: "Pickup & local delivery" },
  { icon: ShieldCheck, title: "100% Verified", subtitle: "Direct farm owners only" },
  { icon: Headphones, title: "Easy Updates", subtitle: "WhatsApp, SMS & Call" },
];

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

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

export default function ShopApp() {
  const { user, signOut } = useAuth();
  const { showToast, openChat, checkForAppUpdate, updateAvailable, applyAppUpdate } = useUI();
  const navigate = useNavigate();

  const [activeView, setActiveView] = useState(() => {
    if (typeof window === "undefined") return "home";
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "orders" || tab === "wishlist" || tab === "account") return tab;
    return "home";
  });

  // Search, location, filters
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState("recommended");
  const [buyerLoc, setBuyerLoc] = useState(() => initBuyerLocation(user));
  const [locQuery, setLocQuery] = useState("");
  const [locResults, setLocResults] = useState([]);
  const [locSearching, setLocSearching] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);

  // Hero slider
  const [slideIdx, setSlideIdx] = useState(0);

  // Data
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [buyerOrders, setBuyerOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  // Cart & Wishlist (persisted locally for buyer app)
  const [cart, setCart] = useState(() => readJson(CART_KEY, []));
  const [wishlistIds, setWishlistIds] = useState(() => readJson(WISHLIST_KEY, []));
  const [cartOpen, setCartOpen] = useState(false);

  // Product checkout modal
  const [selectedListing, setSelectedListing] = useState(null);
  const [selectedQty, setSelectedQty] = useState(null);

  const productsRef = useRef(null);
  const categoriesRef = useRef(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore storage errors
    }
  }, [wishlistIds]);

  useEffect(() => {
    if (!buyerLoc && user?.location) {
      setBuyerLoc(initBuyerLocation(user));
    }
  }, [user, buyerLoc]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {
        sort,
        ...(appliedQuery ? { q: appliedQuery } : {}),
        ...(category !== "All" ? { category } : {}),
        ...(buyerLoc?.lat != null ? { lat: buyerLoc.lat, lon: buyerLoc.lon } : {}),
        ...(buyerLoc?.area ? { area: buyerLoc.area } : {}),
        ...(buyerLoc?.city ? { city: buyerLoc.city } : {}),
        ...(buyerLoc?.district ? { district: buyerLoc.district } : {}),
        ...(buyerLoc?.state ? { state: buyerLoc.state } : {}),
      };
      const data = await fetchCommunityListings(params);
      setListings(data.listings || []);
    } catch (err) {
      setError(err.message || "Unable to load products right now.");
    } finally {
      setLoading(false);
    }
  }, [appliedQuery, buyerLoc, category, sort]);

  const loadBuyerOrders = useCallback(async () => {
    if (!user) return;
    setOrdersLoading(true);
    try {
      const data = await fetchCommunityOrders("buyer");
      setBuyerOrders(data.buyer_orders || []);
    } catch (err) {
      showToast(err.message || "Could not load your orders.", { title: "Error", type: "error" });
    } finally {
      setOrdersLoading(false);
    }
  }, [showToast, user]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (activeView === "orders" && user) {
      loadBuyerOrders();
    }
  }, [activeView, loadBuyerOrders, user]);

  const redirectToSignIn = useCallback(() => {
    navigate("/login", { state: { from: "/app" } });
  }, [navigate]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      showToast("GPS is not supported on this device.", { title: "Location", type: "info" });
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const addr = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
          const next = {
            lat: addr.lat ?? pos.coords.latitude,
            lon: addr.lon ?? pos.coords.longitude,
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
          showToast(`Showing fresh fish near ${next.label}.`, { title: "Location set" });
        } catch (err) {
          showToast(err.message || "Could not resolve GPS address.", { title: "Location", type: "error" });
        } finally {
          setGpsLoading(false);
        }
      },
      () => {
        setGpsLoading(false);
        showToast("Please allow location access or search your city manually.", {
          title: "Location denied",
          type: "info",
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
      if (!results.length) {
        showToast("No matching place found. Try a nearby district.", { title: "Location", type: "info" });
      }
    } catch (err) {
      showToast(err.message || "Could not search location.", { title: "Location", type: "error" });
    } finally {
      setLocSearching(false);
    }
  };

  const toggleWishlist = (id) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(id);
      return exists ? prev.filter((x) => x !== id) : [id, ...prev];
    });
  };

  const addToCart = (item) => {
    if (!user || item.privacy_locked) {
      redirectToSignIn();
      return;
    }
    const minQty = Number(item.min_order || 1);
    const maxQty = Number(item.quantity || minQty);
    setCart((prev) => {
      const existing = prev.find((c) => c.id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.id === item.id
            ? { ...c, qty: Math.min(maxQty, c.qty + 1), listing: item }
            : c,
        );
      }
      return [...prev, { id: item.id, qty: minQty, listing: item }];
    });
    showToast(`Added ${item.fish_name} to your cart.`, { title: "Added to cart" });
  };

  const updateCartQty = (id, delta) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.id !== id) return c;
          const maxQty = Number(c.listing?.quantity || 999);
          const next = Math.max(0, Math.min(maxQty, c.qty + delta));
          return { ...c, qty: next };
        })
        .filter((c) => c.qty > 0),
    );
  };

  const removeFromCart = (id) => {
    setCart((prev) => prev.filter((c) => c.id !== id));
  };

  const openBuyNow = (item, qty = null) => {
    if (!user || item.privacy_locked) {
      redirectToSignIn();
      return;
    }
    setSelectedQty(qty);
    setSelectedListing(item);
  };

  const handleCategorySelect = (catId) => {
    setCategory(catId);
    setActiveView("home");
    window.setTimeout(() => {
      productsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const wishlistListings = useMemo(
    () => listings.filter((item) => wishlistIds.includes(item.id)),
    [listings, wishlistIds],
  );

  const visibleProducts = activeView === "wishlist" ? wishlistListings : listings;
  const cartCount = cart.reduce((sum, c) => sum + 1, 0);
  const cartSubtotal = cart.reduce(
    (sum, c) => sum + (Number(c.qty) || 0) * Number(c.listing?.price || 0),
    0,
  );

  const activeSlide = HERO_SLIDES[slideIdx];

  return (
    <div className="flex min-h-dvh flex-col bg-cream pb-16 text-ink md:pb-0">
      {/* ── Top Utility Bar (matches reference top strip) ─────── */}
      <div className="bg-ink text-cream">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-1.5 text-[11px] sm:px-6">
          <a
            href="tel:+919547899170"
            className="inline-flex items-center gap-1.5 font-medium text-cream/85 hover:text-mint"
          >
            <Phone className="size-3 text-mint" aria-hidden="true" />
            <span>Kanan Biotech Pvt. Ltd.</span>
          </a>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="inline-flex max-w-[58%] items-center gap-1 rounded-full bg-cream/10 px-2.5 py-0.5 text-[11px] font-medium text-mint hover:bg-cream/15"
          >
            <MapPin className="size-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{buyerLoc?.label || "Set delivery area"}</span>
          </button>
        </div>
      </div>

      {/* ── Sticky E-Commerce App Header ──────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-ink/10 bg-paper/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:h-16 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setActiveView("home");
              setCategory("All");
              setAppliedQuery("");
              setSearchInput("");
            }}
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            <img
              src="/kbtech-icon-192.png"
              alt="KBTech"
              className="size-9 shrink-0 rounded-xl border border-ink/10 bg-white object-cover"
            />
            <span className="min-w-0 leading-none">
              <span className="block truncate text-[15px] font-bold tracking-tight text-ink">
                KBTech
              </span>
              <span className="block text-[9px] font-semibold tracking-wider text-emerald uppercase">
                Fresh Fish Store
              </span>
            </span>
          </button>

          {/* Desktop inline search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedQuery(searchInput.trim());
              setActiveView("home");
              productsRef.current?.scrollIntoView({ behavior: "smooth" });
            }}
            className="relative hidden max-w-md flex-1 md:block"
          >
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink/40"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search Rohu, Catla, Tilapia, Prawn, Feed..."
              className="h-10 w-full rounded-full border border-ink/12 bg-cream/65 pr-20 pl-10 text-xs outline-none focus:border-emerald focus:bg-white"
            />
            <button
              type="submit"
              className="absolute top-1/2 right-1 h-8 -translate-y-1/2 rounded-full bg-ink px-3.5 text-[11px] font-bold text-mint hover:bg-emerald hover:text-cream"
            >
              Search
            </button>
          </form>

          {/* Right Action Icons (matches screenshot: Search, User, Heart, Cart) */}
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search products & area"
              className={`grid size-9 place-items-center rounded-full transition-colors ${
                searchOpen ? "bg-ink text-mint" : "text-ink/75 hover:bg-cream"
              }`}
            >
              {searchOpen ? <X className="size-4.5" /> : <Search className="size-4.5" />}
            </button>

            <button
              type="button"
              onClick={() => setActiveView("account")}
              aria-label="Account"
              className={`grid size-9 place-items-center rounded-full transition-colors ${
                activeView === "account" ? "bg-ink text-mint" : "text-ink/75 hover:bg-cream"
              }`}
            >
              <User className="size-4.5" />
            </button>

            <button
              type="button"
              onClick={() => setActiveView("wishlist")}
              aria-label="Saved items"
              className={`relative grid size-9 place-items-center rounded-full transition-colors ${
                activeView === "wishlist" ? "bg-ink text-mint" : "text-ink/75 hover:bg-cream"
              }`}
            >
              <Heart className="size-4.5" />
              {wishlistIds.length > 0 && (
                <span className="absolute top-0.5 right-0.5 grid min-w-4 place-items-center rounded-full bg-emerald px-1 text-[9px] font-bold text-cream">
                  {wishlistIds.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Open cart"
              className="relative grid size-9 place-items-center rounded-full text-ink/75 transition-colors hover:bg-cream"
            >
              <ShoppingCart className="size-4.5" />
              {cartCount > 0 && (
                <span className="absolute top-0.5 right-0.5 grid min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Collapsible Search & Location Bar */}
        {searchOpen && (
          <div className="border-t border-ink/8 bg-paper px-4 py-3 sm:px-6">
            <div className="mx-auto grid max-w-4xl gap-2.5 sm:grid-cols-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppliedQuery(searchInput.trim());
                  setActiveView("home");
                  setSearchOpen(false);
                  productsRef.current?.scrollIntoView({ behavior: "smooth" });
                }}
                className="relative"
              >
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-emerald" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search fish, fingerlings, feed..."
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/50 pr-20 pl-10 text-xs outline-none focus:border-emerald focus:bg-white"
                />
                <button
                  type="submit"
                  className="absolute top-1/2 right-1 h-8 -translate-y-1/2 rounded-lg bg-ink px-3 text-[11px] font-bold text-mint"
                >
                  Find
                </button>
              </form>

              <form onSubmit={handleLocSearch} className="relative">
                <MapPin className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-emerald" />
                <input
                  type="text"
                  value={locQuery}
                  onChange={(e) => setLocQuery(e.target.value)}
                  placeholder={buyerLoc?.label ? `Near: ${buyerLoc.label}` : "Enter city or area..."}
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/50 pr-28 pl-10 text-xs outline-none focus:border-emerald focus:bg-white"
                />
                <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center gap-1">
                  <button
                    type="button"
                    onClick={handleUseGps}
                    disabled={gpsLoading}
                    title="Use live GPS location"
                    aria-label="Use live GPS location"
                    className="grid size-8 place-items-center rounded-lg border border-emerald/25 bg-sage text-emerald"
                  >
                    {gpsLoading ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <LocateFixed className="size-3.5" />
                    )}
                  </button>
                  <button
                    type="submit"
                    disabled={locSearching}
                    className="h-8 rounded-lg bg-emerald px-2.5 text-[11px] font-bold text-cream"
                  >
                    {locSearching ? "..." : "Set"}
                  </button>
                </div>

                {locResults.length > 0 && (
                  <div className="absolute inset-x-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-ink/12 bg-paper shadow-xl">
                    {locResults.map((item, idx) => (
                      <button
                        key={`${item.display_name}-${idx}`}
                        type="button"
                        onClick={() => {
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
                        }}
                        className="flex w-full items-center gap-2 border-b border-ink/8 px-3 py-2.5 text-left text-xs text-ink last:border-none hover:bg-sage/60"
                      >
                        <MapPin className="size-3.5 shrink-0 text-emerald" />
                        <span className="truncate">{item.display_name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </form>
            </div>
          </div>
        )}
      </header>

      {/* ── MAIN CONTENT ──────────────────────────────────────── */}
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 pt-4 pb-12 sm:px-6 sm:pt-6">
        {activeView === "orders" ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-ink">My Orders</h1>
                <p className="text-xs text-ink/55">
                  Track your orders and connect with sellers via WhatsApp, SMS, or Call.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView("home")}
                className="h-9 rounded-full border border-ink/15 bg-paper px-4 text-xs font-semibold text-ink hover:border-emerald hover:text-emerald"
              >
                Continue Shopping
              </button>
            </div>

            {!user ? (
              <div className="rounded-[26px] border border-ink/10 bg-paper px-6 py-16 text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage text-emerald">
                  <Lock className="size-6" />
                </span>
                <h2 className="mt-4 text-lg font-bold text-ink">Sign in to view your orders</h2>
                <p className="mx-auto mt-1 max-w-sm text-xs text-ink/60">
                  Log in or create an account to buy fresh fish and track deliveries live.
                </p>
                <div className="mt-5 flex justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={redirectToSignIn}
                    className="h-10 rounded-full bg-ink px-6 text-xs font-bold text-mint"
                  >
                    Sign In
                  </button>
                  <Link
                    to="/register"
                    state={{ from: "/app" }}
                    className="inline-flex h-10 items-center rounded-full border border-ink/15 bg-cream px-6 text-xs font-bold text-ink"
                  >
                    Create Account
                  </Link>
                </div>
              </div>
            ) : (
              <OrdersPanel
                buyerOrders={buyerOrders}
                loading={ordersLoading}
                buyerOnly
              />
            )}
          </section>
        ) : activeView === "account" ? (
          <section className="mx-auto max-w-lg space-y-4">
            <h1 className="text-2xl font-bold tracking-tight text-ink">Account</h1>
            {!user ? (
              <div className="rounded-[26px] border border-ink/10 bg-paper p-6 text-center shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)]">
                <img
                  src="/kbtech-icon-192.png"
                  alt="KBTech"
                  className="mx-auto size-16 rounded-2xl border border-ink/10 bg-white object-cover"
                />
                <h2 className="mt-4 text-xl font-bold text-ink">Welcome to KBTech</h2>
                <p className="mt-1 text-xs text-ink/60">
                  Sign in or sign up to unlock verified farm contacts, orders, and live tracking.
                </p>
                <div className="mt-6 space-y-2.5">
                  <button
                    type="button"
                    onClick={redirectToSignIn}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
                  >
                    <LogIn className="size-4" />
                    Sign In
                  </button>
                  <Link
                    to="/register"
                    state={{ from: "/app" }}
                    className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-ink/15 bg-cream text-xs font-bold text-ink hover:border-emerald hover:text-emerald"
                  >
                    Create New Account
                  </Link>
                  <button
                    type="button"
                    onClick={updateAvailable ? applyAppUpdate : checkForAppUpdate}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-emerald/25 bg-sage/50 text-xs font-semibold text-emerald hover:bg-sage"
                  >
                    <RefreshCw className="size-3.5" />
                    {updateAvailable ? "Update Available — Update Now" : "Check for App Updates"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 rounded-[26px] border border-ink/10 bg-paper p-6 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)]">
                <div className="flex items-center gap-3.5 border-b border-ink/8 pb-4">
                  <span className="grid size-13 place-items-center rounded-2xl bg-ink text-lg font-bold text-mint">
                    {(user.name || user.email || "U").slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold text-ink">{user.name || "Buyer"}</p>
                    <p className="truncate text-xs text-ink/55">{user.email}</p>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveView("orders")}
                    className="flex w-full items-center justify-between rounded-2xl border border-ink/10 bg-cream/55 px-4 py-3 font-semibold text-ink hover:border-emerald"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Package className="size-4 text-emerald" />
                      My Orders
                    </span>
                    <ChevronRight className="size-4 text-ink/35" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView("wishlist")}
                    className="flex w-full items-center justify-between rounded-2xl border border-ink/10 bg-cream/55 px-4 py-3 font-semibold text-ink hover:border-emerald"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Heart className="size-4 text-emerald" />
                      Saved Items ({wishlistIds.length})
                    </span>
                    <ChevronRight className="size-4 text-ink/35" />
                  </button>
                  <Link
                    to="/setup-location"
                    className="flex w-full items-center justify-between rounded-2xl border border-ink/10 bg-cream/55 px-4 py-3 font-semibold text-ink hover:border-emerald"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <MapPin className="size-4 text-emerald" />
                      Delivery Location
                    </span>
                    <ChevronRight className="size-4 text-ink/35" />
                  </Link>
                  <button
                    type="button"
                    onClick={updateAvailable ? applyAppUpdate : checkForAppUpdate}
                    className="flex w-full items-center justify-between rounded-2xl border border-ink/10 bg-cream/55 px-4 py-3 font-semibold text-ink hover:border-emerald"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <RefreshCw className="size-4 text-emerald" />
                      {updateAvailable ? "Update Available — Tap to Update" : "Check for App Updates"}
                    </span>
                    <ChevronRight className="size-4 text-ink/35" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    signOut();
                    showToast("Signed out successfully.", { title: "Account", type: "info" });
                  }}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 text-xs font-bold text-red-600 hover:bg-red-600 hover:text-white"
                >
                  <LogOut className="size-4" />
                  Sign Out
                </button>
              </div>
            )}
          </section>
        ) : (
          <>
            {/* ── Hero Promo Carousel (matches screenshot slider) ── */}
            {activeView === "home" && (
              <section
                aria-label="Featured offers"
                className={`relative overflow-hidden rounded-[26px] bg-gradient-to-br ${activeSlide.gradient} p-6 text-cream shadow-[0_24px_60px_-28px_rgba(7,17,14,0.65)] sm:p-10`}
              >
                <div className="grid-lines absolute inset-0 opacity-25" aria-hidden="true" />
                <div className="relative grid items-center gap-6 sm:grid-cols-12">
                  <div className="sm:col-span-8">
                    <p className={`text-[11px] font-bold tracking-[0.2em] uppercase ${activeSlide.accent}`}>
                      {activeSlide.eyebrow}
                    </p>
                    <h1 className="mt-2 text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
                      {activeSlide.title}
                    </h1>
                    <p className="mt-2 max-w-lg text-sm leading-relaxed text-cream/80 sm:text-base">
                      {activeSlide.subtitle}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleCategorySelect(activeSlide.category)}
                      className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-cream px-5 text-xs font-bold text-ink shadow-md transition-colors hover:bg-mint"
                    >
                      {activeSlide.cta}
                      <ChevronRight className="size-4" />
                    </button>
                  </div>

                  <div className="hidden justify-end sm:col-span-4 sm:flex">
                    <div className="grid size-36 place-items-center rounded-3xl border border-cream/20 bg-white/95 p-5 shadow-2xl">
                      <img
                        src={activeSlide.image}
                        alt={activeSlide.title}
                        className="size-full object-contain"
                      />
                    </div>
                  </div>
                </div>

                {/* Prev / Next arrows */}
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() =>
                    setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
                  }
                  className="absolute top-1/2 left-2.5 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-black/25 text-cream backdrop-blur-sm hover:bg-black/45"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
                  className="absolute top-1/2 right-2.5 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-black/25 text-cream backdrop-blur-sm hover:bg-black/45"
                >
                  <ChevronRight className="size-4" />
                </button>

                {/* Dots */}
                <div className="relative mt-5 flex items-center justify-center gap-1.5">
                  {HERO_SLIDES.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={`Go to slide ${idx + 1}`}
                      onClick={() => setSlideIdx(idx)}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === slideIdx ? "w-6 bg-mint" : "w-1.5 bg-cream/40"
                      }`}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* ── Explore Our Categories (circular rings) ─────────── */}
            {activeView === "home" && (
              <section ref={categoriesRef} className="space-y-3.5">
                <h2 className="text-center text-xl font-bold tracking-tight text-ink sm:text-2xl">
                  Explore Our Categories
                </h2>
                <div className="flex gap-4 overflow-x-auto pb-2 sm:justify-center">
                  {APP_CATEGORIES.map((cat) => {
                    const active = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleCategorySelect(cat.id)}
                        className="group flex shrink-0 flex-col items-center gap-2"
                      >
                        <span
                          className={`grid size-18 place-items-center overflow-hidden rounded-full border-2 bg-white p-2.5 shadow-sm transition-all sm:size-20 ${
                            active
                              ? "border-emerald ring-4 ring-emerald/15"
                              : "border-mint/70 group-hover:border-emerald"
                          }`}
                        >
                          <img
                            src={cat.image}
                            alt={cat.label}
                            className="size-full object-contain transition-transform group-hover:scale-105"
                          />
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            active ? "text-emerald" : "text-ink/80"
                          }`}
                        >
                          {cat.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ── 2x2 Trust Badges (matches screenshot strip) ─────── */}
            {activeView === "home" && (
              <section className="grid grid-cols-2 gap-3 rounded-[24px] border border-ink/8 bg-paper p-4 sm:p-5 lg:grid-cols-4">
                {TRUST_FEATURES.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div key={feat.title} className="flex items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sage text-emerald">
                        <Icon className="size-4.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink sm:text-sm">
                          {feat.title}
                        </p>
                        <p className="truncate text-[11px] text-ink/55">{feat.subtitle}</p>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {/* ── Product Grid (Buy-Only E-Commerce Cards) ────────── */}
            <section ref={productsRef} className="space-y-4 scroll-mt-20">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">
                    {activeView === "wishlist"
                      ? `Saved Items (${wishlistListings.length})`
                      : appliedQuery
                        ? `Results for “${appliedQuery}”`
                        : category !== "All"
                          ? category
                          : "Fresh Picks Near You"}
                  </h2>
                  <p className="text-xs text-ink/55">
                    {loading
                      ? "Loading fresh farm listings..."
                      : `${visibleProducts.length} item${visibleProducts.length === 1 ? "" : "s"} available`}
                  </p>
                </div>

                {activeView === "home" && (
                  <div className="flex items-center gap-2">
                    {(appliedQuery || category !== "All") && (
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedQuery("");
                          setSearchInput("");
                          setCategory("All");
                        }}
                        className="inline-flex h-9 items-center gap-1 rounded-full border border-ink/15 bg-paper px-3 text-xs font-semibold text-ink/75"
                      >
                        Clear <X className="size-3" />
                      </button>
                    )}
                    <select
                      aria-label="Sort products"
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                      className="h-9 rounded-full border border-ink/15 bg-paper px-3.5 text-xs font-semibold text-ink outline-none focus:border-emerald"
                    >
                      {SORT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {error ? (
                <div className="rounded-[24px] border border-red-200 bg-red-50 p-6 text-center text-xs font-medium text-red-700">
                  {error}
                </div>
              ) : loading ? (
                <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-4">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="h-72 animate-pulse rounded-2xl border border-ink/10 bg-paper" />
                  ))}
                </div>
              ) : visibleProducts.length === 0 ? (
                <div className="rounded-[26px] border border-dashed border-ink/20 bg-paper px-6 py-16 text-center">
                  <Fish className="mx-auto size-10 text-emerald/70" />
                  <h3 className="mt-3 text-base font-bold text-ink">
                    {activeView === "wishlist"
                      ? "No saved items yet"
                      : "No matching products found"}
                  </h3>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-ink/55">
                    {activeView === "wishlist"
                      ? "Tap the heart icon on any fish product to save it here."
                      : "Try another category or clear your search filter."}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveView("home");
                      setCategory("All");
                      setAppliedQuery("");
                      setSearchInput("");
                    }}
                    className="mt-4 h-9 rounded-full bg-ink px-5 text-xs font-bold text-mint"
                  >
                    Browse All Products
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-4">
                  {visibleProducts.map((item) => {
                    const isSaved = wishlistIds.includes(item.id);
                    const isLocked = !user || item.privacy_locked;
                    return (
                      <article
                        key={item.id}
                        className="group flex flex-col overflow-hidden rounded-2xl border border-ink/10 bg-paper shadow-[0_10px_28px_-22px_rgba(7,17,14,0.22)] transition-all hover:border-emerald/45"
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-ink-2 to-emerald/70">
                          <button
                            type="button"
                            onClick={() => openBuyNow(item)}
                            className="block size-full text-left"
                          >
                            {item.image_url ? (
                              <img
                                src={item.image_url}
                                alt={item.fish_name}
                                loading="lazy"
                                className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                            ) : (
                              <div className="grid size-full place-items-center text-mint/80">
                                <Fish className="size-10" />
                              </div>
                            )}
                          </button>

                          <button
                            type="button"
                            aria-label={isSaved ? "Remove from saved" : "Save item"}
                            onClick={() => toggleWishlist(item.id)}
                            className={`absolute top-2 right-2 grid size-8 place-items-center rounded-full backdrop-blur-md transition-colors ${
                              isSaved
                                ? "bg-red-500 text-white"
                                : "bg-white/90 text-ink/60 hover:text-red-500"
                            }`}
                          >
                            <Heart className={`size-4 ${isSaved ? "fill-current" : ""}`} />
                          </button>

                          {item.proximity_label && (
                            <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-ink/85 px-2 py-0.5 text-[10px] font-semibold text-mint backdrop-blur-sm">
                              <MapPin className="size-2.5" />
                              {item.proximity_label}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-1 flex-col p-3 sm:p-3.5">
                          <p className="text-[10px] font-bold tracking-wider text-emerald uppercase">
                            {item.category}
                          </p>
                          <h3 className="mt-0.5 truncate text-sm font-bold text-ink sm:text-[15px]">
                            {item.fish_name}
                          </h3>
                          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-ink/55">
                            {isLocked ? (
                              <>
                                <Lock className="size-2.5 text-emerald" />
                                <span className="blur-[3px] select-none">Verified Farm</span>
                              </>
                            ) : (
                              <span className="truncate">{item.farm?.name}</span>
                            )}
                          </p>

                          <div className="mt-2 flex items-baseline gap-1">
                            <span className="text-base font-bold text-ink sm:text-lg">
                              {formatINR(item.price)}
                            </span>
                            <span className="text-[11px] text-ink/50">/ {item.unit}</span>
                          </div>

                          <div className="mt-auto grid grid-cols-2 gap-1.5 pt-3">
                            <button
                              type="button"
                              onClick={() => addToCart(item)}
                              className="inline-flex h-8.5 items-center justify-center gap-1 rounded-xl border border-emerald/30 bg-sage/60 text-[11px] font-bold text-emerald transition-colors hover:bg-emerald hover:text-cream"
                            >
                              <ShoppingCart className="size-3" />
                              Cart
                            </button>
                            <button
                              type="button"
                              onClick={() => openBuyNow(item)}
                              className="h-8.5 rounded-xl bg-ink text-[11px] font-bold text-mint transition-colors hover:bg-emerald hover:text-cream"
                            >
                              {isLocked ? "Sign in" : "Buy Now"}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* ── Buyer-Only App Footer ─────────────────────────────── */}
      <footer className="relative overflow-hidden bg-ink text-cream">
        <div className="grid-lines absolute inset-0 opacity-30" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-12">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-3">
                <img
                  src="/kbtech-icon-192.png"
                  alt="KBTech"
                  className="size-10 rounded-xl border border-cream/15 bg-white object-cover"
                />
                <div>
                  <p className="text-base font-bold tracking-tight text-cream">KBTech</p>
                  <p className="font-mono text-[10px] tracking-[0.16em] text-mint uppercase">
                    Kanan Biotech Pvt. Ltd.
                  </p>
                </div>
              </div>
              <p className="mt-4 max-w-sm text-xs leading-relaxed text-cream/65">
                Buy fresh fish, fingerlings, feed, and aquaculture supplies directly from verified
                nearby farms with instant WhatsApp, SMS, and Call support.
              </p>
              <a
                href="mailto:info@kananbiotech.com"
                className="mt-4 inline-flex items-center gap-2 rounded-full border border-cream/15 py-1.5 pr-4 pl-2 text-xs text-cream/85 transition-colors hover:border-mint hover:text-mint"
              >
                <span className="grid size-7 place-items-center rounded-full bg-mint text-ink">
                  <Mail className="size-3.5" aria-hidden="true" />
                </span>
                info@kananbiotech.com
              </a>
            </div>

            <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:col-span-7">
              <div>
                <h3 className="font-mono text-[10px] tracking-[0.2em] text-cream/45 uppercase">
                  Shop
                </h3>
                <ul className="mt-3 space-y-2.5 text-xs">
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveView("home");
                        setCategory("All");
                        setAppliedQuery("");
                        setSearchInput("");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="text-cream/75 hover:text-mint"
                    >
                      Home Store
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveView("home");
                        window.setTimeout(() => {
                          categoriesRef.current?.scrollIntoView({ behavior: "smooth" });
                        }, 60);
                      }}
                      className="text-cream/75 hover:text-mint"
                    >
                      Categories
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveView("wishlist");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="text-cream/75 hover:text-mint"
                    >
                      Saved Items
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveView("orders");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="text-cream/75 hover:text-mint"
                    >
                      My Orders
                    </button>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="font-mono text-[10px] tracking-[0.2em] text-cream/45 uppercase">
                  Account
                </h3>
                <ul className="mt-3 space-y-2.5 text-xs">
                  {user ? (
                    <>
                      <li>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveView("account");
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="text-cream/75 hover:text-mint"
                        >
                          My Profile
                        </button>
                      </li>
                      <li>
                        <Link to="/setup-location" className="text-cream/75 hover:text-mint">
                          Delivery Location
                        </Link>
                      </li>
                      <li>
                        <button
                          type="button"
                          onClick={() => {
                            signOut();
                            showToast("Signed out successfully.", {
                              title: "Account",
                              type: "info",
                            });
                          }}
                          className="text-cream/75 hover:text-mint"
                        >
                          Sign Out
                        </button>
                      </li>
                    </>
                  ) : (
                    <>
                      <li>
                        <Link
                          to="/login"
                          state={{ from: "/app" }}
                          className="text-cream/75 hover:text-mint"
                        >
                          Sign In
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/register"
                          state={{ from: "/app" }}
                          className="text-cream/75 hover:text-mint"
                        >
                          Create Account
                        </Link>
                      </li>
                    </>
                  )}
                  <li>
                    <button
                      type="button"
                      onClick={updateAvailable ? applyAppUpdate : checkForAppUpdate}
                      className="text-cream/75 hover:text-mint"
                    >
                      {updateAvailable ? "Update App Now" : "Check Updates"}
                    </button>
                  </li>
                </ul>
              </div>

              <div className="col-span-2 sm:col-span-1">
                <h3 className="font-mono text-[10px] tracking-[0.2em] text-cream/45 uppercase">
                  Support
                </h3>
                <ul className="mt-3 space-y-2.5 text-xs">
                  <li>
                    <a
                      href="tel:+919547899170"
                      className="inline-flex items-center gap-1.5 text-cream/75 hover:text-mint"
                    >
                      <Phone className="size-3.5 text-mint" aria-hidden="true" />
                      +91 95478 99170
                    </a>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => openChat()}
                      className="inline-flex items-center gap-1.5 text-cream/75 hover:text-mint"
                    >
                      <MessageCircle className="size-3.5 text-mint" aria-hidden="true" />
                      Chat Assistant
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-col justify-between gap-2 border-t border-cream/10 pt-5 font-mono text-[10px] tracking-wider text-cream/45 uppercase sm:flex-row">
            <p>© {new Date().getFullYear()} Kanan Biotech Pvt. Ltd. · All rights reserved.</p>
            <p>KBTech Fresh Fish Store</p>
          </div>
        </div>
      </footer>

      {/* ── Slide-Over Cart Drawer ────────────────────────────── */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-ink/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCartOpen(false);
          }}
        >
          <div className="flex h-full w-full max-w-sm flex-col bg-paper shadow-2xl">
            <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
              <h2 className="flex items-center gap-2 text-base font-bold text-ink">
                <ShoppingBag className="size-4 text-emerald" />
                My Cart ({cartCount})
              </h2>
              <button
                type="button"
                aria-label="Close cart"
                onClick={() => setCartOpen(false)}
                className="grid size-8 place-items-center rounded-full bg-cream text-ink/65 hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {cart.length === 0 ? (
                <div className="py-16 text-center text-ink/50">
                  <ShoppingCart className="mx-auto size-10 opacity-40" />
                  <p className="mt-3 text-sm font-semibold text-ink">Your cart is empty</p>
                  <p className="mt-1 text-xs">Add fresh fish products to order quickly.</p>
                </div>
              ) : (
                cart.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-2xl border border-ink/10 bg-cream/45 p-3"
                  >
                    <div className="flex gap-3">
                      {entry.listing?.image_url ? (
                        <img
                          src={entry.listing.image_url}
                          alt={entry.listing.fish_name}
                          className="size-16 shrink-0 rounded-xl object-cover"
                        />
                      ) : (
                        <div className="grid size-16 shrink-0 place-items-center rounded-xl bg-ink text-mint">
                          <Fish className="size-6" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-ink">
                          {entry.listing?.fish_name}
                        </p>
                        <p className="text-xs font-semibold text-emerald">
                          {formatINR(entry.listing?.price)} / {entry.listing?.unit}
                        </p>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center rounded-lg border border-ink/12 bg-white">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() => updateCartQty(entry.id, -1)}
                              className="grid size-7 place-items-center text-ink/70 hover:text-ink"
                            >
                              <Minus className="size-3" />
                            </button>
                            <span className="px-2 text-xs font-bold">{entry.qty}</span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() => updateCartQty(entry.id, 1)}
                              className="grid size-7 place-items-center text-ink/70 hover:text-ink"
                            >
                              <Plus className="size-3" />
                            </button>
                          </div>
                          <button
                            type="button"
                            aria-label="Remove item"
                            onClick={() => removeFromCart(entry.id)}
                            className="grid size-7 place-items-center rounded-lg text-red-500 hover:bg-red-50"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCartOpen(false);
                        openBuyNow(entry.listing, entry.qty);
                      }}
                      className="mt-2.5 h-8.5 w-full rounded-xl bg-ink text-[11px] font-bold text-mint hover:bg-emerald hover:text-cream"
                    >
                      Buy Now · {formatINR(entry.qty * Number(entry.listing?.price || 0))}
                    </button>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-ink/10 bg-cream/60 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-ink/70">Estimated Subtotal</span>
                  <span className="text-lg font-bold text-emerald">{formatINR(cartSubtotal)}</span>
                </div>
                <p className="mt-1 text-[10px] text-ink/50">
                  Tap <strong>Buy Now</strong> on each farm item to confirm &amp; send your WhatsApp order.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Fixed Mobile Bottom Navigation Bar ────────────────── */}
      <nav
        aria-label="App navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-ink/10 bg-paper/95 py-2 backdrop-blur-md md:hidden"
      >
        {[
          { id: "home", label: "Home", icon: Home },
          { id: "categories", label: "Categories", icon: LayoutGrid },
          { id: "wishlist", label: "Saved", icon: Heart },
          { id: "orders", label: "Orders", icon: Package },
          { id: "account", label: "Account", icon: User },
        ].map((item) => {
          const Icon = item.icon;
          const active =
            item.id === "categories" ? false : activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === "categories") {
                  setActiveView("home");
                  window.setTimeout(() => {
                    categoriesRef.current?.scrollIntoView({ behavior: "smooth" });
                  }, 60);
                } else {
                  setActiveView(item.id);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
              className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${
                active ? "text-emerald" : "text-ink/55"
              }`}
            >
              <Icon className="size-4.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Product Detail & Checkout Modal (includes auto WhatsApp 1st message + SMS + Call) */}
      {selectedListing && user && !selectedListing.privacy_locked && (
        <ListingDetailModal
          listing={selectedListing}
          initialQuantity={selectedQty}
          onClose={() => {
            setSelectedListing(null);
            setSelectedQty(null);
          }}
          onOrderSuccess={() => {
            showToast("Order confirmed! Track it in My Orders.", { title: "Order placed" });
            removeFromCart(selectedListing.id);
            loadBuyerOrders();
            loadProducts();
          }}
        />
      )}
    </div>
  );
}
