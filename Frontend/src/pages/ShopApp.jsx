import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  BellOff,
  Calculator,
  ChevronDown,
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
  Pause,
  Phone,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  Tag,
  Trash2,
  Truck,
  User,
  X,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import ListingDetailModal from "../components/community/ListingDetailModal.jsx";
import OrdersPanel from "../components/community/OrdersPanel.jsx";
import NotificationPermissionModal from "../components/shop/NotificationPermissionModal.jsx";
import LocationPermissionModal from "../components/shop/LocationPermissionModal.jsx";
import PullToRefresh from "../components/shop/PullToRefresh.jsx";
import ExploreServicesSection from "../components/shop/farm/ExploreServicesSection.jsx";
import FarmSeasonWorkspace from "../components/shop/farm/FarmSeasonWorkspace.jsx";
import FeedCalculationPage from "../components/dashboard/farm/FeedCalculationPage.jsx";
import FishProductPage from "../components/shop/FishProductPage.jsx";
import KBTechAssistantPage from "../components/shop/ai/KBTechAssistantPage.jsx";
import {
  readFarmSeasons,
  saveFarmSeasons,
} from "../components/shop/farm/seasonStorage.js";
import ShopCartView from "../components/shop/ShopCartView.jsx";
import ShopCheckoutView from "../components/shop/ShopCheckoutView.jsx";
import ShopOrderConfirmView from "../components/shop/ShopOrderConfirmView.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useUI } from "../context/UIContext.jsx";
import {
  buildBuyerOrderMessage,
  buildWhatsAppHref,
  fetchCommunityListings,
  fetchCommunityOrders,
  formatINR,
  geocodeLocation,
  SORT_OPTIONS,
} from "../services/community.js";
import { reverseGeocode } from "../services/dashboard.js";

const CART_KEY = "kbtech-app-cart";
const WISHLIST_KEY = "kbtech-app-wishlist";
const BUYER_LOC_KEY = "kbtech-app-location";

// Resets on every fresh app open/reload so users who chose Disable are asked again
// next time they open the app, without re-opening on in-app route changes.
let notifPromptHandledForLaunch = false;
let locPromptHandledForLaunch = false;

const HERO_SLIDES = [
  {
    id: "fresh",
    title: "KBTech Fresh Fish Platform",
    subtitle: "Direct from nearby verified farms at fair farm-gate prices.",
    cta: "Shop Fresh Fish",
    category: "Fresh Fish",
    bgImage: "/banners/ocean-deep.jpg",
    overlay: "from-[#06243d]/92 via-[#093e66]/78 to-[#075c82]/45",
    diamonds: [
      "/banners/fish-net-catch.jpg",
      "/banners/prawns-fresh.jpg",
      "/fish-doctor.jpg",
    ],
  },
  {
    id: "seed",
    title: "Quality Fish & Aquaculture Store",
    subtitle: "Fresh catch, healthy fingerlings, feed, and pond care essentials.",
    cta: "Explore Categories",
    category: "All",
    bgImage: "/banners/fishing-boat-sea.jpg",
    overlay: "from-[#063259]/85 via-[#075a8c]/68 to-[#0481b3]/38",
    diamonds: [
      "/banners/prawns-fresh.jpg",
      "/banners/salmon-fresh.jpg",
      "/banners/fresh-fish-market.jpg",
    ],
  },
  {
    id: "support",
    title: "Order Direct via WhatsApp",
    subtitle: "Instant order confirmation with sellers on WhatsApp, SMS, or Call.",
    cta: "Browse All Items",
    category: "All",
    bgImage: "/banners/ocean-deep.jpg",
    overlay: "from-[#051a14]/92 via-[#0b3e2e]/80 to-[#0b7a53]/48",
    diamonds: [
      "/fish-doctor.jpg",
      "/banners/fish-net-catch.jpg",
      "/banners/prawns-fresh.jpg",
    ],
  },
];

