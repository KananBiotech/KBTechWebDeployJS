import { useCallback, useState } from "react";
import { useLanguage } from "../../context/LanguageContext.jsx";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  CloudSun,
  Compass,
  Droplets,
  Eye,
  Gauge,
  LocateFixed,
  Plus,
  RefreshCw,
  Search,
  Stethoscope,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Trash2,
  Wind,
} from "lucide-react";

const CATEGORIES = [
  "Water Quality",
  "Feeding",
  "Aeration",
  "Health Check",
  "Treatment",
  "Harvest",
  "General",
];

const STARTER_TEMPLATES = [
  { title: "Check morning DO & pH levels", category: "Water Quality", scheduled_time: "06:30", priority: "high" },
  { title: "Run pond aerator (2 hours)", category: "Aeration", scheduled_time: "04:30", priority: "high" },
  { title: "Morning feeding round", category: "Feeding", scheduled_time: "08:00", priority: "normal" },
  { title: "Apply agricultural lime / probiotic", category: "Treatment", scheduled_time: "10:30", priority: "normal" },
  { title: "Evening feed & mortality check", category: "Health Check", scheduled_time: "17:00", priority: "normal" },
];

function WeatherIcon({ condition = "", className = "size-8" }) {
  const c = condition.toLowerCase();
  if (c.includes("thunder") || c.includes("storm")) return <CloudLightning className={className} />;
  if (c.includes("rain") || c.includes("shower")) return <CloudRain className={className} />;
  if (c.includes("drizzle")) return <CloudDrizzle className={className} />;
  if (c.includes("partly") || c.includes("mainly")) return <CloudSun className={className} />;
  if (c.includes("cloud") || c.includes("overcast") || c.includes("fog")) return <Cloud className={className} />;
  return <Sun className={className} />;
}

function formatShortTime(value) {
  if (!value) return "--:--";
  try {
    const dt = new Date(value);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }
  } catch {
    // Fallback below
  }
  const match = String(value).match(/(\d{2}:\d{2})/);
  return match ? match[1] : String(value);
}

function formatForecastLabel(value) {
  if (!value) return "--";
  const parts = String(value).split(/[ T]/);
  return parts[1] ? parts[1].slice(0, 5) : value;
}

