import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronUp,
  Home,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Sprout,
  Store,
  X,
} from "lucide-react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { LogoMark } from "../components/Logo.jsx";
import WeatherActivityView from "../components/dashboard/WeatherActivityView.jsx";
import VoiceAssistantView from "../components/dashboard/VoiceAssistantView.jsx";
import SellerDashboardView from "../components/dashboard/SellerDashboardView.jsx";
import FarmManagementView from "../components/dashboard/FarmManagementView.jsx";
import FeedCalculationPage from "../components/dashboard/farm/FeedCalculationPage.jsx";
import FishManagementPage from "../components/dashboard/farm/FishManagementPage.jsx";
import PondHealthPage from "../components/dashboard/farm/PondHealthPage.jsx";
import FishHealthPage from "../components/dashboard/farm/FishHealthPage.jsx";
import { FARM_ROUTES } from "../components/dashboard/farm/farmShared.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import {
  askVoiceAssistant,
  clearVoiceHistory,
  createActivity,
  deleteActivity,
  deleteVoiceSession,
  fetchVoiceHistory,
  fetchVoiceSession,
  fetchWeather,
  listActivities,
  updateActivity,
} from "../services/dashboard.js";

function localTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function Workspace() {
  const { user, signOut } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const normalizedPath = location.pathname.replace(/\/+$/, "");
  const farmSubPage =
    normalizedPath.endsWith("/weather-tasks")
      ? "weather"
      : normalizedPath.endsWith("/feed-calculation")
        ? "feed"
        : normalizedPath.endsWith("/fish-management")
          ? "fish"
          : normalizedPath.endsWith("/pond-health")
            ? "pond"
            : normalizedPath.endsWith("/fish-health")
              ? "health"
              : normalizedPath.endsWith("/fish-doctor")
                ? "doctor"
                : normalizedPath.endsWith("/sales-tracking")
                  ? "sales"
                  : "overview";

  const [weather, setWeather] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState("");
  const [weatherOrigin, setWeatherOrigin] = useState("");

  const [activities, setActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activitiesError, setActivitiesError] = useState("");

  const [voiceHistory, setVoiceHistory] = useState([]);

  const todayStr = localTodayStr();
  const farmerName = user?.name || user?.full_name || user?.email?.split("@")[0] || "Farmer";
  const initials = farmerName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "KB";

  const loadWeather = useCallback(async (opts = { city: "Kolkata" }, originLabel = "") => {
    setWeatherLoading(true);
    setWeatherError("");
    try {
      const data = await fetchWeather(opts);
      setWeather(data);
      if (originLabel) setWeatherOrigin(originLabel);
      else if (opts?.lat != null && opts?.lon != null) setWeatherOrigin("Live GPS");
      else setWeatherOrigin("");
    } catch (err) {
      setWeatherError(err.message || "Unable to fetch live weather.");
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  const loadDefaultOrSavedWeather = useCallback(() => {
    const loc = user?.location;
    if (loc?.lat != null && loc?.lon != null) {
      loadWeather({ lat: loc.lat, lon: loc.lon }, "Saved location");
      return;
    }
    const query = [loc?.city, loc?.district, loc?.area, loc?.state].find(Boolean);
    if (query) {
      loadWeather({ city: query }, "Saved location");
      return;
    }
    loadWeather({ city: "Kolkata" }, "Default");
  }, [loadWeather, user?.location]);

  const handleUnauthorized = useCallback(
    (err) => {
      if (err?.status === 401) {
        signOut();
        navigate("/login", { replace: true, state: { from: location.pathname } });
        return true;
      }
      return false;
    },
    [location.pathname, navigate, signOut],
  );

  const loadActivities = useCallback(async () => {
    if (!user) return;
    setActivitiesLoading(true);
    setActivitiesError("");
    try {
      const items = await listActivities(todayStr);
      setActivities(items);
    } catch (err) {
      if (handleUnauthorized(err)) return;
      setActivitiesError(err.message || "Unable to load activities.");
    } finally {
      setActivitiesLoading(false);
    }
  }, [handleUnauthorized, todayStr, user]);

  const refreshVoiceHistory = useCallback(async () => {
    if (!user) return;
    try {
      const items = await fetchVoiceHistory({ limit: 30 });
      setVoiceHistory(items);
    } catch (err) {
      handleUnauthorized(err);
    }
  }, [handleUnauthorized, user]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onPointerDown = (e) => {
      if (!e.target.closest("[data-profile-menu]")) setProfileMenuOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setProfileMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    if (!user) return;
    loadActivities();
    refreshVoiceHistory();

    let cancelled = false;
    const fallbackToSaved = () => {
      if (!cancelled) loadDefaultOrSavedWeather();
    };

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      setWeatherLoading(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (cancelled) return;
          loadWeather(
            { lat: pos.coords.latitude, lon: pos.coords.longitude },
            "Live GPS",
          );
        },
        fallbackToSaved,
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 300000 },
      );
    } else {
      fallbackToSaved();
    }

    return () => {
      cancelled = true;
    };
    // Run automatically when entering dashboard / switching signed-in user
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  const handleAddActivity = async (payload) => {
    setActivitiesError("");
    try {
      const created = await createActivity(payload);
      setActivities((prev) => [created, ...prev]);
    } catch (err) {
      setActivitiesError(err.message || "Could not add activity.");
    }
  };

  const handleToggleActivity = async (item) => {
    setActivitiesError("");
    try {
      const updated = await updateActivity(item.id, { completed: !item.completed });
      setActivities((prev) => prev.map((a) => (a.id === item.id ? updated : a)));
    } catch (err) {
      setActivitiesError(err.message || "Could not update activity.");
    }
  };

  const handleDeleteActivity = async (id) => {
    setActivitiesError("");
    try {
      await deleteActivity(id);
      setActivities((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setActivitiesError(err.message || "Could not delete activity.");
    }
  };

  const handleClearVoiceHistory = async () => {
    try {
      await clearVoiceHistory();
      setVoiceHistory([]);
    } catch {
      // Ignore clear error
    }
  };

  const handleLoadVoiceSession = useCallback(
    async (sessionId) => {
      try {
        return await fetchVoiceSession(sessionId);
      } catch (err) {
        handleUnauthorized(err);
        throw err;
      }
    },
    [handleUnauthorized],
  );

  const handleDeleteVoiceSession = useCallback(
    async (sessionId) => {
      try {
        await deleteVoiceSession(sessionId);
        setVoiceHistory((prev) => prev.filter((item) => (item.session_id || item.id) !== sessionId));
      } catch (err) {
        handleUnauthorized(err);
      }
    },
    [handleUnauthorized],
  );

  const handleAskVoice = useCallback(
    async (payload) => {
      try {
        return await askVoiceAssistant(payload);
      } catch (err) {
        handleUnauthorized(err);
        throw err;
      }
    },
    [handleUnauthorized],
  );

  const onSignOut = () => {
    signOut();
    navigate("/login", { replace: true });
  };

  const navItems = [
    {
      id: "farm",
      label: "Farm Management",
      sublabel: "All tools & pond operations",
      icon: Sprout,
    },
  ];

  const selectTab = () => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    if (normalizedPath !== FARM_ROUTES.overview) navigate(FARM_ROUTES.overview);
  };

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-ink p-5 text-cream">
      <div>
        {/* Brand */}
        <Link to="/" className="flex items-center gap-3 rounded-2xl p-1 transition-opacity hover:opacity-90">
          <LogoMark className="size-10 shrink-0 rounded-xl border border-cream/15 bg-cream p-0.5" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-cream">{t("dash.title")}</p>
            <p className="truncate text-[11px] font-medium text-mint">
              Kanan Biotech Pvt. Ltd.
            </p>
          </div>
        </Link>

        {/* Navigation */}
        <p className="mt-8 mb-2.5 px-2 text-xs font-medium text-cream/45">
          {t("dash.workspace")}
        </p>
        <nav aria-label="Dashboard navigation" className="space-y-1.5">
          {navItems.map((item) => {
            const active = true;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left transition-all ${
                  active
                    ? "bg-mint text-ink shadow-[0_12px_30px_-14px_rgba(95,242,176,0.7)]"
                    : "text-cream/75 hover:bg-cream/8 hover:text-cream"
                }`}
              >
                <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-white p-0.5 shadow-xs">
                  <img
                    src="/farm-management-logo.png"
                    alt="Farm Management"
                    className="size-full rounded-lg object-contain"
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{item.label}</span>
                  <span className={`block truncate text-[11px] ${active ? "text-ink/70" : "text-cream/45"}`}>
                    {item.sublabel}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Profile Card with Expandable Account Menu */}
      <div data-profile-menu className="relative border-t border-cream/10 pt-4">
        {profileMenuOpen && (
          <div
            role="menu"
            aria-label="Account options"
            className="pop-in absolute right-0 bottom-full left-0 mb-2 space-y-1 rounded-2xl border border-cream/15 bg-ink-2 p-2 shadow-[0_18px_48px_-12px_rgba(0,0,0,0.65)]"
          >
            <Link
              to="/setup-location"
              role="menuitem"
              onClick={() => {
                setProfileMenuOpen(false);
                setMobileMenuOpen(false);
              }}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium text-cream/85 transition-colors hover:bg-cream/10 hover:text-cream"
            >
              <MapPin className="size-4 text-mint" /> {t("dash.farmLocation")}
            </Link>
            <Link
              to="/community"
              role="menuitem"
              onClick={() => {
                setProfileMenuOpen(false);
                setMobileMenuOpen(false);
              }}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium text-cream/85 transition-colors hover:bg-cream/10 hover:text-cream"
            >
              <Store className="size-4 text-mint" /> Farmer Community
            </Link>
            <Link
              to="/"
              role="menuitem"
              onClick={() => {
                setProfileMenuOpen(false);
                setMobileMenuOpen(false);
              }}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium text-cream/85 transition-colors hover:bg-cream/10 hover:text-cream"
            >
              <Home className="size-4 text-mint" /> {t("dash.backWebsite")}
            </Link>
            <Link
              to="/contact"
              role="menuitem"
              onClick={() => {
                setProfileMenuOpen(false);
                setMobileMenuOpen(false);
              }}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium text-cream/85 transition-colors hover:bg-cream/10 hover:text-cream"
            >
              <Mail className="size-4 text-mint" /> {t("dash.contactExperts")}
            </Link>
            <div className="my-1 border-t border-cream/10" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setProfileMenuOpen(false);
                onSignOut();
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/15 hover:text-red-200"
            >
              <LogOut className="size-4" /> {t("dash.signOut")}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setProfileMenuOpen((open) => !open)}
          aria-expanded={profileMenuOpen}
          aria-haspopup="menu"
          className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${
            profileMenuOpen
              ? "border-mint/40 bg-ink-2"
              : "border-cream/10 bg-ink-2 hover:border-cream/25"
          }`}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-mint text-sm font-bold text-ink">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-cream">{farmerName}</p>
            <p className="truncate text-[11px] text-cream/50">{user.email || "Registered Farmer"}</p>
          </div>
          <ChevronUp
            className={`size-4 shrink-0 text-cream/50 transition-transform duration-200 ${
              profileMenuOpen ? "rotate-180 text-mint" : ""
            }`}
            aria-hidden="true"
          />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-cream text-ink">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-[276px] shrink-0 border-r border-ink/10 lg:sticky lg:top-0 lg:block lg:h-dvh">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[70] flex lg:hidden">
          <div className="relative h-full w-[280px] max-w-[82vw] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close sidebar"
              className="absolute top-4 right-4 z-10 grid size-9 place-items-center rounded-xl bg-cream/10 text-cream"
            >
              <X className="size-5" />
            </button>
            {SidebarContent}
          </div>
          <button
            type="button"
            aria-label="Dismiss sidebar"
            className="flex-1 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-ink/10 bg-ink px-4 py-3 text-cream lg:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="grid size-9 place-items-center rounded-xl bg-cream/10 text-mint"
            >
              <Menu className="size-5" />
            </button>
            <span className="text-sm font-bold tracking-tight">
              {farmSubPage === "weather"
                ? t("dash.weatherTasks")
                : farmSubPage === "feed"
                  ? "Feed Calculation"
                  : farmSubPage === "fish"
                    ? "Fish Management"
                    : farmSubPage === "pond"
                      ? "Pond Health Analysis"
                      : farmSubPage === "health"
                        ? "Fish Health Analysis"
                        : farmSubPage === "doctor"
                          ? t("dash.fishDoctor")
                          : farmSubPage === "sales"
                            ? "Sales & Tracking"
                            : "Farm Management"}
            </span>
          </div>
          {farmSubPage !== "overview" && (
            <button
              type="button"
              onClick={selectTab}
              className="inline-flex items-center gap-1.5 rounded-full bg-mint px-3 py-1.5 text-xs font-semibold text-ink"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              All Tools
            </button>
          )}
        </div>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-9">
          {farmSubPage === "weather" ? (
            <div className="space-y-5">
              <Link
                to={FARM_ROUTES.overview}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald transition-colors hover:text-ink"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Back to Farm Management
              </Link>
              <WeatherActivityView
                farmerName={farmerName}
                weather={weather}
                weatherLoading={weatherLoading}
                weatherError={weatherError}
                weatherOrigin={weatherOrigin}
                onLoadWeather={loadWeather}
                activities={activities}
                activitiesLoading={activitiesLoading}
                activitiesError={activitiesError}
                onAddActivity={handleAddActivity}
                onToggleActivity={handleToggleActivity}
                onDeleteActivity={handleDeleteActivity}
                onOpenVoice={() => navigate(FARM_ROUTES.doctor)}
                todayStr={todayStr}
              />
            </div>
          ) : farmSubPage === "feed" ? (
            <FeedCalculationPage weather={weather} />
          ) : farmSubPage === "fish" ? (
            <FishManagementPage userId={user?.id} />
          ) : farmSubPage === "pond" ? (
            <PondHealthPage weather={weather} />
          ) : farmSubPage === "health" ? (
            <FishHealthPage onOpenVoice={() => navigate(FARM_ROUTES.doctor)} />
          ) : farmSubPage === "doctor" ? (
            <div className="space-y-5">
              <Link
                to={FARM_ROUTES.overview}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald transition-colors hover:text-ink"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Back to Farm Management
              </Link>
              <VoiceAssistantView
                farmerName={farmerName}
                weather={weather}
                activities={activities}
                voiceHistory={voiceHistory}
                onAskVoice={handleAskVoice}
                onLoadSession={handleLoadVoiceSession}
                onDeleteSession={handleDeleteVoiceSession}
                onRefreshHistory={refreshVoiceHistory}
                onClearHistory={handleClearVoiceHistory}
              />
            </div>
          ) : farmSubPage === "sales" ? (
            <div className="space-y-5">
              <Link
                to={FARM_ROUTES.overview}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald transition-colors hover:text-ink"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Back to Farm Management
              </Link>
              <SellerDashboardView user={user} onUnauthorized={handleUnauthorized} />
            </div>
          ) : (
            <FarmManagementView />
          )}
        </main>
      </div>
    </div>
  );
}