const APP_CATEGORIES = [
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

export default function ShopApp({ mode = "app" }) {
  const isCommunityMode = mode === "community";
  const { user, signOut } = useAuth();
  const {
    showToast,
    openChat,
    checkForAppUpdate,
    updateAvailable,
    applyAppUpdate,
    notificationPermission,
    notificationsEnabled,
    backgroundPushActive,
    isIos,
    enableAppNotifications,
    disableAppNotifications,
    toggleAppNotifications,
    sendTestNotification,
  } = useUI();
  const navigate = useNavigate();
  const location = useLocation();
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [notifEnabling, setNotifEnabling] = useState(false);
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [locModalError, setLocModalError] = useState("");

  const [activeView, setActiveView] = useState(() => {
    if (typeof window === "undefined") return "home";
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "orders" || tab === "wishlist" || tab === "account") return tab;
    if (tab === "services" || tab === "farm") return "farm-services";
    if (tab === "ai" || tab === "assistant") return "ask-ai";
    return "home";
  });
  const [farmServiceTab, setFarmServiceTab] = useState("overview");
  const [farmSeasons, setFarmSeasons] = useState(() => readFarmSeasons(user?.id));
  const [productPageListing, setProductPageListing] = useState(null);
  const [productBackView, setProductBackView] = useState("home");
  const [aiInitialPrompt, setAiInitialPrompt] = useState("");

  // Search, location, filters
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState("recommended");
  const [buyerLoc, setBuyerLoc] = useState(() => {
    const saved = readJson(BUYER_LOC_KEY, null);
    if (saved && (saved.lat != null || saved.city || saved.district || saved.label)) {
      return saved;
    }
    return initBuyerLocation(user);
  });
  const [locQuery, setLocQuery] = useState("");
  const [locResults, setLocResults] = useState([]);
  const [locSearching, setLocSearching] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);

  // Hero slider
  const [slideIdx, setSlideIdx] = useState(0);
  const [sliderPaused, setSliderPaused] = useState(false);

  // Data
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [assetsReady, setAssetsReady] = useState(false);
  const [minLoaderDone, setMinLoaderDone] = useState(false);
  const [loaderUnmounted, setLoaderUnmounted] = useState(false);
  const [error, setError] = useState("");
  const [buyerOrders, setBuyerOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  // Cart & Wishlist (persisted locally for buyer app)
  const [cart, setCart] = useState(() => readJson(CART_KEY, []));
  const [wishlistIds, setWishlistIds] = useState(() => readJson(WISHLIST_KEY, []));
  const [cartOpen, setCartOpen] = useState(false);

  // Product checkout modal & multi-item checkout/confirmation state
  const [selectedListing, setSelectedListing] = useState(null);
  const [selectedQty, setSelectedQty] = useState(null);
  const [checkoutItems, setCheckoutItems] = useState([]);
  const [placedOrders, setPlacedOrders] = useState([]);
  const [failedOrderItems, setFailedOrderItems] = useState([]);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const productsRef = useRef(null);
  const categoriesRef = useRef(null);
  const accountMenuRef = useRef(null);
  const isPoppingHistoryRef = useRef(false);
  const lastPushedViewRef = useRef(null);
  const listingsRef = useRef(listings);

  useEffect(() => {
    listingsRef.current = listings;
  }, [listings]);

  // Seed initial history entry & wire browser/Android hardware Back button across ALL app views
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.history.state?.kbtechView) {
      window.history.replaceState(
        {
          kbtechView: activeView,
          farmServiceTab,
          productId: productPageListing?.id || null,
          productBackView,
        },
        "",
      );
      lastPushedViewRef.current = activeView;
    }

    const onPopState = (e) => {
      const state = e.state;
      isPoppingHistoryRef.current = true;
      const nextView = state?.kbtechView || "home";
      const nextFarmTab = state?.farmServiceTab || farmServiceTab;
      const nextProdId = state?.productId || null;
      lastPushedViewRef.current =
        nextView === "product"
          ? `product:${nextProdId}`
          : nextView === "farm-services"
            ? `farm-services:${nextFarmTab}`
            : nextView;
      if (state?.farmServiceTab) setFarmServiceTab(state.farmServiceTab);
      if (state?.productBackView) setProductBackView(state.productBackView);
      if (nextView === "product" && state?.productId) {
        const match = listingsRef.current.find(
          (item) => String(item.id) === String(state.productId),
        );
        if (match) setProductPageListing(match);
      }
      setCartOpen(false);
      setActiveView(nextView);
      if (nextView !== "ask-ai") {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push history entry on every in-app view / product / farm tab switch so normal Back returns to previous page
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isPoppingHistoryRef.current) {
      isPoppingHistoryRef.current = false;
      return;
    }
    const entryKey =
      activeView === "product"
        ? `product:${productPageListing?.id || ""}`
        : activeView === "farm-services"
          ? `farm-services:${farmServiceTab}`
          : activeView;
    if (lastPushedViewRef.current === entryKey) return;
    lastPushedViewRef.current = entryKey;
    window.history.pushState(
      {
        kbtechView: activeView,
        farmServiceTab,
        productId: productPageListing?.id || null,
        productBackView,
      },
      "",
    );
  }, [activeView, farmServiceTab, productPageListing?.id, productBackView]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (e) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setAccountMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  useEffect(() => {
    setFarmSeasons(readFarmSeasons(user?.id));
  }, [user?.id]);

  // Clear temporary trial/sample seasons whenever the user leaves Farm Management
  useEffect(() => {
    if (activeView === "farm-services") return;
    setFarmSeasons((prev) =>
      prev.some((s) => s?.isSample || String(s?.id || "").startsWith("s-demo-"))
        ? prev.filter((s) => !s?.isSample && !String(s?.id || "").startsWith("s-demo-"))
        : prev,
    );
  }, [activeView]);

  const handleChangeFarmSeasons = useCallback(
    (nextSeasons) => {
      setFarmSeasons(nextSeasons);
      saveFarmSeasons(user?.id, nextSeasons);
    },
    [user?.id],
  );

  const openFarmService = useCallback((tabId = "overview") => {
    setFarmServiceTab(tabId);
    setActiveView("farm-services");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const openFeedCalculator = useCallback(() => {
    setActiveView("feed-calculator");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const openAssistantPage = useCallback((prompt = "") => {
    setAiInitialPrompt(prompt || "");
    setActiveView("ask-ai");
  }, []);

  const openProductPage = useCallback(
    (item, returnTo = null, qty = null) => {
      if (!item) return;
      setProductBackView(returnTo || (activeView === "ask-ai" ? "ask-ai" : activeView === "wishlist" ? "wishlist" : "home"));
      setSelectedQty(qty);
      setProductPageListing(item);
      setActiveView("product");
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [activeView],
  );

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

  // Persist selected / GPS-detected delivery location across app opens
  useEffect(() => {
    if (!buyerLoc) return;
    try {
      window.localStorage.setItem(BUYER_LOC_KEY, JSON.stringify(buyerLoc));
    } catch {
      // ignore storage errors
    }
  }, [buyerLoc]);

  useEffect(() => {
    if (sliderPaused) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [sliderPaused]);

  // Preload initial hero banner photos & category icons so the storefront reveals cleanly all at once
  useEffect(() => {
    let cancelled = false;
    const urls = [
      HERO_SLIDES[0].bgImage,
      ...HERO_SLIDES[0].diamonds,
      "/kbtech-icon-192.png",
      ...APP_CATEGORIES.map((c) => c.image).filter(Boolean),
    ];
    const safety = window.setTimeout(() => {
      if (!cancelled) setAssetsReady(true);
    }, 3500);

    Promise.all(
      urls.map(
        (src) =>
          new Promise((resolve) => {
            const img = new Image();
            img.onload = resolve;
            img.onerror = resolve;
            img.src = src;
          }),
      ),
    ).then(() => {
      window.clearTimeout(safety);
      if (!cancelled) setAssetsReady(true);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(safety);
    };
  }, []);

  // Ensure the animated loader plays smoothly for at least ~1.2s on app launch
  useEffect(() => {
    const timer = window.setTimeout(() => setMinLoaderDone(true), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  const initialReady = productsLoaded && assetsReady && minLoaderDone;

  // Fade out cleanly, then unmount loader video to save phone battery/memory
  useEffect(() => {
    if (!initialReady) return;
    const timer = window.setTimeout(() => setLoaderUnmounted(true), 380);
    return () => window.clearTimeout(timer);
  }, [initialReady]);

  // Step 2 (runs right AFTER notification popup finishes, or immediately if already ON):
  // open GPS location popup card when delivery location is not yet set.
  const maybeOpenLocationModal = useCallback(() => {
    if (locPromptHandledForLaunch || buyerLoc) {
      locPromptHandledForLaunch = true;
      return;
    }
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      locPromptHandledForLaunch = true;
      return;
    }
    window.setTimeout(() => {
      if (!locPromptHandledForLaunch) {
        setLocModalError("");
        setLocModalOpen(true);
      }
    }, 260);
  }, [buyerLoc]);

  // Step 1: Open the Enable/Disable notification card on app open whenever notifications are off
  useEffect(() => {
    if (!loaderUnmounted || notifPromptHandledForLaunch) return;
    if (notificationsEnabled || notificationPermission === "unsupported") {
      notifPromptHandledForLaunch = true;
      maybeOpenLocationModal();
      return;
    }
    const timer = window.setTimeout(() => {
      if (!notifPromptHandledForLaunch) {
        setNotifModalOpen(true);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [loaderUnmounted, notificationsEnabled, notificationPermission, maybeOpenLocationModal]);

  const handleEnableNotificationsFromModal = useCallback(async () => {
    setNotifEnabling(true);
    try {
      await enableAppNotifications();
    } finally {
      notifPromptHandledForLaunch = true;
      setNotifEnabling(false);
      setNotifModalOpen(false);
      maybeOpenLocationModal();
    }
  }, [enableAppNotifications, maybeOpenLocationModal]);

  const handleDisableNotificationsFromModal = useCallback(() => {
    notifPromptHandledForLaunch = true;
    setNotifModalOpen(false);
    disableAppNotifications();
    maybeOpenLocationModal();
  }, [disableAppNotifications, maybeOpenLocationModal]);

  const handleDismissNotificationsModal = useCallback(() => {
    if (notifEnabling) return;
    notifPromptHandledForLaunch = true;
    setNotifModalOpen(false);
    maybeOpenLocationModal();
  }, [notifEnabling, maybeOpenLocationModal]);

  const handleSkipLocationModal = useCallback(() => {
    locPromptHandledForLaunch = true;
    setLocModalError("");
    setLocModalOpen(false);
  }, []);

  const handleUseGpsFromModal = useCallback(() => {
    if (!navigator.geolocation) {
      setLocModalError("GPS is not supported on this device.");
      return;
    }
    setLocModalError("");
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
          locPromptHandledForLaunch = true;
          setLocModalOpen(false);
          showToast(`Showing fresh fish near ${next.label}.`, { title: "GPS Location Set" });
        } catch (err) {
          setLocModalError(err.message || "Could not detect address. Please try again.");
        } finally {
          setGpsLoading(false);
        }
      },
      () => {
        setGpsLoading(false);
        setLocModalError("Location permission denied. Allow GPS in phone settings or tap Not Now.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, [showToast]);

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
      setProductsLoaded(true);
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

  // Open a specific product when a buyer taps a "New Product" app notification (?product=<id>)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const productId = params.get("product");
    if (!productId || !productsLoaded) return;

    const match = listings.find((item) => String(item.id) === String(productId));
    if (match) {
      setProductBackView("home");
      setSelectedQty(Number(match.min_order || 1));
      setProductPageListing(match);
      setActiveView("product");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setActiveView("home");
    }

    params.delete("product");
    const nextSearch = params.toString();
    navigate(`${location.pathname}${nextSearch ? `?${nextSearch}` : ""}`, { replace: true });
  }, [listings, location.pathname, location.search, navigate, productsLoaded, showToast, user]);

  const redirectToSignIn = useCallback(() => {
    navigate("/login", { state: { from: isCommunityMode ? "/community" : "/app" } });
  }, [isCommunityMode, navigate]);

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

  const addToCart = (item, customQty = null) => {
    if (!user || item.privacy_locked) {
      redirectToSignIn();
      return;
    }
    const minQty = Number(item.min_order || 1);
    const maxQty = Number(item.quantity || minQty);
    const addAmount =
      customQty != null && Number.isFinite(Number(customQty)) && Number(customQty) >= minQty
        ? Math.min(maxQty, Number(customQty))
        : minQty;
    setCart((prev) => {
      const existing = prev.find((c) => c.id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.id === item.id
            ? {
                ...c,
                qty: Math.min(maxQty, customQty != null ? addAmount : c.qty + 1),
                listing: item,
              }
            : c,
        );
      }
      return [...prev, { id: item.id, qty: addAmount, listing: item }];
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

  const startCartCheckout = () => {
    if (!user) {
      redirectToSignIn();
      return;
    }
    if (!cart.length) return;
    setCartOpen(false);
    setCheckoutItems(cart);
    setActiveView("checkout");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const startDirectCheckout = (item, qty = null) => {
    if (!user || item.privacy_locked) {
      redirectToSignIn();
      return;
    }
    setCartOpen(false);
    const minQty = Number(item.min_order || 1);
    const chosenQty = qty && qty >= minQty ? qty : minQty;
    setCheckoutItems([{ id: item.id, qty: chosenQty, listing: item }]);
    setActiveView("checkout");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const moveToWishlist = (id) => {
    setWishlistIds((prev) => (prev.includes(id) ? prev : [id, ...prev]));
    setCart((prev) => prev.filter((c) => c.id !== id));
    showToast("Item moved to Saved Items.", { title: "Saved for later", type: "info" });
  };

  const handleOrdersPlaced = (created, failed) => {
    const orderedIds = new Set(created.map((c) => c.listing?.id));
    setCart((prev) => prev.filter((c) => !orderedIds.has(c.id)));
    setCheckoutItems([]);
    setPlacedOrders(created);
    setFailedOrderItems(failed || []);
    setActiveView("confirmation");
    window.scrollTo({ top: 0, behavior: "smooth" });
    loadBuyerOrders();
    loadProducts();
    const first = created[0];
    const firstCode = first?.order?.order_code ? ` · ${first.order.order_code}` : "";
    const firstFish = first?.order?.fish_name || first?.listing?.fish_name || "fish";
    showToast(
      created.length === 1
        ? `Order confirmed for ${firstFish}! Opening WhatsApp with your order details.`
        : `${created.length} orders confirmed! Send details to each farm below.`,
      {
        title: `Order Placed${firstCode}`,
        notify: true,
        url: "/app?mode=app&tab=orders",
        tag: `kbtech-order-placed-${first?.order?.id || Date.now()}`,
        notifType: "order-placed",
        requireInteraction: true,
      },
    );

    // Automatically open WhatsApp 1st message for the first created order
    if (first?.order) {
      const msg = buildBuyerOrderMessage({ order: first.order });
      const waTarget =
        first.order.farm_whatsapp ||
        first.order.farm_phone ||
        first.listing?.farm?.whatsapp ||
        first.listing?.farm?.phone;
      const waUrl = buildWhatsAppHref(waTarget, msg);
      if (waUrl) {
        window.open(waUrl, "_blank", "noopener,noreferrer");
      }
    }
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

  const handlePullRefresh = useCallback(async () => {
    const tasks = [loadProducts()];
    if (user) tasks.push(loadBuyerOrders());
    await Promise.allSettled(tasks);
  }, [loadBuyerOrders, loadProducts, user]);

  return (
    <div className="flex min-h-dvh flex-col overscroll-y-contain bg-cream pb-16 text-ink md:pb-0">
      {/* ── Native Android/iOS-style Pull-to-Refresh Spinner under header ── */}
      <PullToRefresh
        disabled={
          activeView === "ask-ai" ||
          cartOpen ||
          notifModalOpen ||
          locModalOpen ||
          Boolean(selectedListing)
        }
        onRefresh={handlePullRefresh}
      />

      {/* ── Biblo-style blurred backdrop video loading overlay ── */}
      {!loaderUnmounted && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Connecting to KBTech Store"
          className={`fixed inset-0 z-[100] flex items-center justify-center bg-cream/45 px-5 backdrop-blur-md transition-opacity duration-300 ${
            initialReady ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        >
          <div className="w-full max-w-[340px] rounded-[28px] border border-ink/8 bg-white px-8 py-7 text-center shadow-[0_30px_90px_-24px_rgba(7,17,14,0.35)]">
            <div className="mx-auto flex size-32 items-center justify-center overflow-hidden rounded-2xl bg-white sm:size-36">
              <video
                src="/kbtech-loader.mp4"
                autoPlay
                loop
                muted
                playsInline
                preload="auto"
                aria-hidden="true"
                className="size-full object-contain"
              />
            </div>
            <p className="mt-3 text-xs font-medium tracking-wide text-ink/60">
              Connecting...
            </p>
          </div>
        </div>
      )}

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
          <Link
            to="/"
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
          </Link>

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

            {user ? (
              <div ref={accountMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((v) => !v)}
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-colors sm:px-3 sm:text-[13px] ${
                    accountMenuOpen
                      ? "bg-cream text-ink"
                      : "text-ink/85 hover:bg-cream hover:text-ink"
                  }`}
                >
                  <User className="size-4.5 shrink-0" aria-hidden="true" />
                  <span className="hidden max-w-[150px] truncate sm:inline">
                    {user.name || user.email?.split("@")[0] || "Account"}
                  </span>
                  <ChevronDown
                    className={`size-3.5 shrink-0 transition-transform duration-200 ${
                      accountMenuOpen ? "rotate-180 text-emerald" : "text-ink/55"
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {accountMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Account menu"
                    className="pop-in absolute right-0 top-full z-50 mt-2 w-48 overflow-hidden rounded-2xl border border-ink/10 bg-paper p-1.5 shadow-[0_18px_48px_-14px_rgba(7,17,14,0.28)]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setActiveView("account");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-ink transition-colors hover:bg-cream"
                    >
                      <User className="size-4 text-emerald" aria-hidden="true" />
                      My Account
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setActiveView("orders");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-ink transition-colors hover:bg-cream"
                    >
                      <Package className="size-4 text-emerald" aria-hidden="true" />
                      My Orders
                    </button>
                    <div className="my-1 border-t border-ink/8" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        signOut();
                        setActiveView("home");
                        showToast("Signed out successfully.", { title: "Account", type: "info" });
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
                    >
                      <LogOut className="size-4" aria-hidden="true" />
                      Logout
                    </button>
                  </div>
                )}
              </div>
            ) : (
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
            )}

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

      {/* ── Full-Width NFDP-Style Diamond Collage Hero Banner (Installed App / /app) ── */}
      {activeView === "home" && (
        <section
          aria-label="Featured fisheries showcase"
          className="relative w-full overflow-hidden bg-[#06243d] text-white"
        >
          {/* Full-bleed background photograph */}
          <img
            src={activeSlide.bgImage}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover object-center transition-all duration-700"
          />
          <div
            aria-hidden="true"
            className={`absolute inset-0 bg-gradient-to-r ${activeSlide.overlay} transition-all duration-700`}
          />

          <div className="relative mx-auto flex min-h-[275px] max-w-7xl flex-row items-center justify-between gap-2 px-9 pt-8 pb-14 min-[410px]:min-h-[295px] sm:min-h-[300px] sm:gap-6 sm:px-14 sm:py-10 md:min-h-[360px] lg:min-h-[420px] lg:gap-8 lg:px-16">
            {/* Left headline block — always left-aligned beside collage */}
            <div className="min-w-0 flex-1 text-left md:max-w-xl">
              <h1 className="text-[19px] leading-[1.1] font-bold tracking-tight text-[#fde047] drop-shadow-sm min-[410px]:text-[21px] sm:text-3xl md:text-4xl lg:text-[3.05rem]">
                {activeSlide.title}
              </h1>
              <p className="mt-2 text-[11.5px] leading-snug font-medium text-white/95 drop-shadow-sm min-[410px]:text-[12.5px] sm:mt-2.5 sm:text-base md:text-lg lg:text-xl">
                {activeSlide.subtitle}
              </p>
              <button
                type="button"
                onClick={() => handleCategorySelect(activeSlide.category)}
                className="mt-3.5 inline-flex h-8 items-center gap-1.5 rounded-full bg-mint px-3.5 text-[11px] font-bold text-ink shadow-lg transition-colors hover:bg-white sm:mt-5 sm:h-10 sm:gap-2 sm:px-5 sm:text-xs lg:h-11 lg:px-6 lg:text-sm"
              >
                {activeSlide.cta}
                <ChevronRight className="size-3.5 sm:size-4" aria-hidden="true" />
              </button>
            </div>

            {/* Right rotated diamond photo collage — always side-by-side on mobile & PC */}
            <div
              aria-hidden="true"
              className="relative h-[176px] w-[156px] shrink-0 min-[410px]:h-[190px] min-[410px]:w-[168px] sm:h-[225px] sm:w-[290px] md:h-[300px] md:w-[410px] lg:h-[340px] lg:w-[490px]"
            >
              {/* Large center-left diamond */}
              <div className="absolute top-1/2 left-2 size-[76px] -translate-y-1/2 rotate-45 overflow-hidden rounded-[14px] border-[3px] border-white/95 bg-white shadow-[0_16px_34px_-12px_rgba(0,0,0,0.65)] min-[410px]:size-[84px] sm:left-4 sm:size-36 sm:rounded-[22px] sm:border-[4px] md:left-6 md:size-48 md:rounded-[28px] md:border-[5px] lg:size-56">
                <img
                  src={activeSlide.diamonds[0]}
                  alt=""
                  className="h-[145%] w-[145%] max-w-none -translate-x-[15%] -translate-y-[15%] -rotate-45 object-cover"
                />
              </div>

              {/* Top-right diamond */}
              <div className="absolute top-3 right-2 size-[48px] rotate-45 overflow-hidden rounded-[10px] border-[2.5px] border-white/95 bg-white shadow-[0_12px_26px_-10px_rgba(0,0,0,0.6)] min-[410px]:size-[52px] sm:top-2 sm:right-7 sm:size-22 sm:rounded-[16px] sm:border-[3px] md:right-12 md:size-28 md:rounded-[20px] md:border-[4px] lg:size-34">
                <img
                  src={activeSlide.diamonds[1]}
                  alt=""
                  className="h-[145%] w-[145%] max-w-none -translate-x-[15%] -translate-y-[15%] -rotate-45 object-cover"
                />
              </div>

              {/* Bottom-right diamond */}
              <div className="absolute right-2 bottom-3 size-[50px] rotate-45 overflow-hidden rounded-[10px] border-[2.5px] border-white/95 bg-white shadow-[0_12px_26px_-10px_rgba(0,0,0,0.6)] min-[410px]:size-[54px] sm:right-5 sm:bottom-1 sm:size-24 sm:rounded-[18px] sm:border-[3px] md:right-8 md:size-30 md:rounded-[22px] md:border-[4px] lg:size-36">
                <img
                  src={activeSlide.diamonds[2]}
                  alt=""
                  className="h-[145%] w-[145%] max-w-none -translate-x-[15%] -translate-y-[15%] -rotate-45 object-cover"
                />
              </div>
            </div>
          </div>

          {/* Left / Right circular arrows */}
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() =>
              setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
            }
            className="absolute top-1/2 left-1 z-10 grid size-6.5 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-white backdrop-blur-xs transition-colors hover:bg-black/65 sm:left-4 sm:size-10"
          >
            <ChevronLeft className="size-4 sm:size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
            className="absolute top-1/2 right-1 z-10 grid size-6.5 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-white backdrop-blur-xs transition-colors hover:bg-black/65 sm:right-4 sm:size-10"
          >
            <ChevronRight className="size-4 sm:size-5" aria-hidden="true" />
          </button>

          {/* Bottom centered pill dots + Pause/Play button */}
          <div className="absolute inset-x-0 bottom-2.5 z-10 flex items-center justify-center gap-1.5 sm:bottom-4 sm:gap-2">
            <div className="flex items-center gap-1 rounded-full bg-black/40 px-2.5 py-1 backdrop-blur-xs sm:gap-1.5 sm:px-3 sm:py-1.5">
              {HERO_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Go to slide ${idx + 1}`}
                  onClick={() => setSlideIdx(idx)}
                  className={`h-1.5 rounded-full transition-all sm:h-2 ${
                    idx === slideIdx ? "w-4 bg-white sm:w-5" : "w-1.5 bg-white/45 hover:bg-white/75 sm:w-2"
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              aria-label={sliderPaused ? "Play slideshow" : "Pause slideshow"}
              onClick={() => setSliderPaused((p) => !p)}
              className="grid size-6.5 place-items-center rounded-full bg-black/40 text-white backdrop-blur-xs transition-colors hover:bg-black/65 sm:size-8"
            >
              {sliderPaused ? (
                <Play className="size-3 fill-current sm:size-3.5" aria-hidden="true" />
              ) : (
                <Pause className="size-3 sm:size-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </section>
      )}

      {/* ── Edge-to-Edge Explore Our Categories (green ambient shadow, silk ribbons & bokeh) ── */}
      {activeView === "home" && (
        <>
          <section
            ref={categoriesRef}
            className="relative w-full overflow-hidden border-b border-emerald/15 py-5 sm:py-7"
            style={{
              background:
                "linear-gradient(90deg, rgba(167,243,208,0.52) 0%, rgba(226,249,237,0.88) 18%, rgba(255,255,255,0.98) 50%, rgba(226,249,237,0.88) 82%, rgba(167,243,208,0.52) 100%)",
            }}
          >
            {/* Flowing curved green light-streak ribbons & soft bokeh dots */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              <div
                className="absolute -top-14 -left-16 h-60 w-72 rounded-full blur-3xl"
                style={{
                  background:
                    "radial-gradient(circle, rgba(16,185,129,0.34) 0%, rgba(110,231,183,0.18) 46%, rgba(255,255,255,0) 76%)",
                }}
              />
              <div
                className="absolute -right-16 -bottom-14 h-60 w-72 rounded-full blur-3xl"
                style={{
                  background:
                    "radial-gradient(circle, rgba(5,150,105,0.32) 0%, rgba(95,242,176,0.18) 48%, rgba(255,255,255,0) 76%)",
                }}
              />

              {/* Left diagonal green silk streaks + bokeh */}
              <svg
                viewBox="0 0 380 220"
                fill="none"
                preserveAspectRatio="none"
                className="absolute inset-y-0 left-0 h-full w-48 opacity-95 sm:w-80"
              >
                <defs>
                  <linearGradient id="kbCatRibbonL1" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#059669" stopOpacity="0.34" />
                    <stop offset="55%" stopColor="#34d399" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="kbCatRibbonL2" x1="0" y1="0.2" x2="1" y2="0.95">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.38" />
                    <stop offset="60%" stopColor="#6ee7b7" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                  </linearGradient>
                  <filter id="kbCatBlurL" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="4.5" />
                  </filter>
                </defs>
                <g filter="url(#kbCatBlurL)">
                  <path d="M-24 6 C 58 62, 118 118, 285 224 L 210 232 C 68 142, 14 82, -32 38 Z" fill="url(#kbCatRibbonL1)" />
                  <path d="M-28 84 C 46 122, 130 160, 315 228 L 190 234 C 52 178, 8 150, -38 124 Z" fill="url(#kbCatRibbonL2)" />
                  <path d="M16 -14 C 86 42, 155 96, 325 168 L 296 184 C 135 112, 66 60, -10 2 Z" fill="url(#kbCatRibbonL2)" opacity="0.72" />
                  <circle cx="48" cy="40" r="5.5" fill="#059669" fillOpacity="0.28" />
                  <circle cx="96" cy="22" r="4" fill="#10b981" fillOpacity="0.32" />
                  <circle cx="30" cy="116" r="6.5" fill="#047857" fillOpacity="0.22" />
                  <circle cx="116" cy="108" r="4.5" fill="#10b981" fillOpacity="0.26" />
                  <circle cx="70" cy="172" r="6" fill="#059669" fillOpacity="0.24" />
                  <circle cx="152" cy="64" r="3.5" fill="#34d399" fillOpacity="0.38" />
                  <circle cx="138" cy="188" r="5" fill="#059669" fillOpacity="0.22" />
                </g>
              </svg>

              {/* Right diagonal green silk streaks + bokeh (mirrored) */}
              <svg
                viewBox="0 0 380 220"
                fill="none"
                preserveAspectRatio="none"
                className="absolute inset-y-0 right-0 h-full w-48 -scale-x-100 opacity-95 sm:w-80"
              >
                <defs>
                  <linearGradient id="kbCatRibbonR1" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#059669" stopOpacity="0.32" />
                    <stop offset="55%" stopColor="#34d399" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="kbCatRibbonR2" x1="0" y1="0.2" x2="1" y2="0.95">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.36" />
                    <stop offset="60%" stopColor="#6ee7b7" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                  </linearGradient>
                  <filter id="kbCatBlurR" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="4.5" />
                  </filter>
                </defs>
                <g filter="url(#kbCatBlurR)">
                  <path d="M-24 6 C 58 62, 118 118, 285 224 L 210 232 C 68 142, 14 82, -32 38 Z" fill="url(#kbCatRibbonR1)" />
                  <path d="M-28 84 C 46 122, 130 160, 315 228 L 190 234 C 52 178, 8 150, -38 124 Z" fill="url(#kbCatRibbonR2)" />
                  <path d="M16 -14 C 86 42, 155 96, 325 168 L 296 184 C 135 112, 66 60, -10 2 Z" fill="url(#kbCatRibbonR2)" opacity="0.68" />
                  <circle cx="48" cy="48" r="5.5" fill="#059669" fillOpacity="0.26" />
                  <circle cx="102" cy="28" r="4" fill="#10b981" fillOpacity="0.30" />
                  <circle cx="36" cy="130" r="6.5" fill="#047857" fillOpacity="0.20" />
                  <circle cx="122" cy="114" r="4.5" fill="#10b981" fillOpacity="0.24" />
                  <circle cx="76" cy="176" r="6" fill="#059669" fillOpacity="0.22" />
                  <circle cx="158" cy="72" r="3.5" fill="#34d399" fillOpacity="0.34" />
                </g>
              </svg>
            </div>

            <div className="relative z-10 mx-auto max-w-7xl space-y-4 px-4 sm:px-6">
              <h2 className="text-center text-[22px] font-extrabold tracking-tight text-[#0b7a53] sm:text-[26px]">
                Explore Our Categories
              </h2>
              <div className="flex gap-4 overflow-x-auto px-1 pb-1.5 scroll-pl-1 [scrollbar-width:none] sm:gap-6 lg:justify-center [&::-webkit-scrollbar]:hidden">
                {!isCommunityMode && (
                  <>
                {/* Dedicated KBTech AI Assistant Button */}
                <button
                  type="button"
                  onClick={() => openAssistantPage()}
                  aria-label="Open Your KBTech Assistant"
                  className="group flex shrink-0 flex-col items-center gap-2"
                >
                  <span className="relative">
                    <span
                      className="grid size-[74px] place-items-center overflow-hidden rounded-full border-[3.5px] border-[#0e9f6e] bg-white p-2 transition-transform group-hover:scale-105 sm:size-[86px]"
                      style={{
                        boxShadow:
                          "0 0 0 2px rgba(16,185,129,0.22), inset 0 2px 5px rgba(11,122,83,0.16), 0 8px 18px -10px rgba(11,122,83,0.52)",
                      }}
                    >
                      <img
                        src="/kbtech-icon-192.png"
                        alt="KBTech AI Assistant"
                        className="size-full rounded-full object-cover"
                      />
                    </span>
                    <span className="absolute right-0 bottom-0 rounded-full border-2 border-white bg-ink px-1.5 py-0.5 text-[9px] leading-none font-bold text-mint shadow-sm">
                      AI
                    </span>
                  </span>
                  <span className="text-[13px] font-bold text-[#0b7a53]">Ask AI</span>
                </button>

                {/* Dedicated Farmer Community Button */}
                <Link
                  to="/community"
                  aria-label="Open Farmer Community"
                  className="group flex shrink-0 flex-col items-center gap-2"
                >
                  <span
                    className="grid size-[74px] place-items-center overflow-hidden rounded-full border-[3.5px] border-[#0e9f6e] bg-white p-2.5 transition-all group-hover:border-[#047857] sm:size-[86px]"
                    style={{
                      boxShadow:
                        "0 0 0 2px rgba(16,185,129,0.20), inset 0 2px 5px rgba(11,122,83,0.14), 0 8px 18px -10px rgba(11,122,83,0.48)",
                    }}
                  >
                    <Store
                      className="size-7 text-[#0b7a53] transition-transform group-hover:scale-105 sm:size-8"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="max-w-[96px] text-center text-[13px] leading-tight font-bold text-ink/85 group-hover:text-[#0b7a53]">
                    Farmer Community
                  </span>
                </Link>

                {/* Dedicated Farm Management Button */}
                <button
                  type="button"
                  onClick={() => openFarmService("overview")}
                  aria-label="Open Farm Management"
                  className="group flex shrink-0 flex-col items-center gap-2"
                >
                  <span
                    className="grid size-[74px] place-items-center overflow-hidden rounded-full border-[3.5px] border-[#0e9f6e] bg-white p-2.5 transition-all group-hover:border-[#047857] sm:size-[86px]"
                    style={{
                      boxShadow:
                        "0 0 0 2px rgba(16,185,129,0.20), inset 0 2px 5px rgba(11,122,83,0.14), 0 8px 18px -10px rgba(11,122,83,0.48)",
                    }}
                  >
                    <BarChart3
                      className="size-7 text-[#0b7a53] transition-transform group-hover:scale-105 sm:size-8"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="max-w-[96px] text-center text-[13px] leading-tight font-bold text-ink/85 group-hover:text-[#0b7a53]">
                    Farm Management
                  </span>
                </button>

                {/* Dedicated Feed Calculator Button */}
                <button
                  type="button"
                  onClick={openFeedCalculator}
                  aria-label="Open Feed Calculator"
                  className="group flex shrink-0 flex-col items-center gap-2"
                >
                  <span
                    className="grid size-[74px] place-items-center overflow-hidden rounded-full border-[3.5px] border-[#0e9f6e] bg-white p-2.5 transition-all group-hover:border-[#047857] sm:size-[86px]"
                    style={{
                      boxShadow:
                        "0 0 0 2px rgba(16,185,129,0.20), inset 0 2px 5px rgba(11,122,83,0.14), 0 8px 18px -10px rgba(11,122,83,0.48)",
                    }}
                  >
                    <Calculator
                      className="size-7 text-[#0b7a53] transition-transform group-hover:scale-105 sm:size-8"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="max-w-[96px] text-center text-[13px] leading-tight font-bold text-ink/85 group-hover:text-[#0b7a53]">
                    Feed Calculator
                  </span>
                </button>

                {/* Dedicated Product Portfolio Button */}
                <button
                  type="button"
                  onClick={() => handleCategorySelect("All")}
                  aria-label="Open Product Portfolio"
                  className="group flex shrink-0 flex-col items-center gap-2"
                >
                  <span
                    className="grid size-[74px] place-items-center overflow-hidden rounded-full border-[3.5px] border-[#0e9f6e] bg-white p-2.5 transition-all group-hover:border-[#047857] sm:size-[86px]"
                    style={{
                      boxShadow:
                        "0 0 0 2px rgba(16,185,129,0.20), inset 0 2px 5px rgba(11,122,83,0.14), 0 8px 18px -10px rgba(11,122,83,0.48)",
                    }}
                  >
                    <Package
                      className="size-7 text-[#0b7a53] transition-transform group-hover:scale-105 sm:size-8"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="max-w-[96px] text-center text-[13px] leading-tight font-bold text-ink/85 group-hover:text-[#0b7a53]">
                    Product Portfolio
                  </span>
                </button>
                  </>
                )}

                {isCommunityMode && APP_CATEGORIES.map((cat) => {
                  const active = category === cat.id;
                  const CatIcon = cat.icon;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleCategorySelect(cat.id)}
                      className="group flex shrink-0 flex-col items-center gap-2"
                    >
                      <span
                        className={`grid size-[74px] place-items-center overflow-hidden rounded-full border-[3.5px] bg-white p-2.5 transition-all sm:size-[86px] ${
                          active ? "border-[#047857]" : "border-[#0e9f6e] group-hover:border-[#047857]"
                        }`}
                        style={{
                          boxShadow: active
                            ? "0 0 0 3px rgba(11,122,83,0.28), inset 0 2px 6px rgba(11,122,83,0.18), 0 10px 20px -10px rgba(11,122,83,0.62)"
                            : "0 0 0 2px rgba(16,185,129,0.20), inset 0 2px 5px rgba(11,122,83,0.14), 0 8px 18px -10px rgba(11,122,83,0.48)",
                        }}
                      >
                        {cat.image ? (
                          <img
                            src={cat.image}
                            alt={cat.label}
                            className="size-full object-contain transition-transform group-hover:scale-105"
                          />
                        ) : (
                          <CatIcon
                            className={`size-7 transition-transform group-hover:scale-105 ${
                              active ? "text-[#0b7a53]" : "text-ink/75"
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <span
                        className={`text-[13px] font-bold ${
                          active ? "text-[#0b7a53]" : "text-ink/85"
                        }`}
                      >
                        {cat.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* ── Explore Our Services (Farm Management Season Tracker) ── */}
          {!isCommunityMode && (
            <ExploreServicesSection
              seasons={farmSeasons}
              onOpenService={openFarmService}
            />
          )}

          {/* ── Edge-to-Edge 2x2 Trust Badges strip (soft green tint) ── */}
          {isCommunityMode && (
            <section className="w-full border-b border-emerald/10 bg-[#eef8f2]">
              <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-4 gap-y-5 px-4 py-6 sm:px-6 lg:grid-cols-4 lg:gap-6">
                {TRUST_FEATURES.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div key={feat.title} className="flex items-start gap-3 sm:items-center">
                      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#d6f0e2] text-[#0b7a53]">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold leading-tight text-ink sm:text-sm">
                          {feat.title}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-ink/60 sm:text-xs">
                          {feat.subtitle}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* ── MAIN CONTENT ──────────────────────────────────────── */}
      <main
        className={
          activeView === "home" && !isCommunityMode && !appliedQuery
            ? "w-full flex-1"
            : "mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 pt-6 pb-12 sm:px-6 sm:pt-8"
        }
      >
        {activeView === "product" && productPageListing ? (
          <FishProductPage
            listing={productPageListing}
            allListings={listings}
            user={user}
            isSaved={wishlistIds.includes(productPageListing.id)}
            initialQuantity={selectedQty}
            backLabel={
              productBackView === "ask-ai"
                ? "Back to Assistant"
                : productBackView === "wishlist"
                  ? "Saved Items"
                  : "All Fish"
            }
            onBack={() => {
              if (window.history.length > 1 && window.history.state?.kbtechView === "product") {
                window.history.back();
              } else {
                setActiveView(productBackView || "home");
                if (productBackView !== "ask-ai") {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }
            }}
            onToggleWishlist={toggleWishlist}
            onAddToCart={addToCart}
            onSelectProduct={(nextItem) => openProductPage(nextItem, "home")}
            onRequireSignIn={redirectToSignIn}
            onAskAiAboutProduct={(prompt) => openAssistantPage(prompt)}
            onOrderSuccess={(order) => {
              const code = order?.order_code ? ` · ${order.order_code}` : "";
              showToast(
                `Order confirmed for ${productPageListing.fish_name}! Track it in My Orders.`,
                {
                  title: `Order Placed${code}`,
                  notify: true,
                  url: "/app?mode=app&tab=orders",
                  tag: `kbtech-order-placed-${order?.id || Date.now()}`,
                  notifType: "order-placed",
                  requireInteraction: true,
                },
              );
              removeFromCart(productPageListing.id);
              loadBuyerOrders();
              loadProducts();
            }}
            onOpenCart={() => setCartOpen(true)}
            cartCount={cartCount}
            onNotify={showToast}
          />
        ) : activeView === "farm-services" ? (
          <FarmSeasonWorkspace
            seasons={farmSeasons}
            onChangeSeasons={handleChangeFarmSeasons}
            initialTab={farmServiceTab}
            onBack={() => {
              if (window.history.length > 1 && window.history.state?.kbtechView === "farm-services") {
                window.history.back();
              } else {
                setActiveView("home");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
            onNotify={showToast}
          />
        ) : activeView === "feed-calculator" ? (
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
            <FeedCalculationPage
              backLabel="Back to Home"
              onBack={() => {
                if (
                  window.history.length > 1 &&
                  window.history.state?.kbtechView === "feed-calculator"
                ) {
                  window.history.back();
                } else {
                  setActiveView("home");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
            />
          </div>
        ) : activeView === "cart" ? (
          <ShopCartView
            cart={cart}
            subtotal={cartSubtotal}
            onBack={() => {
              setActiveView("home");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onUpdateQty={updateCartQty}
            onRemove={removeFromCart}
            onMoveToWishlist={moveToWishlist}
            onProceedToCheckout={startCartCheckout}
          />
        ) : activeView === "checkout" ? (
          <ShopCheckoutView
            items={checkoutItems.length ? checkoutItems : cart}
            user={user}
            buyerLoc={buyerLoc}
            onBack={() => {
              setActiveView("cart");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onRequireSignIn={redirectToSignIn}
            onOrdersPlaced={handleOrdersPlaced}
          />
        ) : activeView === "confirmation" ? (
          <ShopOrderConfirmView
            placedOrders={placedOrders}
            failedItems={failedOrderItems}
            onTrackOrders={() => {
              setActiveView("orders");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onContinueShopping={() => {
              setActiveView("home");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : activeView === "orders" ? (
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
                    onClick={toggleAppNotifications}
                    className="inline-flex h-10 w-full items-center justify-between rounded-xl border border-ink/12 bg-cream/60 px-3.5 text-xs font-semibold text-ink hover:border-emerald"
                  >
                    <span className="inline-flex items-center gap-2">
                      {notificationsEnabled ? (
                        <Bell className="size-3.5 text-emerald" />
                      ) : (
                        <BellOff className="size-3.5 text-ink/45" />
                      )}
                      App Notifications
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        notificationsEnabled
                          ? "bg-emerald/15 text-emerald"
                          : notificationPermission === "denied"
                            ? "bg-red-50 text-red-600"
                            : "bg-ink/10 text-ink/60"
                      }`}
                    >
                      {notificationsEnabled
                        ? "ON"
                        : notificationPermission === "denied"
                          ? "Blocked"
                          : notificationPermission === "unsupported"
                            ? "N/A"
                            : "Turn On"}
                    </span>
                  </button>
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
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-ink/10 bg-cream/55 px-4 py-3">
                    <button
                      type="button"
                      onClick={toggleAppNotifications}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left font-semibold text-ink hover:text-emerald"
                    >
                      {notificationsEnabled ? (
                        <Bell className="size-4 shrink-0 text-emerald" />
                      ) : (
                        <BellOff className="size-4 shrink-0 text-ink/45" />
                      )}
                      <span className="truncate">
                        App Notifications{" "}
                        <span
                          className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                            notificationsEnabled
                              ? backgroundPushActive
                                ? "bg-emerald/15 text-emerald"
                                : "bg-amber/20 text-amber-900"
                              : notificationPermission === "denied"
                                ? "bg-red-50 text-red-600"
                                : "bg-ink/10 text-ink/60"
                          }`}
                        >
                          {notificationsEnabled
                            ? backgroundPushActive
                              ? "ON · Background"
                              : "ON · App Open"
                            : notificationPermission === "denied"
                              ? "Blocked"
                              : notificationPermission === "unsupported"
                                ? "N/A"
                                : "OFF"}
                        </span>
                      </span>
                    </button>
                    {notificationPermission !== "unsupported" && (
                      <button
                        type="button"
                        onClick={sendTestNotification}
                        className="shrink-0 rounded-full border border-emerald/30 bg-white px-2.5 py-1 text-[10px] font-bold text-emerald hover:bg-emerald hover:text-cream"
                      >
                        Test
                      </button>
                    )}
                  </div>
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
        ) : isCommunityMode || activeView === "wishlist" || appliedQuery ? (
          <>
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
                      className="h-9 rounded-full border border-ink/15 bg-paper px-3.5 py-0 text-xs leading-normal font-semibold text-ink outline-none focus:border-emerald"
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
                            onClick={() => openProductPage(item)}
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
                          <button
                            type="button"
                            onClick={() => openProductPage(item)}
                            className="text-left"
                          >
                            <p className="text-[10px] font-bold tracking-wider text-emerald uppercase">
                              {item.category}
                            </p>
                            <h3 className="mt-0.5 truncate text-sm font-bold text-ink group-hover:text-emerald sm:text-[15px]">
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
                          </button>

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
                              onClick={() => startDirectCheckout(item)}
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
        ) : null}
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
                      onClick={() => openAssistantPage()}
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
                        openProductPage(entry.listing, "home", entry.qty);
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
              <div className="space-y-2.5 border-t border-ink/10 bg-cream/60 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-ink/70">Estimated Subtotal</span>
                  <span className="text-lg font-bold text-emerald">{formatINR(cartSubtotal)}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      setActiveView("cart");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="h-10 rounded-xl border border-ink/15 bg-paper text-xs font-bold text-ink transition-colors hover:border-emerald hover:text-emerald"
                  >
                    View Full Cart
                  </button>
                  <button
                    type="button"
                    onClick={startCartCheckout}
                    className="h-10 rounded-xl bg-ink text-xs font-bold text-mint transition-colors hover:bg-emerald hover:text-cream"
                  >
                    Checkout
                  </button>
                </div>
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

      {/* Full-Screen ChatGPT-Style Your KBTech Assistant Page */}
      {activeView === "ask-ai" && (
        <KBTechAssistantPage
          user={user}
          buyerLoc={buyerLoc}
          listings={listings}
          initialPrompt={aiInitialPrompt}
          onClearInitialPrompt={() => setAiInitialPrompt("")}
          onBack={() => {
            setActiveView("home");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onOpenProduct={(item) => openProductPage(item, "ask-ai")}
          onOpenFarmServices={(tabId) => openFarmService(tabId)}
          onRequireSignIn={redirectToSignIn}
          onNotify={showToast}
        />
      )}

      {/* Notification Permission Popup Card (Step 1 on app open) */}
      <NotificationPermissionModal
        open={notifModalOpen}
        permission={notificationPermission}
        enabling={notifEnabling}
        isIos={isIos}
        onEnable={handleEnableNotificationsFromModal}
        onDisable={handleDisableNotificationsFromModal}
        onClose={handleDismissNotificationsModal}
      />

      {/* GPS Location Permission Popup Card (Step 2, right after Notification card) */}
      <LocationPermissionModal
        open={locModalOpen}
        detecting={gpsLoading}
        error={locModalError}
        onUseGps={handleUseGpsFromModal}
        onSkip={handleSkipLocationModal}
      />

      {/* Product Detail & Checkout Modal (includes auto WhatsApp 1st message + SMS + Call) */}
      {selectedListing && user && !selectedListing.privacy_locked && (
        <ListingDetailModal
          listing={selectedListing}
          initialQuantity={selectedQty}
          onClose={() => {
            setSelectedListing(null);
            setSelectedQty(null);
          }}
          onOrderSuccess={(order) => {
            const code = order?.order_code ? ` · ${order.order_code}` : "";
            showToast(
              `Order confirmed for ${selectedListing.fish_name}! Track it in My Orders.`,
              {
                title: `Order Placed${code}`,
                notify: true,
                url: "/app?mode=app&tab=orders",
                tag: `kbtech-order-placed-${order?.id || Date.now()}`,
                notifType: "order-placed",
                requireInteraction: true,
              },
            );
            removeFromCart(selectedListing.id);
            loadBuyerOrders();
            loadProducts();
          }}
        />
      )}
    </div>
  );
}
