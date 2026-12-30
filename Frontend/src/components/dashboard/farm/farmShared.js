import { CloudSun, Droplets, Fish, HeartPulse, Scale, Stethoscope, Truck } from "lucide-react";

export const FARM_ROUTES = {
  overview: "/dashboard/farm",
  weather: "/dashboard/farm/weather-tasks",
  feed: "/dashboard/farm/feed-calculation",
  fish: "/dashboard/farm/fish-management",
  pond: "/dashboard/farm/pond-health",
  health: "/dashboard/farm/fish-health",
  doctor: "/dashboard/farm/fish-doctor",
  sales: "/dashboard/farm/sales-tracking",
};

export const FARM_MODULES = [
  {
    id: "weather",
    path: FARM_ROUTES.weather,
    logo: "/weather-tasks-logo.png",
    filterLabel: "Weather",
    title: "Weather & Tasks",
    subtitle: "Live farm weather & daily pond activity tasks.",
    guide:
      "Monitor real-time local weather conditions for your farm alongside your daily pond checklist and scheduled activities.",
    highlights: [
      "Auto-detected live GPS & saved farm weather",
      "Create, complete, and manage daily farm tasks",
      "Quick access to AI Fish Doctor from tasks",
    ],
    icon: CloudSun,
  },
  {
    id: "feed",
    path: FARM_ROUTES.feed,
    logo: "/feed-calculation-logo.png",
    filterLabel: "Feed",
    title: "Feed Calculation",
    subtitle: "Daily ration, biomass, per-meal split & feed cost.",
    guide:
      "Calculate accurate daily feed rations based on pond stock count, average fish body weight, and feeding rate percentage. Adjust meals per day to reduce waste and improve FCR.",
    highlights: [
      "Instant total biomass & daily feed quantity (kg)",
      "Per-meal split based on feeding frequency",
      "Estimated daily and monthly feed cost in ₹",
    ],
    icon: Scale,
  },
  {
    id: "fish",
    path: FARM_ROUTES.fish,
    logo: "/fish-management-logo.png",
    filterLabel: "Fish",
    title: "Fish Management",
    subtitle: "Track ponds, species batches, counts & harvest status.",
    guide:
      "Keep an organized log of every pond and stocked batch—including species, fish count, average body weight, and current readiness status from Growing to Harvested.",
    highlights: [
      "Track multiple ponds and fish species batches",
      "Auto-calculated total fish count & biomass",
      "Quick status updates saved directly in your browser",
    ],
    icon: Fish,
  },
  {
    id: "pond",
    path: FARM_ROUTES.pond,
    logo: "/pond-health-logo.png",
    filterLabel: "Pond Health",
    title: "Pond Health Analysis",
    subtitle: "Check pH, dissolved oxygen, water temp & ammonia.",
    guide:
      "Enter your latest pond water readings to immediately see whether conditions are optimal, need monitoring, or require corrective aeration and water exchange.",
    highlights: [
      "Range checks for pH, DO, temperature & ammonia (NH₃)",
      "Overall pond health status with action guidance",
      "Per-parameter ideal target benchmarks",
    ],
    icon: Droplets,
  },
  {
    id: "health",
    path: FARM_ROUTES.health,
    logo: "/fish-health-logo.png",
    filterLabel: "Fish Health",
    title: "Fish Health Analysis",
    subtitle: "Evaluate observed symptoms, risk levels & care steps.",
    guide:
      "Select any abnormal behavior or physical signs seen in your pond to assess risk severity, review likely causes, and jump directly to AI Fish Doctor when needed.",
    highlights: [
      "Interactive symptom checklist across common diseases",
      "Automatic risk tiering (Optimal / Caution / High Risk)",
      "One-click handoff to Fish Doctor assistant",
    ],
    icon: HeartPulse,
  },
  {
    id: "doctor",
    path: FARM_ROUTES.doctor,
    logo: "/fish-doctor-logo.png",
    filterLabel: "Fish Doctor",
    title: "Fish Doctor",
    subtitle: "Live voice · BN / EN / HI aquaculture guidance.",
    guide:
      "Talk or type in Bengali, English, or Hindi to get instant fish health diagnosis, pond care tips, and treatment advice from KBTech AI Fish Doctor.",
    highlights: [
      "Live voice assistant in BN, EN, and HI",
      "Context-aware advice using pond weather & tasks",
      "Saved consultation history for quick review",
    ],
    icon: Stethoscope,
  },
  {
    id: "sales",
    path: FARM_ROUTES.sales,
    logo: "/fish-market-logo.png",
    filterLabel: "Sales",
    title: "Sales & Tracking",
    subtitle: "Manage fish orders, buyers & live delivery tracking.",
    guide:
      "Review incoming buyer orders from the Farmer Community marketplace, update packing and dispatch stages, and stay connected via WhatsApp, SMS, or Call.",
    highlights: [
      "Track incoming fish orders and revenue",
      "Update delivery status & driver details live",
      "Direct Call, WhatsApp & SMS buyer contact",
    ],
    icon: Truck,
  },
];

export const FARM_FILTER_TABS = [
  { id: "all", label: "All" },
  { id: "feed", label: "Feed" },
  { id: "fish", label: "Fish" },
  { id: "pond", label: "Pond Health" },
  { id: "health", label: "Fish Health" },
];

export const FARM_UPDATES = [
  {
    id: "u-feed-1",
    category: "feed",
    title: "Split feeding improves FCR",
    body: "Feed 2–3 smaller meals daily during warm hours to cut waste and keep ammonia low.",
  },
  {
    id: "u-pond-1",
    category: "pond",
    title: "Best time to check dissolved oxygen",
    body: "Measure DO early morning (5–7 AM) when pond oxygen is typically at its lowest.",
  },
  {
    id: "u-fish-1",
    category: "fish",
    title: "Sample weight every 15 days",
    body: "Weigh 20–30 fish per pond fortnightly to keep feed ration calculations accurate.",
  },
  {
    id: "u-health-1",
    category: "health",
    title: "Watch gills after heavy rain",
    body: "Runoff can drop pH quickly and stress fish. Inspect feeding response after storms.",
  },
];

export const STATUS_STYLES = {
  optimal: "border-emerald/25 bg-sage/70 text-emerald",
  caution: "border-amber/40 bg-amber/15 text-amber-900",
  critical: "border-red-200 bg-red-50 text-red-700",
};

export function storageKeyFor(userId) {
  return `kbtech-farm-batches-${userId || "default"}`;
}

export function readBatches(userId) {
  try {
    const raw = localStorage.getItem(storageKeyFor(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBatches(userId, batches) {
  try {
    localStorage.setItem(storageKeyFor(userId), JSON.stringify(batches));
  } catch {
    // Ignore storage errors
  }
}

export function evaluateRange(value, optimalMin, optimalMax, warnMin, warnMax) {
  const num = Number(value);
  if (!Number.isFinite(num)) return { level: "caution", statusLabel: "Enter reading" };
  if (num >= optimalMin && num <= optimalMax) return { level: "optimal", statusLabel: "Optimal" };
  if (num >= warnMin && num <= warnMax) return { level: "caution", statusLabel: "Caution" };
  return { level: "critical", statusLabel: "Action needed" };
}

export function formatINR(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(num);
}