export default function WeatherActivityView({
  farmerName,
  weather,
  weatherLoading,
  weatherError,
  weatherOrigin,
  onLoadWeather,
  activities,
  activitiesLoading,
  activitiesError,
  onAddActivity,
  onToggleActivity,
  onDeleteActivity,
  onOpenVoice,
  todayStr,
}) {
  const { t } = useLanguage();
  const [cityInput, setCityInput] = useState("");
  const [locating, setLocating] = useState(false);

  const [formTitle, setFormTitle] = useState("");
  const [formCategory, setFormCategory] = useState(CATEGORIES[0]);
  const [formTime, setFormTime] = useState("08:00");
  const [formPriority, setFormPriority] = useState("normal");
  const [submitting, setSubmitting] = useState(false);
  const [filter, setFilter] = useState("all");

  const completedCount = activities.filter((a) => a.completed).length;
  const progressPct = activities.length ? Math.round((completedCount / activities.length) * 100) : 0;

  const filteredActivities = activities.filter((a) => {
    if (filter === "pending") return !a.completed;
    if (filter === "done") return a.completed;
    return true;
  });

  const handleCitySearch = (e) => {
    e.preventDefault();
    const cleaned = cityInput.trim();
    if (!cleaned) return;
    onLoadWeather({ city: cleaned });
  };

  const handleGPS = useCallback(() => {
    if (!navigator.geolocation) {
      onLoadWeather({ city: "Kolkata" });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onLoadWeather({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      },
      () => {
        setLocating(false);
      },
      { timeout: 8000 },
    );
  }, [onLoadWeather]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const title = formTitle.trim();
    if (!title || submitting) return;
    setSubmitting(true);
    try {
      await onAddActivity({
        title,
        category: formCategory,
        scheduled_time: formTime,
        priority: formPriority,
        date: todayStr,
      });
      setFormTitle("");
    } finally {
      setSubmitting(false);
    }
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? t("wx.morning") : hour < 17 ? t("wx.afternoon") : t("wx.evening");

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <header>
        <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          <img
            src="/weather-tasks-logo.png"
            alt="Weather & Tasks logo"
            className="size-10 shrink-0 rounded-xl border border-ink/10 bg-white object-contain p-1 shadow-xs"
          />
          <span>
            {greeting}, <span className="text-emerald">{farmerName}</span>
          </span>
        </h1>
      </header>

      {/* Location Bar */}
      <div className="rounded-[22px] border border-ink/10 bg-paper p-4 shadow-sm">
        <form onSubmit={handleCitySearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink/40" />
            <input
              type="text"
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder={t("wx.searchPlaceholder")}
              className="h-10 w-full rounded-xl border border-ink/12 bg-white pr-4 pl-10 text-sm text-ink outline-none placeholder:text-ink/40 focus:border-emerald"
            />
          </div>
          <button
            type="submit"
            disabled={weatherLoading}
            className="h-10 rounded-xl bg-emerald px-4 text-sm font-semibold text-cream transition-colors hover:bg-ink disabled:opacity-50"
          >
            {t("wx.search")}
          </button>
          <button
            type="button"
            onClick={handleGPS}
            disabled={locating || weatherLoading}
            title="Use my live GPS location"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-ink/15 bg-white px-3.5 text-sm font-medium text-ink/80 transition-colors hover:border-emerald hover:text-emerald disabled:opacity-50"
          >
            <LocateFixed className="size-4" />
            <span className="hidden sm:inline">{locating ? t("wx.locating") : t("wx.gps")}</span>
          </button>
          <button
            type="button"
            onClick={() => onLoadWeather({ city: weather?.location?.split(",")[0] || "Kolkata" })}
            disabled={weatherLoading}
            title="Refresh live weather"
            className="grid size-10 shrink-0 place-items-center rounded-xl border border-ink/15 bg-white text-ink/70 transition-colors hover:border-emerald hover:text-emerald disabled:opacity-50"
          >
            <RefreshCw className={`size-4 ${weatherLoading ? "animate-spin" : ""}`} />
          </button>
        </form>
      </div>

      {/* Live Weather Card + Pond Advisories */}
      {weatherError && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
          {weatherError}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-12">
        {/* Hero Live Weather Card */}
        <article className="relative overflow-hidden rounded-2xl bg-ink p-6 text-cream sm:p-8 xl:col-span-7">

          <div className="relative flex h-full flex-col justify-between gap-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-mint/25 bg-mint/10 px-3 py-1 text-[11px] font-medium text-mint">
                  <span className="relative size-2">
                    <span className="pulse-ring absolute inset-0 rounded-full bg-mint" />
                    <span className="relative block size-2 rounded-full bg-mint" />
                  </span>
                  {weatherOrigin || weather?.source || "Live Weather"}
                </div>
                <h2 className="mt-3 flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
                  <Compass className="size-5 text-mint" />
                  {weather?.location || "Loading location..."}
                </h2>
                <p className="mt-1 text-sm text-cream/65">
                  {weather?.condition || "Fetching current atmospheric conditions..."}
                </p>
              </div>
              <div className="grid size-16 shrink-0 place-items-center rounded-2xl border border-cream/20 bg-white/95 p-1.5 shadow-sm">
                <img
                  src="/weather-tasks-logo.png"
                  alt={weather?.condition || "Live Weather"}
                  className="size-full object-contain"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
              <div className="text-[clamp(3.25rem,8vw,5rem)] leading-none font-bold tracking-[-0.05em] text-mint">
                {weather ? `${Math.round(weather.temperature_c)}°` : "--°"}
                <span className="ml-1 text-2xl font-normal text-cream/60">C</span>
              </div>
              <div className="space-y-1 pb-1.5 text-sm text-cream/70">
                <p className="flex items-center gap-2">
                  <Thermometer className="size-4 text-mint" />
                  Feels like <strong className="text-cream">{weather ? `${weather.feels_like_c}°C` : "--"}</strong>
                </p>
                <p>
                  High <strong className="text-cream">{weather ? `${weather.temp_max_c}°C` : "--"}</strong> · Low{" "}
                  <strong className="text-cream">{weather ? `${weather.temp_min_c}°C` : "--"}</strong>
                </p>
              </div>
            </div>

            {/* Detail Metric Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { icon: Droplets, label: "Humidity", value: weather?.humidity != null ? `${weather.humidity}%` : "--" },
                { icon: Wind, label: "Wind", value: weather?.wind_kmh != null ? `${weather.wind_kmh} km/h` : "--" },
                { icon: CloudRain, label: "Rain", value: weather?.rain_mm != null ? `${weather.rain_mm} mm` : "0 mm" },
                { icon: Gauge, label: "Pressure", value: weather?.pressure_hpa ? `${weather.pressure_hpa} hPa` : "--" },
                { icon: Eye, label: "Visibility", value: weather?.visibility_km ? `${weather.visibility_km} km` : "--" },
                { icon: Sunrise, label: "Sunrise", value: formatShortTime(weather?.sunrise) },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <div
                    key={m.label}
                    className="rounded-2xl border border-cream/10 bg-cream/5 px-3 py-2.5 backdrop-blur-sm"
                  >
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-cream/55">
                      <Icon className="size-3 text-mint" /> {m.label}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-cream">{m.value}</p>
                  </div>
                );
              })}
            </div>
            {weather?.sunset && (
              <p className="flex items-center gap-2 text-xs text-cream/45">
                <Sunset className="size-3.5 text-amber" />
                Sunset: {formatShortTime(weather.sunset)} · Updated {formatShortTime(weather.updated_at)}
              </p>
            )}
          </div>
        </article>

        {/* Aquaculture Pond Advisories */}
        <section className="flex flex-col justify-between rounded-[26px] border border-ink/10 bg-paper p-6 xl:col-span-5">
          <div>
            <p className="text-xs font-semibold text-emerald">
              {t("wx.pondCareNotes")}
            </p>
            <h2 className="mt-1.5 text-xl font-bold tracking-tight text-ink">
              {t("wx.pondCareTitle")}
            </h2>
            <div className="mt-4 space-y-3">
              {(weather?.advisories || []).length === 0 && !weatherLoading && (
                <p className="text-sm text-ink/55">Load weather details to see live pond recommendations.</p>
              )}
              {(weather?.advisories || []).map((adv) => {
                const isHigh = adv.level === "high";
                const isMed = adv.level === "medium";
                const style = isHigh
                  ? "border-red-200 bg-red-50 text-red-900"
                  : isMed
                    ? "border-amber/40 bg-amber/10 text-ink"
                    : "border-emerald/20 bg-sage/60 text-ink";
                const badge = isHigh ? "text-red-600" : isMed ? "text-amber-700" : "text-emerald";
                const Icon = isHigh || isMed ? AlertTriangle : CheckCircle2;
                return (
                  <div key={adv.key} className={`rounded-2xl border p-3.5 ${style}`}>
                    <p className={`flex items-center gap-2 text-sm font-semibold ${badge}`}>
                      <Icon className="size-4 shrink-0" />
                      {adv.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed opacity-85">{adv.message}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenVoice}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald/25 bg-sage/50 px-4 py-2.5 text-xs font-semibold text-emerald transition-colors hover:bg-emerald hover:text-cream"
          >
            <img
              src="/fish-doctor-logo.png"
              alt=""
              className="size-5 rounded-md bg-white object-contain p-0.5"
            />
            {t("wx.askDoctorWeather")}
          </button>
        </section>
      </div>

      {/* Upcoming Forecast Strip */}
      {weather?.forecast && weather.forecast.length > 0 && (
        <section className="rounded-[24px] border border-ink/10 bg-paper p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold text-emerald">
              {t("wx.forecastTitle")}
            </h2>
            <span className="text-xs text-ink/45">{t("wx.forecastInterval")}</span>
          </div>
          <div className="no-scrollbar grid grid-flow-col gap-3 overflow-x-auto pb-1">
            {weather.forecast.map((f, idx) => (
              <div
                key={`${f.time}-${idx}`}
                className="min-w-[116px] rounded-2xl border border-ink/10 bg-white p-3 text-center transition-colors hover:border-emerald/40"
              >
                <p className="text-[11px] font-medium text-ink/50">{formatForecastLabel(f.time)}</p>
                <div className="my-2 flex justify-center text-emerald">
                  <WeatherIcon condition={f.condition} className="size-6" />
                </div>
                <p className="text-lg font-bold tracking-tight text-ink">{Math.round(f.temp_c)}°C</p>
                <p className="mt-0.5 truncate text-[11px] text-ink/55">{f.condition}</p>
                <p className="mt-1 text-[10px] text-ink/45">
                  💧 {f.humidity ?? "--"}% · {f.rain_mm > 0 ? `${f.rain_mm}mm` : `${f.wind_kmh}km/h`}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Farmer Activities Section */}
      <section className="rounded-[26px] border border-ink/10 bg-paper p-6 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-ink">
              {t("wx.tasksTitle")}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-32">
              <div className="mb-1 flex justify-between text-[11px] font-medium text-ink/60">
                <span>{t("wx.progress")}</span>
                <span>
                  {completedCount}/{activities.length}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-sage">
                <div
                  className="h-full rounded-full bg-emerald transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
            <div className="flex rounded-xl border border-ink/10 bg-white p-1 text-xs">
              {[
                { key: "all", label: t("wx.all") },
                { key: "pending", label: t("wx.pending") },
                { key: "done", label: t("wx.done") },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                    filter === tab.key ? "bg-ink text-cream" : "text-ink/60 hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Add Activity Form */}
        <form onSubmit={handleAddSubmit} className="mt-5 grid gap-3 rounded-2xl border border-ink/10 bg-cream/60 p-4 md:grid-cols-12">
          <input
            type="text"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder={t("wx.addPlaceholder")}
            maxLength={160}
            className="h-10 rounded-xl border border-ink/12 bg-white px-3.5 text-sm text-ink outline-none placeholder:text-ink/40 focus:border-emerald md:col-span-5"
          />
          <select
            value={formCategory}
            onChange={(e) => setFormCategory(e.target.value)}
            className="h-10 rounded-xl border border-ink/12 bg-white px-3 text-sm text-ink outline-none focus:border-emerald md:col-span-3"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="time"
            value={formTime}
            onChange={(e) => setFormTime(e.target.value)}
            className="h-10 rounded-xl border border-ink/12 bg-white px-3 text-sm text-ink outline-none focus:border-emerald md:col-span-2"
          />
          <button
            type="submit"
            disabled={!formTitle.trim() || submitting}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald px-4 text-sm font-semibold text-cream transition-colors hover:bg-ink disabled:opacity-40 md:col-span-2"
          >
            <Plus className="size-4" />
            {t("wx.add")}
          </button>
          <div className="flex flex-wrap items-center gap-2 md:col-span-12">
            <span className="text-xs font-medium text-ink/55">Priority:</span>
            {["low", "normal", "high"].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setFormPriority(p)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize transition-colors ${
                  formPriority === p
                    ? "border-ink bg-ink text-cream"
                    : "border-ink/15 bg-white text-ink/65 hover:border-ink/40"
                }`}
              >
                {p}
              </button>
            ))}
            <span className="ml-auto hidden text-xs text-ink/45 sm:inline">
              Quick add below
            </span>
          </div>
        </form>

        {/* Quick-Add Templates */}
        <div className="mt-3 flex flex-wrap gap-2">
          {STARTER_TEMPLATES.map((tpl) => (
            <button
              key={tpl.title}
              type="button"
              onClick={() => onAddActivity({ ...tpl, date: todayStr })}
              className="rounded-full border border-emerald/25 bg-sage/40 px-3 py-1 text-xs font-medium text-emerald transition-colors hover:bg-emerald hover:text-cream"
            >
              + {tpl.title}
            </button>
          ))}
        </div>

        {activitiesError && (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
            {activitiesError}
          </p>
        )}

        {/* Activity List */}
        <div className="mt-5 space-y-2.5">
          {activitiesLoading && (
            <p className="py-6 text-center text-sm text-ink/50">Loading your farm activities...</p>
          )}
          {!activitiesLoading && filteredActivities.length === 0 && (
            <div className="rounded-2xl border border-dashed border-ink/15 bg-white/70 py-10 text-center">
              <p className="text-sm font-medium text-ink/65">No activities in this view yet.</p>
              <p className="mt-1 text-xs text-ink/45">Add a task above or tap a quick template chip to start tracking today.</p>
            </div>
          )}
          {filteredActivities.map((item) => (
            <div
              key={item.id}
              className={`flex items-center gap-3 rounded-2xl border px-4 py-3 transition-all ${
                item.completed
                  ? "border-ink/8 bg-sage/25 opacity-75"
                  : "border-ink/10 bg-white hover:border-emerald/35"
              }`}
            >
              <button
                type="button"
                onClick={() => onToggleActivity(item)}
                aria-label={item.completed ? "Mark incomplete" : "Mark complete"}
                className={`grid size-6 shrink-0 place-items-center rounded-lg border transition-colors ${
                  item.completed
                    ? "border-emerald bg-emerald text-cream"
                    : "border-ink/25 bg-white hover:border-emerald"
                }`}
              >
                {item.completed && <Check className="size-3.5" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-semibold ${item.completed ? "line-through text-ink/50" : "text-ink"}`}>
                  {item.title}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink/55">
                  <span className="rounded-full bg-sage/70 px-2 py-0.5 font-medium text-emerald">
                    {item.category}
                  </span>
                  {item.scheduled_time && <span>🕒 {item.scheduled_time}</span>}
                  {item.priority === "high" && (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 font-medium text-red-700">
                      High Priority
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDeleteActivity(item.id)}
                aria-label="Delete activity"
                className="grid size-8 shrink-0 place-items-center rounded-lg text-ink/40 transition-colors hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
