import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Beaker,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Download,
  Droplets,
  Edit3,
  Fish,
  Info,
  Layers,
  Plus,
  Sparkles,
  Stethoscope,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  Wheat,
  X,
} from "lucide-react";
import {
  DonutBreakdownChart,
  DualBarChart,
  LineAreaChart,
  ProfitLossGauge,
  WaterParamBar,
} from "./FarmCharts.jsx";
import {
  AREA_UNITS,
  computeFarmAnalytics,
  computeSeasonAnalytics,
  CORE_WATER_PARAM_KEYS,
  createDemoSeason,
  EXPENSE_CATEGORIES,
  exportSeasonCsv,
  EXTRA_WATER_PARAM_KEYS,
  FEED_SLOTS,
  FEED_SUBTYPES,
  FEED_TYPES,
  formatCompactINR,
  formatINR,
  formatShortDate,
  HEALTH_STATUSES,
  INCOME_CATEGORIES,
  LIMING_SUBTYPES,
  PAYMENT_MODES,
  SEASON_ROLES,
  SEASON_STATUSES,
  todayISO,
  WATER_APP_TYPES,
  WATER_PARAM_META,
  WATER_TIME_SLOTS,
} from "./seasonStorage.js";

const TABS = [
  { id: "feed-app", label: "Feed Application", icon: Wheat },
  { id: "water-app", label: "Water Application", icon: Beaker },
  { id: "water-params", label: "Water Parameter", icon: Droplets },
  { id: "sampling", label: "Sampling Details", icon: Fish },
  { id: "pond-overview", label: "Pond Overview", icon: Layers },
  { id: "farm-overview", label: "Farm Overview", icon: BarChart3 },
  { id: "accounts", label: "Financial Account", icon: Wallet },
];

function normalizeTabId(tabId) {
  if (!tabId || tabId === "overview") return "farm-overview";
  return TABS.some((t) => t.id === tabId) ? tabId : "farm-overview";
}

const INSIGHT_STYLES = {
  optimal: {
    wrap: "border-emerald/25 bg-sage/70 text-ink",
    icon: CheckCircle2,
    iconColor: "text-emerald",
  },
  caution: {
    wrap: "border-amber/40 bg-amber/15 text-ink",
    icon: AlertTriangle,
    iconColor: "text-amber-700",
  },
  critical: {
    wrap: "border-red-200 bg-red-50 text-ink",
    icon: AlertTriangle,
    iconColor: "text-red-600",
  },
  info: {
    wrap: "border-sky-200 bg-sky-50/80 text-ink",
    icon: Info,
    iconColor: "text-sky-600",
  },
};

function emptySeasonForm() {
  return {
    name: "",
    pondName: "",
    species: "Rohu & Catla",
    pondAreaDecimal: "30",
    areaUnit: "Acre",
    role: "Farmer",
    stockedCount: "3000",
    initialAvgWeightG: "25",
    startDate: todayISO(),
    targetHarvestDate: "",
    status: "Active",
    notes: "",
  };
}

export default function FarmSeasonWorkspace({
  seasons = [],
  onChangeSeasons,
  initialTab = "overview",
  onBack,
  onNotify,
}) {
  const [activeTab, setActiveTab] = useState(() => normalizeTabId(initialTab));
  const [selectedSeasonId, setSelectedSeasonId] = useState(() => seasons[0]?.id || "");
  const [waterChartMetric, setWaterChartMetric] = useState("ph");
  const [farmMonthlyScope, setFarmMonthlyScope] = useState("season");
  const [showExtraWaterParams, setShowExtraWaterParams] = useState(false);
  const [showExtraSampling, setShowExtraSampling] = useState(false);
  const [accountFilter, setAccountFilter] = useState("all");

  // Season Create / Edit Modal
  const [seasonModalOpen, setSeasonModalOpen] = useState(false);
  const [editingSeasonId, setEditingSeasonId] = useState(null);
  const [seasonForm, setSeasonForm] = useState(emptySeasonForm);

  // Feed Application Form
  const [faForm, setFaForm] = useState({
    date: todayISO(),
    time: FEED_SLOTS[0],
    feedType: FEED_TYPES[0],
    subType: FEED_SUBTYPES[FEED_TYPES[0]]?.[0] || "",
    customSubType: "",
    brandName: "",
    quantityKg: "",
    bags: "",
    proteinPct: "",
    cost: "",
    appliedBy: "Farmer",
    purpose: "",
    notes: "",
    syncToAccount: true,
  });

  // Water Application Form (exact 7 handwritten types + Liming sub-types)
  const [waForm, setWaForm] = useState({
    date: todayISO(),
    type: WATER_APP_TYPES[0],
    subType: LIMING_SUBTYPES[1].id,
    itemName: "",
    quantity: "",
    unit: "kg",
    cost: "",
    purpose: "",
    appliedBy: "Farmer",
    notes: "",
    syncToAccount: true,
  });

  // Water Parameter Form (1. pH, 2. Ammonia, 3. Hardness + optional extras)
  const [wpForm, setWpForm] = useState({
    date: todayISO(),
    time: WATER_TIME_SLOTS[0],
    ph: "",
    ammonia: "",
    hardness: "",
    dissolvedOxygen: "",
    tempC: "",
    transparencyCm: "",
    alkalinity: "",
    salinity: "",
    notes: "",
  });

  // Sampling Details Form (1. ABW gm, 2. Weight gain g, 3. Estimated SR, 4. Est. Biomass kg, 5. Remarks)
  const [spForm, setSpForm] = useState({
    date: todayISO(),
    avgWeightG: "",
    weightGainG: "",
    weightGainManual: false,
    estSurvivalPct: "95",
    sampleCount: "30",
    feedGivenKg: "",
    mortalityCount: "0",
    healthStatus: HEALTH_STATUSES[0],
    remarks: "",
  });

  // Financial Account Form (Inputs vs Sales)
  const [acForm, setAcForm] = useState({
    kind: "expense",
    date: todayISO(),
    category: EXPENSE_CATEGORIES[1],
    title: "",
    amount: "",
    quantityKg: "",
    ratePerKg: "",
    paymentMode: PAYMENT_MODES[0],
    partyName: "",
    notes: "",
  });

  useEffect(() => {
    if (initialTab) setActiveTab(normalizeTabId(initialTab));
  }, [initialTab]);

  useEffect(() => {
    if (!seasons.length) {
      setSelectedSeasonId("");
      return;
    }
    if (!seasons.some((s) => s.id === selectedSeasonId)) {
      setSelectedSeasonId(seasons[0].id);
    }
  }, [seasons, selectedSeasonId]);

  const activeSeason = useMemo(
    () => seasons.find((s) => s.id === selectedSeasonId) || seasons[0] || null,
    [seasons, selectedSeasonId],
  );

  const analytics = useMemo(() => computeSeasonAnalytics(activeSeason), [activeSeason]);
  const farmAnalytics = useMemo(() => computeFarmAnalytics(seasons), [seasons]);

  const recentPondActivity = useMemo(() => {
    if (!analytics) return [];
    const items = [];
    for (const f of analytics.feedApps) {
      items.push({
        id: `tl-fa-${f.id}`,
        date: f.date || "",
        kind: "Feed",
        badgeClass: "bg-amber/20 text-amber-900",
        title: f.brandName || f.feedType,
        detail: `${f.feedType}${f.subType ? ` (${f.subType})` : ""} • ${Number(f.quantityKg) || 0} kg${f.time ? ` • ${f.time}` : ""}${Number(f.cost) > 0 ? ` • ${formatINR(f.cost)}` : ""}`,
        tab: "feed-app",
      });
    }
    for (const w of analytics.waterApps) {
      items.push({
        id: `tl-wa-${w.id}`,
        date: w.date || "",
        kind: "Water App",
        badgeClass: "bg-sage text-emerald",
        title: w.itemName || w.type,
        detail: `${w.type}${w.subType ? ` (${w.subType})` : ""}${w.quantity ? ` • ${w.quantity} ${w.unit}` : ""}${Number(w.cost) > 0 ? ` • ${formatINR(w.cost)}` : ""}`,
        tab: "water-app",
      });
    }
    for (const p of analytics.waterParams) {
      items.push({
        id: `tl-wp-${p.id}`,
        date: p.date || "",
        kind: "Water Param",
        badgeClass: "bg-sky-100 text-sky-700",
        title: `pH ${p.ph || "—"} • NH₃ ${p.ammonia || "—"} • Hard. ${p.hardness || "—"}`,
        detail: p.time || "Water check",
        tab: "water-params",
      });
    }
    for (const s of analytics.samplings) {
      items.push({
        id: `tl-sp-${s.id}`,
        date: s.date || "",
        kind: "Sampling",
        badgeClass: "bg-ink/10 text-ink",
        title: `ABW ${s.avgWeightG}g • SR ${s.estSurvivalPct}%`,
        detail: `${s.healthStatus || "Healthy"}${s.remarks ? ` • ${s.remarks}` : ""}`,
        tab: "sampling",
      });
    }
    return items.sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 12);
  }, [analytics]);

  const updateActiveSeason = (updater) => {
    if (!activeSeason) return;
    onChangeSeasons(seasons.map((s) => (s.id === activeSeason.id ? updater(s) : s)));
  };

  // Live auto-calculated Est. Biomass (kg) inside the Sampling form
  const liveSamplingBiomassKg = useMemo(() => {
    if (!activeSeason) return 0;
    const abw = Number(spForm.avgWeightG) || 0;
    const sr = Math.min(100, Math.max(0, Number(spForm.estSurvivalPct) || 0));
    const stocked = Math.max(0, Number(activeSeason.stockedCount) || 0);
    return (stocked * (sr / 100) * abw) / 1000;
  }, [activeSeason, spForm.avgWeightG, spForm.estSurvivalPct]);

  // Previous ABW for auto-calculating Weight Gain (g)
  const previousAbwG = useMemo(() => {
    if (!analytics) return 0;
    return analytics.latestSampling
      ? Number(analytics.latestSampling.avgWeightG) || 0
      : Number(analytics.initialAvgWeightG) || 0;
  }, [analytics]);

  const handleAbwChange = (val) => {
    const abwNum = Number(val);
    setSpForm((prev) => ({
      ...prev,
      avgWeightG: val,
      weightGainG:
        !prev.weightGainManual && val !== "" && Number.isFinite(abwNum)
          ? String(Math.round((abwNum - previousAbwG) * 10) / 10)
          : prev.weightGainG,
    }));
  };

  // ── Season CRUD ──
  const openCreateSeason = () => {
    setEditingSeasonId(null);
    setSeasonForm(emptySeasonForm());
    setSeasonModalOpen(true);
  };

  const openEditSeason = () => {
    if (!activeSeason) return;
    setEditingSeasonId(activeSeason.id);
    setSeasonForm({
      name: activeSeason.name || "",
      pondName: activeSeason.pondName || "",
      species: activeSeason.species || "",
      pondAreaDecimal: String(activeSeason.pondAreaDecimal ?? ""),
      areaUnit: "Acre",
      role: activeSeason.role || "Farmer",
      stockedCount: String(activeSeason.stockedCount ?? ""),
      initialAvgWeightG: String(activeSeason.initialAvgWeightG ?? ""),
      startDate: activeSeason.startDate || todayISO(),
      targetHarvestDate: activeSeason.targetHarvestDate || "",
      status: activeSeason.status || "Active",
      notes: activeSeason.notes || "",
    });
    setSeasonModalOpen(true);
  };

  const handleSaveSeason = (e) => {
    e.preventDefault();
    const cleanName = seasonForm.name.trim();
    if (!cleanName) return;

    const payload = {
      name: cleanName,
      pondName: seasonForm.pondName.trim() || "Main Pond",
      species: seasonForm.species.trim() || "Mixed Fish",
      pondAreaDecimal: Number(seasonForm.pondAreaDecimal) || 0,
      areaUnit: "Acre",
      role: seasonForm.role,
      stockedCount: Math.max(0, Math.round(Number(seasonForm.stockedCount) || 0)),
      initialAvgWeightG: Math.max(0, Number(seasonForm.initialAvgWeightG) || 0),
      startDate: seasonForm.startDate || todayISO(),
      targetHarvestDate: seasonForm.targetHarvestDate || "",
      status: seasonForm.status,
      notes: seasonForm.notes.trim(),
    };

    if (editingSeasonId) {
      onChangeSeasons(seasons.map((s) => (s.id === editingSeasonId ? { ...s, ...payload } : s)));
      onNotify?.("Season details updated.", { title: "Saved" });
    } else {
      const newSeason = {
        id: `s-${Date.now()}`,
        ...payload,
        feedApplications: [],
        waterApplications: [],
        waterParameters: [],
        samplings: [],
        accounts: [],
      };
      onChangeSeasons([newSeason, ...seasons]);
      setSelectedSeasonId(newSeason.id);
      setActiveTab("farm-overview");
      onNotify?.(`Created "${cleanName}". Start logging pond & account data!`, {
        title: "New Fish Season Created",
      });
    }
    setSeasonModalOpen(false);
  };

  const handleDeleteSeason = () => {
    if (!activeSeason) return;
    if (
      !window.confirm(
        `Delete "${activeSeason.name}" and all its water, sampling, and account records?`,
      )
    ) {
      return;
    }
    const next = seasons.filter((s) => s.id !== activeSeason.id);
    onChangeSeasons(next);
    setSelectedSeasonId(next[0]?.id || "");
    onNotify?.("Season deleted.", { title: "Deleted", type: "info" });
  };

  const handleLoadDemo = () => {
    const demo = createDemoSeason();
    onChangeSeasons([demo, ...seasons]);
    setSelectedSeasonId(demo.id);
    setActiveTab("farm-overview");
    onNotify?.("Loaded sample Rohu & Catla season with real graphs & accounts!", {
      title: "Sample Season Ready",
    });
  };

  // ── Feed Application Add / Delete ──
  const handleAddFeedApp = (e) => {
    e.preventDefault();
    if (!activeSeason) return;
    const qtyNum = Math.max(0, Number(faForm.quantityKg) || 0);
    if (qtyNum <= 0) {
      onNotify?.("Please enter feed quantity (kg).", { title: "Missing Quantity", type: "info" });
      return;
    }
    const costNum = Math.max(0, Number(faForm.cost) || 0);
    const hasSubTypes = Boolean(FEED_SUBTYPES[faForm.feedType]?.length);
    const resolvedSubType = !hasSubTypes
      ? ""
      : faForm.subType === "Others" && faForm.customSubType.trim()
        ? `Others — ${faForm.customSubType.trim()}`
        : faForm.subType;
    const brandName =
      faForm.brandName.trim() ||
      (resolvedSubType ? `${faForm.feedType} (${resolvedSubType})` : faForm.feedType);
    const appId = `fa-${Date.now()}`;
    const linkedAccountId = faForm.syncToAccount && costNum > 0 ? `ac-${appId}` : null;

    const newEntry = {
      id: appId,
      date: faForm.date || todayISO(),
      time: faForm.time,
      feedType: faForm.feedType,
      subType: resolvedSubType,
      brandName,
      quantityKg: qtyNum,
      bags: faForm.bags === "" ? "" : Math.max(0, Number(faForm.bags) || 0),
      proteinPct: faForm.proteinPct === "" ? "" : Math.max(0, Number(faForm.proteinPct) || 0),
      cost: costNum,
      appliedBy: faForm.appliedBy,
      purpose: faForm.purpose.trim(),
      notes: faForm.notes.trim(),
      linkedAccountId,
    };

    updateActiveSeason((s) => ({
      ...s,
      feedApplications: [...(s.feedApplications || []), newEntry],
      accounts: linkedAccountId
        ? [
            ...(s.accounts || []),
            {
              id: linkedAccountId,
              date: newEntry.date,
              kind: "expense",
              category: "Feed",
              title: `${brandName} (${qtyNum} kg${newEntry.bags ? `, ${newEntry.bags} bags` : ""})`,
              amount: costNum,
              paymentMode: "Cash",
              partyName: "",
              notes: newEntry.purpose || "Auto-linked from Feed Application",
            },
          ]
        : s.accounts || [],
    }));

    setFaForm((prev) => ({
      ...prev,
      customSubType: "",
      brandName: "",
      quantityKg: "",
      bags: "",
      proteinPct: "",
      cost: "",
      purpose: "",
      notes: "",
    }));
    onNotify?.(
      linkedAccountId
        ? `${faForm.feedType} saved & added to Financial Account (Inputs → Feed).`
        : `${faForm.feedType} logged.`,
      { title: "Saved" },
    );
  };

  const handleDeleteFeedApp = (entry) => {
    updateActiveSeason((s) => ({
      ...s,
      feedApplications: (s.feedApplications || []).filter((x) => x.id !== entry.id),
      accounts: entry.linkedAccountId
        ? (s.accounts || []).filter((a) => a.id !== entry.linkedAccountId)
        : s.accounts || [],
    }));
  };

  // ── Water Application Add / Delete ──
  const handleAddWaterApp = (e) => {
    e.preventDefault();
    if (!activeSeason) return;
    const isLiming = waForm.type === "Liming";
    const subType = isLiming ? waForm.subType : "";
    const defaultLabel = isLiming && subType ? `Liming (${subType})` : waForm.type;
    const itemName = waForm.itemName.trim() || defaultLabel;
    const costNum = Math.max(0, Number(waForm.cost) || 0);
    const appId = `wa-${Date.now()}`;
    const linkedAccountId = waForm.syncToAccount && costNum > 0 ? `ac-${appId}` : null;

    const newEntry = {
      id: appId,
      date: waForm.date || todayISO(),
      type: waForm.type,
      subType,
      itemName,
      quantity: waForm.quantity,
      unit: waForm.unit.trim() || "kg",
      cost: costNum,
      purpose: waForm.purpose.trim(),
      appliedBy: waForm.appliedBy,
      notes: waForm.notes.trim(),
      linkedAccountId,
    };

    updateActiveSeason((s) => ({
      ...s,
      waterApplications: [...(s.waterApplications || []), newEntry],
      accounts: linkedAccountId
        ? [
            ...(s.accounts || []),
            {
              id: linkedAccountId,
              date: newEntry.date,
              kind: "expense",
              category: waForm.type,
              title: `${itemName}${newEntry.quantity ? ` (${newEntry.quantity} ${newEntry.unit})` : ""}`,
              amount: costNum,
              paymentMode: "Cash",
              partyName: "",
              notes: newEntry.purpose || "Auto-linked from Water Application",
            },
          ]
        : s.accounts || [],
    }));

    setWaForm((prev) => ({
      ...prev,
      itemName: "",
      quantity: "",
      cost: "",
      purpose: "",
      notes: "",
    }));
    onNotify?.(
      linkedAccountId
        ? `${waForm.type} saved & added to Financial Account (Inputs).`
        : `${waForm.type} logged.`,
      { title: "Saved" },
    );
  };

  const handleDeleteWaterApp = (entry) => {
    updateActiveSeason((s) => ({
      ...s,
      waterApplications: (s.waterApplications || []).filter((x) => x.id !== entry.id),
      accounts: entry.linkedAccountId
        ? (s.accounts || []).filter((a) => a.id !== entry.linkedAccountId)
        : s.accounts || [],
    }));
  };

  // ── Water Parameters Add / Delete ──
  const handleAddWaterParam = (e) => {
    e.preventDefault();
    if (!activeSeason) return;
    const allKeys = [...CORE_WATER_PARAM_KEYS, ...EXTRA_WATER_PARAM_KEYS];
    const hasAny = allKeys.some((k) => wpForm[k] !== "");
    if (!hasAny) {
      onNotify?.("Enter pH, Ammonia, Hardness, or another reading.", {
        title: "Missing Reading",
        type: "info",
      });
      return;
    }

    const newEntry = {
      id: `wp-${Date.now()}`,
      ...wpForm,
      date: wpForm.date || todayISO(),
      notes: wpForm.notes.trim(),
    };
    updateActiveSeason((s) => ({
      ...s,
      waterParameters: [...(s.waterParameters || []), newEntry],
    }));
    setWpForm((prev) => ({
      ...prev,
      ph: "",
      ammonia: "",
      hardness: "",
      dissolvedOxygen: "",
      tempC: "",
      transparencyCm: "",
      alkalinity: "",
      salinity: "",
      notes: "",
    }));
    onNotify?.("Water parameter reading saved & graphs updated.", { title: "Saved" });
  };

  const handleDeleteWaterParam = (id) => {
    updateActiveSeason((s) => ({
      ...s,
      waterParameters: (s.waterParameters || []).filter((x) => x.id !== id),
    }));
  };

  // ── Sampling Details Add / Delete ──
  const handleAddSampling = (e) => {
    e.preventDefault();
    if (!activeSeason) return;
    const avgW = Number(spForm.avgWeightG);
    if (!Number.isFinite(avgW) || avgW <= 0) {
      onNotify?.("Enter a valid ABW (gm).", {
        title: "Invalid ABW",
        type: "info",
      });
      return;
    }
    const srNum = Math.min(100, Math.max(0, Number(spForm.estSurvivalPct) || 95));
    const gainNum =
      spForm.weightGainG !== "" && Number.isFinite(Number(spForm.weightGainG))
        ? Number(spForm.weightGainG)
        : Math.round((avgW - previousAbwG) * 10) / 10;

    const newEntry = {
      id: `sp-${Date.now()}`,
      date: spForm.date || todayISO(),
      avgWeightG: avgW,
      weightGainG: gainNum,
      estSurvivalPct: srNum,
      estBiomassKg: Math.round(liveSamplingBiomassKg * 10) / 10,
      sampleCount: Math.max(1, Math.round(Number(spForm.sampleCount) || 30)),
      feedGivenKg: Math.max(0, Number(spForm.feedGivenKg) || 0),
      mortalityCount: Math.max(0, Math.round(Number(spForm.mortalityCount) || 0)),
      healthStatus: spForm.healthStatus,
      remarks: spForm.remarks.trim(),
    };
    updateActiveSeason((s) => ({
      ...s,
      samplings: [...(s.samplings || []), newEntry],
    }));
    setSpForm((prev) => ({
      ...prev,
      avgWeightG: "",
      weightGainG: "",
      weightGainManual: false,
      feedGivenKg: "",
      mortalityCount: "0",
      remarks: "",
    }));
    onNotify?.("Sampling details recorded. Growth & biomass graphs updated!", { title: "Saved" });
  };

  const handleDeleteSampling = (id) => {
    updateActiveSeason((s) => ({
      ...s,
      samplings: (s.samplings || []).filter((x) => x.id !== id),
    }));
  };

  // ── Financial Account (Inputs vs Sales) Add / Delete ──
  const handleAccountKindChange = (kind) => {
    setAcForm((prev) => ({
      ...prev,
      kind,
      category: kind === "income" ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[1],
    }));
  };

  const handleAutoCalcAmount = (nextQty, nextRate) => {
    const q = Number(nextQty);
    const r = Number(nextRate);
    if (Number.isFinite(q) && q > 0 && Number.isFinite(r) && r > 0) {
      return String(Math.round(q * r));
    }
    return acForm.amount;
  };

  const handleAddAccount = (e) => {
    e.preventDefault();
    if (!activeSeason) return;
    const amt = Number(acForm.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onNotify?.("Enter a valid amount (₹).", { title: "Invalid Amount", type: "info" });
      return;
    }
    const newEntry = {
      id: `ac-${Date.now()}`,
      date: acForm.date || todayISO(),
      kind: acForm.kind,
      category: acForm.category,
      title: acForm.title.trim() || acForm.category,
      amount: amt,
      quantityKg: Number(acForm.quantityKg) || 0,
      ratePerKg: Number(acForm.ratePerKg) || 0,
      paymentMode: acForm.paymentMode,
      partyName: acForm.partyName.trim(),
      notes: acForm.notes.trim(),
    };
    updateActiveSeason((s) => ({
      ...s,
      accounts: [...(s.accounts || []), newEntry],
    }));
    setAcForm((prev) => ({
      ...prev,
      title: "",
      amount: "",
      quantityKg: "",
      ratePerKg: "",
      partyName: "",
      notes: "",
    }));
    onNotify?.(
      newEntry.kind === "income"
        ? `Recorded Sale of ${formatINR(amt)}.`
        : `Recorded Input of ${formatINR(amt)}.`,
      { title: "Account Updated" },
    );
  };

  const handleDeleteAccount = (id) => {
    updateActiveSeason((s) => ({
      ...s,
      accounts: (s.accounts || []).filter((x) => x.id !== id),
      waterApplications: (s.waterApplications || []).map((w) =>
        w.linkedAccountId === id ? { ...w, linkedAccountId: null } : w,
      ),
    }));
  };

  const waterMetricMeta = WATER_PARAM_META[waterChartMetric] || WATER_PARAM_META.ph;
  const waterChartData = useMemo(() => {
    if (!analytics) return [];
    return analytics.waterParams
      .filter((p) => p[waterChartMetric] !== "" && p[waterChartMetric] != null)
      .map((p) => ({
        label: formatShortDate(p.date),
        val: Number(p[waterChartMetric]),
      }));
  }, [analytics, waterChartMetric]);

  const filteredAccounts = useMemo(() => {
    if (!analytics) return [];
    const list = [...analytics.accounts].reverse();
    if (accountFilter === "expense") return list.filter((a) => a.kind !== "income");
    if (accountFilter === "income") return list.filter((a) => a.kind === "income");
    return list;
  }, [analytics, accountFilter]);

  return (
    <section className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-paper px-3.5 text-xs font-bold text-ink transition-colors hover:border-emerald hover:text-emerald"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Shop
          </button>
          <div>
            <p className="text-[10px] font-bold tracking-wider text-emerald uppercase">
              Explore Our Services
            </p>
            <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">
              Farm Management Season Hub
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeSeason && analytics && (
            <button
              type="button"
              onClick={() => exportSeasonCsv(activeSeason, analytics)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-paper px-3.5 text-xs font-bold text-ink hover:border-emerald hover:text-emerald"
            >
              <Download className="size-3.5" aria-hidden="true" />
              CSV Report
            </button>
          )}
          <button
            type="button"
            onClick={handleLoadDemo}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald/30 bg-sage px-3.5 text-xs font-bold text-emerald hover:bg-emerald hover:text-cream"
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            Load Sample
          </button>
          <button
            type="button"
            onClick={openCreateSeason}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            New Season
          </button>
        </div>
      </div>

      {/* Empty State */}
      {!activeSeason ? (
        <div className="rounded-[28px] border border-dashed border-emerald/35 bg-paper px-6 py-14 text-center shadow-xs">
          <span className="mx-auto grid size-16 place-items-center overflow-hidden rounded-2xl border border-emerald/20 bg-sage p-2">
            <img
              src="/farm-management-logo.png"
              alt="Farm Season"
              className="size-full object-contain"
            />
          </span>
          <h2 className="mt-4 text-xl font-bold text-ink">Start Your First Fish Season</h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-ink/60 sm:text-sm">
            Built for <strong>Farmers, Doctors &amp; Users</strong>. Track{" "}
            <strong>Water Application</strong>, <strong>Water Parameter</strong>,{" "}
            <strong>Sampling Details</strong> &amp; <strong>Financial Account (Inputs vs Sales)</strong>{" "}
            in one fish season with graphs &amp; profit/loss analysis.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={openCreateSeason}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
            >
              <Plus className="size-4" aria-hidden="true" />
              Create New Fish Season
            </button>
            <button
              type="button"
              onClick={handleLoadDemo}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-emerald/30 bg-sage px-6 text-xs font-bold text-emerald hover:bg-emerald hover:text-cream"
            >
              <Sparkles className="size-4" aria-hidden="true" />
              Try Sample Season (With Graphs)
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Season Switcher + KPI Strip */}
          <div className="rounded-[26px] border border-ink/10 bg-paper p-4 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)] sm:p-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Select fish season"
                    value={activeSeason.id}
                    onChange={(e) => setSelectedSeasonId(e.target.value)}
                    className="h-9 max-w-full rounded-xl border border-ink/15 bg-cream/70 px-3 text-xs font-bold text-ink outline-none focus:border-emerald sm:text-sm"
                  >
                    {seasons.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.pondName})
                      </option>
                    ))}
                  </select>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      activeSeason.status === "Active"
                        ? "bg-emerald/15 text-emerald"
                        : activeSeason.status === "Harvested"
                          ? "bg-sky-100 text-sky-700"
                          : "bg-amber/20 text-amber-900"
                    }`}
                  >
                    {activeSeason.status}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-ink/6 px-2.5 py-0.5 text-[10px] font-bold text-ink/70">
                    <Stethoscope className="size-3" aria-hidden="true" />
                    {activeSeason.role}
                  </span>
                </div>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink/60">
                  <span>
                    <strong className="text-ink/80">{activeSeason.pondName}</strong> •{" "}
                    {activeSeason.species}
                  </span>
                  {activeSeason.pondAreaDecimal > 0 && (
                    <span>
                      {activeSeason.pondAreaDecimal} {activeSeason.areaUnit}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="size-3 text-emerald" aria-hidden="true" />
                    {formatShortDate(activeSeason.startDate)}
                    {activeSeason.targetHarvestDate
                      ? ` → ${formatShortDate(activeSeason.targetHarvestDate)}`
                      : ""}{" "}
                    ({analytics.seasonDaysElapsed} days)
                  </span>
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={openEditSeason}
                  className="inline-flex h-8.5 items-center gap-1 rounded-xl border border-ink/15 bg-cream px-3 text-[11px] font-bold text-ink hover:border-emerald hover:text-emerald"
                >
                  <Edit3 className="size-3.5" aria-hidden="true" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSeason}
                  aria-label="Delete season"
                  className="grid size-8.5 place-items-center rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-2xl border border-red-200/70 bg-red-50/70 p-3">
                <p className="text-[10px] font-semibold text-red-700">Total Inputs</p>
                <p className="mt-0.5 text-base font-extrabold text-red-700">
                  {formatINR(analytics.totalInvestment)}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald/25 bg-sage/65 p-3">
                <p className="text-[10px] font-semibold text-emerald">Total Sales</p>
                <p className="mt-0.5 text-base font-extrabold text-emerald">
                  {formatINR(analytics.totalRevenue)}
                </p>
              </div>
              <div
                className={`rounded-2xl border p-3 ${
                  analytics.isProfit
                    ? "border-emerald/30 bg-ink text-cream"
                    : "border-red-300 bg-red-600 text-white"
                }`}
              >
                <p
                  className={`text-[10px] font-semibold ${
                    analytics.isProfit ? "text-cream/70" : "text-white/80"
                  }`}
                >
                  {analytics.isProfit ? "Net Profit" : "Net Loss"}
                </p>
                <p
                  className={`mt-0.5 inline-flex items-center gap-1 text-base font-extrabold ${
                    analytics.isProfit ? "text-mint" : "text-white"
                  }`}
                >
                  {analytics.isProfit ? (
                    <TrendingUp className="size-3.5" aria-hidden="true" />
                  ) : (
                    <TrendingDown className="size-3.5" aria-hidden="true" />
                  )}
                  {analytics.isProfit ? "+" : ""}
                  {formatCompactINR(analytics.netProfitLoss)}
                </p>
              </div>
              <div className="rounded-2xl border border-ink/10 bg-cream/65 p-3">
                <p className="text-[10px] font-semibold text-ink/55">ROI %</p>
                <p
                  className={`mt-0.5 text-base font-extrabold ${
                    analytics.isProfit ? "text-emerald" : "text-red-600"
                  }`}
                >
                  {analytics.roiPct >= 0 ? "+" : ""}
                  {analytics.roiPct.toFixed(1)}%
                </p>
              </div>
              <div className="rounded-2xl border border-ink/10 bg-cream/65 p-3">
                <p className="text-[10px] font-semibold text-ink/55">Est. Biomass / FCR</p>
                <p className="mt-0.5 text-base font-extrabold text-ink">
                  {analytics.estCurrentBiomassKg.toFixed(0)} kg
                  <span className="ml-1 text-[11px] font-bold text-emerald">
                    {analytics.fcr ? `· ${analytics.fcr.toFixed(2)}` : ""}
                  </span>
                </p>
              </div>
              <div className="rounded-2xl border border-ink/10 bg-cream/65 p-3">
                <p className="text-[10px] font-semibold text-ink/55">Water Score</p>
                <p
                  className={`mt-0.5 text-base font-extrabold ${
                    analytics.waterHealthScore == null
                      ? "text-ink/50"
                      : analytics.waterHealthScore >= 80
                        ? "text-emerald"
                        : analytics.waterHealthScore >= 55
                          ? "text-amber-700"
                          : "text-red-600"
                  }`}
                >
                  {analytics.waterHealthScore != null
                    ? `${analytics.waterHealthScore}/100`
                    : "No data"}
                </p>
              </div>
            </div>
          </div>

          {/* Sub-navigation Tabs */}
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-bold transition-colors ${
                    active
                      ? "bg-ink text-mint shadow-sm"
                      : "border border-ink/12 bg-paper text-ink/75 hover:border-emerald hover:text-emerald"
                  }`}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* ══════════════════ TAB 1: FEED APPLICATION ══════════════════ */}
          {activeTab === "feed-app" && (
            <div className="grid gap-5 lg:grid-cols-12">
              <form
                onSubmit={handleAddFeedApp}
                className="space-y-3.5 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs lg:col-span-5"
              >
                <div>
                  <h2 className="text-base font-bold text-ink">Feed Application</h2>
                  <p className="text-xs text-ink/55">
                    Log daily or batch pond feeding, quantity (kg), bags, protein %, and cost.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-ink/70">1–4 Feed Type</span>
                  <div className="flex flex-wrap gap-1.5">
                    {FEED_TYPES.map((type, idx) => {
                      const active = faForm.feedType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() =>
                            setFaForm((p) => ({
                              ...p,
                              feedType: type,
                              subType: FEED_SUBTYPES[type]?.[0] || "",
                              customSubType: "",
                            }))
                          }
                          className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
                            active
                              ? "bg-ink text-mint shadow-xs"
                              : "border border-ink/12 bg-cream text-ink/75 hover:border-emerald"
                          }`}
                        >
                          {idx + 1}. {type}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sub-options for Farm made feed, Floating Feed, and Supplement Feed */}
                {FEED_SUBTYPES[faForm.feedType]?.length > 0 && (
                  <div className="space-y-2 rounded-2xl border border-emerald/25 bg-sage/55 p-3">
                    <span className="block text-[11px] font-bold text-emerald">
                      {faForm.feedType === "Floating Feed"
                        ? "Floating Feed Size (Choose Pellet)"
                        : `${faForm.feedType} Option (Choose Item)`}
                    </span>
                    <div
                      className={`grid gap-1.5 ${
                        faForm.feedType === "Floating Feed"
                          ? "grid-cols-2 sm:grid-cols-4"
                          : faForm.feedType === "Farm made feed"
                            ? "grid-cols-1 sm:grid-cols-2"
                            : "grid-cols-2 sm:grid-cols-3"
                      }`}
                    >
                      {FEED_SUBTYPES[faForm.feedType].map((sub) => {
                        const active = faForm.subType === sub;
                        return (
                          <button
                            key={sub}
                            type="button"
                            onClick={() =>
                              setFaForm((p) => ({
                                ...p,
                                subType: sub,
                                customSubType: sub === "Others" ? p.customSubType : "",
                              }))
                            }
                            className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold transition-colors ${
                              active
                                ? "border-emerald bg-emerald text-white"
                                : "border-emerald/25 bg-white text-ink hover:border-emerald"
                            }`}
                          >
                            {sub}
                          </button>
                        );
                      })}
                    </div>
                    {faForm.subType === "Others" && (
                      <input
                        type="text"
                        placeholder={`Specify other ${faForm.feedType.toLowerCase()}...`}
                        value={faForm.customSubType}
                        onChange={(e) =>
                          setFaForm((p) => ({ ...p, customSubType: e.target.value }))
                        }
                        className="h-9 w-full rounded-xl border border-emerald/30 bg-white px-3 text-xs outline-none focus:border-emerald"
                      />
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Date</span>
                    <input
                      type="date"
                      value={faForm.date}
                      onChange={(e) => setFaForm((p) => ({ ...p, date: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Feeding Time</span>
                    <select
                      value={faForm.time}
                      onChange={(e) => setFaForm((p) => ({ ...p, time: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    >
                      {FEED_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">Brand / Feed Name</span>
                  <input
                    type="text"
                    placeholder="e.g. AgroFeed Floating Feed"
                    value={faForm.brandName}
                    onChange={(e) => setFaForm((p) => ({ ...p, brandName: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                  />
                </label>

                <div className="grid grid-cols-3 gap-2.5">
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Quantity (kg) *</span>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.5"
                      placeholder="e.g. 50"
                      value={faForm.quantityKg}
                      onChange={(e) => setFaForm((p) => ({ ...p, quantityKg: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Bags</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="Optional"
                      value={faForm.bags}
                      onChange={(e) => setFaForm((p) => ({ ...p, bags: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Protein %</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      placeholder="e.g. 26"
                      value={faForm.proteinPct}
                      onChange={(e) => setFaForm((p) => ({ ...p, proteinPct: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Total Cost (₹)</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="e.g. 2400"
                      value={faForm.cost}
                      onChange={(e) => setFaForm((p) => ({ ...p, cost: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Applied By</span>
                    <select
                      value={faForm.appliedBy}
                      onChange={(e) => setFaForm((p) => ({ ...p, appliedBy: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    >
                      {SEASON_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">Purpose / Ration Goal</span>
                  <input
                    type="text"
                    placeholder="e.g. Mid-stage biomass growth"
                    value={faForm.purpose}
                    onChange={(e) => setFaForm((p) => ({ ...p, purpose: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">Notes</span>
                  <textarea
                    rows={2}
                    placeholder="Feeding response, tray leftover, weather note..."
                    value={faForm.notes}
                    onChange={(e) => setFaForm((p) => ({ ...p, notes: e.target.value }))}
                    className="w-full rounded-xl border border-ink/15 bg-cream/40 px-3 py-2 text-xs outline-none focus:border-emerald"
                  />
                </label>

                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald/20 bg-sage/55 px-3 py-2 text-[11px] font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={faForm.syncToAccount}
                    onChange={(e) =>
                      setFaForm((p) => ({ ...p, syncToAccount: e.target.checked }))
                    }
                    className="size-3.5 accent-emerald"
                  />
                  Auto-add cost to Financial Account (Inputs → Feed)
                </label>

                <button
                  type="submit"
                  className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-ink text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Save {faForm.feedType}
                </button>
              </form>

              <div className="space-y-4 lg:col-span-7">
                {/* Summary KPIs + breakdown by feed type */}
                <div className="rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-ink">
                      Feed Application Summary ({analytics.feedApps.length} logs)
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-extrabold text-ink">
                        {analytics.feedAppTotalKg.toFixed(0)} kg
                      </span>
                      <span className="rounded-full bg-sage px-2.5 py-0.5 text-xs font-extrabold text-emerald">
                        {formatINR(analytics.feedAppTotalCost)}
                      </span>
                      {analytics.feedAppAvgCostPerKg > 0 && (
                        <span className="rounded-full bg-amber/20 px-2.5 py-0.5 text-xs font-extrabold text-amber-900">
                          {formatINR(analytics.feedAppAvgCostPerKg)}/kg
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {analytics.feedAppByType.map((item, idx) => (
                      <div
                        key={item.type}
                        className={`rounded-xl border p-2.5 ${
                          item.count > 0
                            ? "border-emerald/25 bg-sage/55"
                            : "border-ink/8 bg-cream/40"
                        }`}
                      >
                        <p className="truncate text-[10px] font-bold text-ink/70">
                          {idx + 1}. {item.type}
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-ink">
                          {item.kg.toFixed(0)} kg
                        </p>
                        <p className="text-[10px] text-ink/55">
                          {formatINR(item.cost)} · {item.count} log(s)
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Feed Quantity Trend */}
                <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                  <h3 className="text-sm font-bold text-ink">Feed Quantity Trend (kg)</h3>
                  <LineAreaChart
                    data={analytics.feedAppSeries}
                    yFormatter={(v) => `${Math.round(v)} kg`}
                    series={[{ key: "kg", label: "Feed (kg)", color: "#d97706" }]}
                    emptyText="Log feed applications to plot feeding volume over the season."
                  />
                </div>

                {/* Feed Application History */}
                <div className="space-y-2.5 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                  <h3 className="text-sm font-bold text-ink">
                    Feeding History ({analytics.feedApps.length})
                  </h3>
                  {analytics.feedApps.length === 0 ? (
                    <p className="py-10 text-center text-xs text-ink/50">
                      No feed applications logged yet for this season.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {[...analytics.feedApps].reverse().map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-start justify-between gap-3 rounded-2xl border border-ink/8 bg-cream/50 p-3.5"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-ink">
                                {entry.brandName || entry.feedType}
                              </span>
                              <span className="rounded-full bg-amber/20 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                {entry.feedType}
                                {entry.subType ? ` · ${entry.subType}` : ""}
                              </span>
                              <span className="rounded-full bg-sage px-2 py-0.5 text-[10px] font-bold text-emerald">
                                {Number(entry.quantityKg) || 0} kg
                              </span>
                              {entry.bags ? (
                                <span className="rounded-full bg-ink/8 px-2 py-0.5 text-[10px] font-semibold text-ink/70">
                                  {entry.bags} bags
                                </span>
                              ) : null}
                              {entry.proteinPct ? (
                                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                                  {entry.proteinPct}% CP
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-1 text-[11px] text-ink/60">
                              {formatShortDate(entry.date)}
                              {entry.time ? ` • ${entry.time}` : ""}
                              {entry.appliedBy ? ` • ${entry.appliedBy}` : ""}
                              {entry.purpose ? ` • ${entry.purpose}` : ""}
                            </p>
                            {entry.notes && (
                              <p className="mt-1 text-[11px] text-ink/50 italic">{entry.notes}</p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {Number(entry.cost) > 0 && (
                              <span className="text-xs font-extrabold text-red-600">
                                {formatINR(entry.cost)}
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label="Delete feed application"
                              onClick={() => handleDeleteFeedApp(entry)}
                              className="grid size-7 place-items-center rounded-lg text-ink/40 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════ TAB 2: WATER APPLICATION (EXACT 7 TYPES) ══════════════════ */}
          {activeTab === "water-app" && (
            <div className="grid gap-5 lg:grid-cols-12">
              <form
                onSubmit={handleAddWaterApp}
                className="space-y-3.5 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs lg:col-span-5"
              >
                <div>
                  <h2 className="text-base font-bold text-ink">Water Application</h2>
                  <p className="text-xs text-ink/55">
                    Select any of the 7 pond water application types below.
                  </p>
                </div>

                {/* 7 Exact Handwritten Application Types */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-ink/70">
                    1–7 Application Type
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {WATER_APP_TYPES.map((type, idx) => {
                      const active = waForm.type === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setWaForm((p) => ({ ...p, type }))}
                          className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
                            active
                              ? "bg-ink text-mint shadow-xs"
                              : "border border-ink/12 bg-cream text-ink/75 hover:border-emerald"
                          }`}
                        >
                          {idx + 1}. {type}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Liming Sub-types: CaO, CaCO₃, CaMg(CO₃)₂ */}
                {waForm.type === "Liming" && (
                  <div className="space-y-1.5 rounded-2xl border border-emerald/25 bg-sage/55 p-3">
                    <span className="block text-[11px] font-bold text-emerald">
                      Liming Type (Choose Formula)
                    </span>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                      {LIMING_SUBTYPES.map((sub) => {
                        const active = waForm.subType === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => setWaForm((p) => ({ ...p, subType: sub.id }))}
                            className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold transition-colors ${
                              active
                                ? "border-emerald bg-emerald text-white"
                                : "border-emerald/25 bg-white text-ink hover:border-emerald"
                            }`}
                          >
                            {sub.id}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Date</span>
                    <input
                      type="date"
                      value={waForm.date}
                      onChange={(e) => setWaForm((p) => ({ ...p, date: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Applied By</span>
                    <select
                      value={waForm.appliedBy}
                      onChange={(e) => setWaForm((p) => ({ ...p, appliedBy: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    >
                      {SEASON_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">
                    Product / Brand Name (Optional)
                  </span>
                  <input
                    type="text"
                    placeholder={
                      waForm.type === "Liming"
                        ? `e.g. ${waForm.subType} Lime`
                        : `e.g. ${waForm.type} brand`
                    }
                    value={waForm.itemName}
                    onChange={(e) => setWaForm((p) => ({ ...p, itemName: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                  />
                </label>

                <div className="grid grid-cols-3 gap-2.5">
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Qty</span>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="25"
                      value={waForm.quantity}
                      onChange={(e) => setWaForm((p) => ({ ...p, quantity: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Unit</span>
                    <input
                      type="text"
                      placeholder="kg / L"
                      value={waForm.unit}
                      onChange={(e) => setWaForm((p) => ({ ...p, unit: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Cost (₹)</span>
                    <input
                      type="number"
                      min="0"
                      placeholder="1500"
                      value={waForm.cost}
                      onChange={(e) => setWaForm((p) => ({ ...p, cost: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>
                </div>

                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">Purpose / Notes</span>
                  <textarea
                    rows={2}
                    placeholder="Reason, dosage or doctor remarks..."
                    value={waForm.purpose}
                    onChange={(e) => setWaForm((p) => ({ ...p, purpose: e.target.value }))}
                    className="w-full rounded-xl border border-ink/15 bg-cream/40 px-3 py-2 text-xs outline-none focus:border-emerald"
                  />
                </label>

                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald/20 bg-sage/55 px-3 py-2 text-[11px] font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={waForm.syncToAccount}
                    onChange={(e) =>
                      setWaForm((p) => ({ ...p, syncToAccount: e.target.checked }))
                    }
                    className="size-3.5 accent-emerald"
                  />
                  Auto-add cost to Financial Account (Inputs → {waForm.type})
                </label>

                <button
                  type="submit"
                  className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-ink text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Save {waForm.type}
                </button>
              </form>

              <div className="space-y-4 lg:col-span-7">
                {/* Summary of all 7 Water Application types */}
                <div className="rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-ink">
                      Water Application Summary (All 7 Types)
                    </h3>
                    <span className="rounded-full bg-sage px-2.5 py-0.5 text-xs font-extrabold text-emerald">
                      Total {formatINR(analytics.waterAppTotalCost)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {analytics.waterAppByType.map((item, idx) => (
                      <div
                        key={item.type}
                        className={`rounded-xl border p-2.5 ${
                          item.count > 0
                            ? "border-emerald/25 bg-sage/55"
                            : "border-ink/8 bg-cream/40"
                        }`}
                      >
                        <p className="truncate text-[10px] font-bold text-ink/70">
                          {idx + 1}. {item.type}
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-ink">
                          {formatINR(item.cost)}
                        </p>
                        <p className="text-[10px] text-ink/50">{item.count} dose(s)</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* History */}
                <div className="space-y-2.5 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                  <h3 className="text-sm font-bold text-ink">
                    Application History ({analytics.waterApps.length})
                  </h3>
                  {analytics.waterApps.length === 0 ? (
                    <p className="py-10 text-center text-xs text-ink/50">
                      No water applications logged yet for this season.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {[...analytics.waterApps].reverse().map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-start justify-between gap-3 rounded-2xl border border-ink/8 bg-cream/50 p-3.5"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-ink">{entry.itemName}</span>
                              <span className="rounded-full bg-sage px-2 py-0.5 text-[10px] font-bold text-emerald">
                                {entry.type}
                                {entry.subType ? ` · ${entry.subType}` : ""}
                              </span>
                              <span className="rounded-full bg-ink/8 px-2 py-0.5 text-[10px] font-semibold text-ink/70">
                                {entry.appliedBy}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-ink/60">
                              {formatShortDate(entry.date)}
                              {entry.quantity ? ` • ${entry.quantity} ${entry.unit}` : ""}
                              {entry.purpose ? ` • ${entry.purpose}` : ""}
                            </p>
                            {entry.notes && (
                              <p className="mt-1 text-[11px] text-ink/50 italic">{entry.notes}</p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {Number(entry.cost) > 0 && (
                              <span className="text-xs font-extrabold text-red-600">
                                {formatINR(entry.cost)}
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label="Delete water application"
                              onClick={() => handleDeleteWaterApp(entry)}
                              className="grid size-7 place-items-center rounded-lg text-ink/40 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════ TAB 3: WATER PARAMETER (pH, AMMONIA, HARDNESS) ══════════════════ */}
          {activeTab === "water-params" && (
            <div className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-12">
                <form
                  onSubmit={handleAddWaterParam}
                  className="space-y-3.5 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs lg:col-span-5"
                >
                  <div>
                    <h2 className="text-base font-bold text-ink">Water Parameter</h2>
                    <p className="text-xs text-ink/55">
                      Core readings: <strong>1. pH</strong>, <strong>2. Ammonia</strong>,{" "}
                      <strong>3. Hardness</strong>.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block text-xs">
                      <span className="mb-1 block font-semibold text-ink/70">Date</span>
                      <input
                        type="date"
                        value={wpForm.date}
                        onChange={(e) => setWpForm((p) => ({ ...p, date: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                      />
                    </label>
                    <label className="block text-xs">
                      <span className="mb-1 block font-semibold text-ink/70">Time Slot</span>
                      <select
                        value={wpForm.time}
                        onChange={(e) => setWpForm((p) => ({ ...p, time: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                      >
                        {WATER_TIME_SLOTS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {/* Primary 3 Handwritten Parameters */}
                  <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-emerald/25 bg-sage/50 p-3">
                    {CORE_WATER_PARAM_KEYS.map((key, idx) => {
                      const m = WATER_PARAM_META[key];
                      return (
                        <label key={m.key} className="block text-xs">
                          <span className="mb-1 block font-bold text-ink">
                            {idx + 1}. {m.short}
                            {m.unit ? (
                              <span className="block text-[9px] font-medium text-ink/55">
                                ({m.unit})
                              </span>
                            ) : (
                              <span className="block text-[9px] font-medium text-ink/55">
                                (6.8–8.2)
                              </span>
                            )}
                          </span>
                          <input
                            type="number"
                            step={m.step}
                            placeholder={`${m.optMin}–${m.optMax}`}
                            value={wpForm[m.key]}
                            onChange={(e) =>
                              setWpForm((p) => ({ ...p, [m.key]: e.target.value }))
                            }
                            className="h-10 w-full rounded-xl border border-emerald/30 bg-white px-2.5 text-xs font-bold outline-none focus:border-emerald"
                          />
                        </label>
                      );
                    })}
                  </div>

                  {/* Optional Extra Parameters */}
                  <button
                    type="button"
                    onClick={() => setShowExtraWaterParams((v) => !v)}
                    className="flex w-full items-center justify-between rounded-xl border border-ink/10 bg-cream/60 px-3 py-2 text-[11px] font-bold text-ink/70 hover:border-emerald"
                  >
                    <span>Optional: DO, Temp, Secchi, Alkalinity, Salinity</span>
                    <ChevronDown
                      className={`size-3.5 transition-transform ${
                        showExtraWaterParams ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {showExtraWaterParams && (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {EXTRA_WATER_PARAM_KEYS.map((key) => {
                        const m = WATER_PARAM_META[key];
                        return (
                          <label key={m.key} className="block text-xs">
                            <span className="mb-1 block font-semibold text-ink/70">
                              {m.short} {m.unit ? `(${m.unit})` : ""}
                            </span>
                            <input
                              type="number"
                              step={m.step}
                              placeholder={`${m.optMin}–${m.optMax}`}
                              value={wpForm[m.key]}
                              onChange={(e) =>
                                setWpForm((p) => ({ ...p, [m.key]: e.target.value }))
                              }
                              className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                            />
                          </label>
                        );
                      })}
                    </div>
                  )}

                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Remarks / Notes</span>
                    <textarea
                      rows={2}
                      placeholder="Water color, plankton, weather, fish behavior..."
                      value={wpForm.notes}
                      onChange={(e) => setWpForm((p) => ({ ...p, notes: e.target.value }))}
                      className="w-full rounded-xl border border-ink/15 bg-cream/40 px-3 py-2 text-xs outline-none focus:border-emerald"
                    />
                  </label>

                  <button
                    type="submit"
                    className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-ink text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Save Water Reading
                  </button>
                </form>

                {/* Latest Reading Status Bars + Trend Graph */}
                <div className="space-y-4 lg:col-span-7">
                  <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-ink">
                        Latest Water Check{" "}
                        {analytics.latestWater
                          ? `(${formatShortDate(analytics.latestWater.date)})`
                          : ""}
                      </h3>
                      {analytics.waterHealthScore != null && (
                        <span
                          className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${
                            analytics.waterHealthScore >= 80
                              ? "bg-emerald/15 text-emerald"
                              : analytics.waterHealthScore >= 55
                                ? "bg-amber/25 text-amber-900"
                                : "bg-red-100 text-red-700"
                          }`}
                        >
                          Score {analytics.waterHealthScore}/100
                        </span>
                      )}
                    </div>
                    {!analytics.latestWater ? (
                      <p className="py-8 text-center text-xs text-ink/50">
                        Enter pH, Ammonia &amp; Hardness to see optimal-range status bars.
                      </p>
                    ) : (
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {[...CORE_WATER_PARAM_KEYS, "dissolvedOxygen", "tempC", "transparencyCm"].map(
                          (key) => {
                            const m = WATER_PARAM_META[key];
                            return (
                              <WaterParamBar
                                key={m.key}
                                label={m.label}
                                value={analytics.latestWater[m.key]}
                                unit={m.unit}
                                optMin={m.optMin}
                                optMax={m.optMax}
                                chartMin={m.chartMin}
                                chartMax={m.chartMax}
                                level={analytics.waterChecks[m.key]?.level || "missing"}
                              />
                            );
                          },
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-ink">Parameter Trend Graph</h3>
                      <div className="flex flex-wrap gap-1.5">
                        {[...CORE_WATER_PARAM_KEYS, "dissolvedOxygen", "tempC"].map((key) => {
                          const m = WATER_PARAM_META[key];
                          return (
                            <button
                              key={m.key}
                              type="button"
                              onClick={() => setWaterChartMetric(m.key)}
                              className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                                waterChartMetric === m.key
                                  ? "bg-ink text-mint"
                                  : "border border-ink/12 bg-cream text-ink/70"
                              }`}
                            >
                              {m.short}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <LineAreaChart
                      data={waterChartData}
                      yFormatter={(v) =>
                        `${Number(v).toFixed(
                          waterMetricMeta.key === "ammonia"
                            ? 2
                            : waterMetricMeta.key === "hardness"
                              ? 0
                              : 1,
                        )}${waterMetricMeta.unit ? ` ${waterMetricMeta.unit}` : ""}`
                      }
                      targetBand={{
                        min: waterMetricMeta.optMin,
                        max: waterMetricMeta.optMax,
                        label: `Ideal ${waterMetricMeta.optMin}–${waterMetricMeta.optMax}`,
                      }}
                      series={[
                        {
                          key: "val",
                          label: waterMetricMeta.label,
                          color: waterMetricMeta.color,
                        },
                      ]}
                    />
                  </div>
                </div>
              </div>

              {/* Readings Table */}
              <div className="overflow-hidden rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                <h3 className="mb-3 text-sm font-bold text-ink">Water Parameter Log</h3>
                {analytics.waterParams.length === 0 ? (
                  <p className="py-6 text-center text-xs text-ink/50">No readings logged yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-ink/10 text-[10px] font-bold text-ink/55 uppercase">
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 pr-3 text-emerald">1. pH</th>
                          <th className="py-2 pr-3 text-emerald">2. Ammonia</th>
                          <th className="py-2 pr-3 text-emerald">3. Hardness</th>
                          <th className="py-2 pr-3">DO</th>
                          <th className="py-2 pr-3">Temp</th>
                          <th className="py-2 pr-3">Notes</th>
                          <th className="py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-ink/6">
                        {[...analytics.waterParams].reverse().map((p) => (
                          <tr key={p.id}>
                            <td className="py-2.5 pr-3 font-semibold text-ink whitespace-nowrap">
                              {formatShortDate(p.date)}
                            </td>
                            <td className="py-2.5 pr-3 font-bold">{p.ph || "—"}</td>
                            <td className="py-2.5 pr-3 font-bold">{p.ammonia || "—"}</td>
                            <td className="py-2.5 pr-3 font-bold">
                              {p.hardness ? `${p.hardness} ppm` : "—"}
                            </td>
                            <td className="py-2.5 pr-3">{p.dissolvedOxygen || "—"}</td>
                            <td className="py-2.5 pr-3">{p.tempC ? `${p.tempC}°C` : "—"}</td>
                            <td className="max-w-[200px] truncate py-2.5 pr-3 text-ink/60">
                              {p.notes || "—"}
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                aria-label="Delete reading"
                                onClick={() => handleDeleteWaterParam(p.id)}
                                className="inline-grid size-7 place-items-center rounded-lg text-ink/40 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ══════════════════ TAB 4: SAMPLING DETAILS (EXACT 5 FIELDS) ══════════════════ */}
          {activeTab === "sampling" && (
            <div className="space-y-5">
              {/* Exact KPI Row */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-ink/10 bg-paper p-4 shadow-xs">
                  <p className="text-[11px] font-semibold text-ink/55">1. ABW (gm)</p>
                  <p className="mt-0.5 text-xl font-extrabold text-ink">
                    {analytics.currentAvgWeightG.toFixed(0)} g
                  </p>
                </div>
                <div className="rounded-2xl border border-ink/10 bg-paper p-4 shadow-xs">
                  <p className="text-[11px] font-semibold text-ink/55">2. Total Weight Gain</p>
                  <p className="mt-0.5 text-xl font-extrabold text-emerald">
                    +{analytics.totalWeightGainG.toFixed(0)} g
                  </p>
                </div>
                <div className="rounded-2xl border border-ink/10 bg-paper p-4 shadow-xs">
                  <p className="text-[11px] font-semibold text-ink/55">3. Estimated SR</p>
                  <p className="mt-0.5 text-xl font-extrabold text-ink">
                    {analytics.currentSurvivalPct.toFixed(0)}%
                    <span className="ml-1 text-[11px] font-semibold text-ink/50">
                      ({analytics.estimatedFishAlive.toLocaleString("en-IN")})
                    </span>
                  </p>
                </div>
                <div className="rounded-2xl border border-emerald/25 bg-ink p-4 text-cream shadow-xs">
                  <p className="text-[11px] font-semibold text-cream/65">4. Est. Biomass (kg)</p>
                  <p className="mt-0.5 text-xl font-extrabold text-mint">
                    {analytics.estCurrentBiomassKg.toFixed(0)} kg
                    {analytics.fcr && (
                      <span className="ml-1.5 text-[11px] font-semibold text-cream/75">
                        FCR {analytics.fcr.toFixed(2)}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="grid gap-5 lg:grid-cols-12">
                <form
                  onSubmit={handleAddSampling}
                  className="space-y-3.5 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs lg:col-span-5"
                >
                  <div>
                    <h2 className="text-base font-bold text-ink">Sampling Details</h2>
                    <p className="text-xs text-ink/55">
                      Previous ABW: <strong>{previousAbwG} gm</strong> • Stocked:{" "}
                      <strong>{analytics.stockedCount.toLocaleString("en-IN")} fish</strong>
                    </p>
                  </div>

                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">Sampling Date</span>
                    <input
                      type="date"
                      value={spForm.date}
                      onChange={(e) => setSpForm((p) => ({ ...p, date: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>

                  {/* Exact 5 Handwritten Sampling Fields */}
                  <div className="space-y-3 rounded-2xl border border-emerald/25 bg-sage/50 p-3.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block text-xs">
                        <span className="mb-1 block font-bold text-ink">1. ABW (gm) *</span>
                        <input
                          type="number"
                          step="0.5"
                          placeholder="e.g. 420"
                          value={spForm.avgWeightG}
                          onChange={(e) => handleAbwChange(e.target.value)}
                          className="h-10 w-full rounded-xl border border-emerald/30 bg-white px-3 text-xs font-bold outline-none focus:border-emerald"
                        />
                      </label>
                      <label className="block text-xs">
                        <span className="mb-1 block font-bold text-ink">2. Weight gain (g)</span>
                        <input
                          type="number"
                          step="0.5"
                          placeholder="Auto"
                          value={spForm.weightGainG}
                          onChange={(e) =>
                            setSpForm((p) => ({
                              ...p,
                              weightGainG: e.target.value,
                              weightGainManual: true,
                            }))
                          }
                          className="h-10 w-full rounded-xl border border-emerald/30 bg-white px-3 text-xs font-bold outline-none focus:border-emerald"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block text-xs">
                        <span className="mb-1 block font-bold text-ink">3. Estimated SR (%)</span>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.5"
                          value={spForm.estSurvivalPct}
                          onChange={(e) =>
                            setSpForm((p) => ({ ...p, estSurvivalPct: e.target.value }))
                          }
                          className="h-10 w-full rounded-xl border border-emerald/30 bg-white px-3 text-xs font-bold outline-none focus:border-emerald"
                        />
                      </label>
                      <div className="text-xs">
                        <span className="mb-1 block font-bold text-ink">4. Est. Biomass (kg)</span>
                        <div className="flex h-10 items-center rounded-xl border border-emerald/30 bg-ink px-3 text-xs font-extrabold text-mint">
                          {liveSamplingBiomassKg > 0
                            ? `${liveSamplingBiomassKg.toFixed(1)} kg`
                            : "Auto"}
                        </div>
                      </div>
                    </div>

                    <label className="block text-xs">
                      <span className="mb-1 block font-bold text-ink">5. Remarks</span>
                      <textarea
                        rows={2}
                        placeholder="Fish health, gill color, uniformity, feeding response..."
                        value={spForm.remarks}
                        onChange={(e) => setSpForm((p) => ({ ...p, remarks: e.target.value }))}
                        className="w-full rounded-xl border border-emerald/30 bg-white px-3 py-2 text-xs outline-none focus:border-emerald"
                      />
                    </label>
                  </div>

                  {/* Optional Extra Details for FCR */}
                  <button
                    type="button"
                    onClick={() => setShowExtraSampling((v) => !v)}
                    className="flex w-full items-center justify-between rounded-xl border border-ink/10 bg-cream/60 px-3 py-2 text-[11px] font-bold text-ink/70 hover:border-emerald"
                  >
                    <span>Optional: Sample Count, Feed Given (FCR), Mortality</span>
                    <ChevronDown
                      className={`size-3.5 transition-transform ${
                        showExtraSampling ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {showExtraSampling && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block text-xs">
                        <span className="mb-1 block font-semibold text-ink/70">Sample Count</span>
                        <input
                          type="number"
                          min="1"
                          value={spForm.sampleCount}
                          onChange={(e) =>
                            setSpForm((p) => ({ ...p, sampleCount: e.target.value }))
                          }
                          className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                        />
                      </label>
                      <label className="block text-xs">
                        <span className="mb-1 block font-semibold text-ink/70">
                          Feed Given (kg)
                        </span>
                        <input
                          type="number"
                          min="0"
                          placeholder="For FCR"
                          value={spForm.feedGivenKg}
                          onChange={(e) =>
                            setSpForm((p) => ({ ...p, feedGivenKg: e.target.value }))
                          }
                          className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                        />
                      </label>
                      <label className="block text-xs">
                        <span className="mb-1 block font-semibold text-ink/70">Mortality</span>
                        <input
                          type="number"
                          min="0"
                          value={spForm.mortalityCount}
                          onChange={(e) =>
                            setSpForm((p) => ({ ...p, mortalityCount: e.target.value }))
                          }
                          className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                        />
                      </label>
                      <label className="block text-xs">
                        <span className="mb-1 block font-semibold text-ink/70">Health Status</span>
                        <select
                          value={spForm.healthStatus}
                          onChange={(e) =>
                            setSpForm((p) => ({ ...p, healthStatus: e.target.value }))
                          }
                          className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                        >
                          {HEALTH_STATUSES.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-ink text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Save Sampling Details
                  </button>
                </form>

                {/* Growth & Biomass Charts */}
                <div className="space-y-4 lg:col-span-7">
                  <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                    <h3 className="text-sm font-bold text-ink">1. ABW (gm) Growth Curve</h3>
                    <LineAreaChart
                      data={analytics.samplingSeries}
                      yFormatter={(v) => `${Math.round(v)}g`}
                      series={[{ key: "avgWeightG", label: "ABW (gm)", color: "#0b7a53" }]}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-4 shadow-xs">
                      <h3 className="text-sm font-bold text-ink">2. Weight Gain (g)</h3>
                      <LineAreaChart
                        height={190}
                        data={analytics.samplingSeries.filter((x) => !x.isInitial)}
                        yFormatter={(v) => `${Math.round(v)}g`}
                        series={[{ key: "weightGainG", label: "Gain (g)", color: "#d97706" }]}
                      />
                    </div>
                    <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-4 shadow-xs">
                      <h3 className="text-sm font-bold text-ink">4. Est. Biomass (kg)</h3>
                      <LineAreaChart
                        height={190}
                        data={analytics.samplingSeries}
                        yFormatter={(v) => `${Math.round(v)}kg`}
                        series={[
                          { key: "estBiomassKg", label: "Biomass (kg)", color: "#0284c7" },
                        ]}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Exact 5-Column Sampling Table */}
              <div className="overflow-hidden rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                <h3 className="mb-3 text-sm font-bold text-ink">Sampling Details Log</h3>
                {analytics.samplingSeries.filter((x) => !x.isInitial).length === 0 ? (
                  <p className="py-6 text-center text-xs text-ink/50">
                    No sampling records added yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-ink/10 text-[10px] font-bold text-ink/55 uppercase">
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 pr-3 text-emerald">1. ABW (gm)</th>
                          <th className="py-2 pr-3 text-emerald">2. Weight Gain (g)</th>
                          <th className="py-2 pr-3 text-emerald">3. Estimated SR</th>
                          <th className="py-2 pr-3 text-emerald">4. Est. Biomass (kg)</th>
                          <th className="py-2 pr-3 text-emerald">5. Remarks</th>
                          <th className="py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-ink/6">
                        {[...analytics.samplingSeries]
                          .filter((x) => !x.isInitial)
                          .reverse()
                          .map((sp) => (
                            <tr key={sp.id}>
                              <td className="py-2.5 pr-3 font-semibold text-ink whitespace-nowrap">
                                {formatShortDate(sp.date)}
                              </td>
                              <td className="py-2.5 pr-3 font-bold">{sp.avgWeightG} g</td>
                              <td className="py-2.5 pr-3 font-bold text-emerald">
                                {sp.weightGainG >= 0 ? "+" : ""}
                                {sp.weightGainG} g
                              </td>
                              <td className="py-2.5 pr-3 font-semibold">{sp.survivalPct}%</td>
                              <td className="py-2.5 pr-3 font-bold">
                                {sp.estBiomassKg.toFixed(1)} kg
                              </td>
                              <td className="max-w-[220px] truncate py-2.5 pr-3 text-ink/65">
                                {sp.remarks || "—"}
                              </td>
                              <td className="py-2.5 text-right">
                                <button
                                  type="button"
                                  aria-label="Delete sampling record"
                                  onClick={() => handleDeleteSampling(sp.id)}
                                  className="inline-grid size-7 place-items-center rounded-lg text-ink/40 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ══════════════════ TAB 5: POND OVERVIEW ══════════════════ */}
          {activeTab === "pond-overview" && (
            <div className="space-y-5">
              {/* Pond Profile Card */}
              <div className="rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold tracking-wider text-emerald uppercase">
                      Pond Profile • Active Season
                    </p>
                    <h2 className="mt-0.5 text-lg font-extrabold text-ink sm:text-xl">
                      {activeSeason.pondName}
                    </h2>
                    <p className="mt-0.5 text-xs text-ink/60">
                      {activeSeason.name} • {activeSeason.species}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-sage px-3 py-1 text-xs font-bold text-emerald">
                      {activeSeason.pondAreaDecimal} {activeSeason.areaUnit}
                    </span>
                    <span className="rounded-full bg-ink/8 px-3 py-1 text-xs font-bold text-ink/75">
                      {analytics.seasonDaysElapsed} days elapsed
                    </span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                  <div className="rounded-2xl border border-ink/8 bg-cream/60 p-3">
                    <p className="text-[10px] font-semibold text-ink/55">Stocked Fish</p>
                    <p className="mt-0.5 text-sm font-extrabold text-ink">
                      {analytics.stockedCount.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-ink/8 bg-cream/60 p-3">
                    <p className="text-[10px] font-semibold text-ink/55">Est. Alive</p>
                    <p className="mt-0.5 text-sm font-extrabold text-emerald">
                      {Math.round(analytics.estimatedFishAlive).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-ink/8 bg-cream/60 p-3">
                    <p className="text-[10px] font-semibold text-ink/55">Initial ABW</p>
                    <p className="mt-0.5 text-sm font-extrabold text-ink">
                      {analytics.initialAvgWeightG.toFixed(0)} g
                    </p>
                  </div>
                  <div className="rounded-2xl border border-ink/8 bg-cream/60 p-3">
                    <p className="text-[10px] font-semibold text-ink/55">Current ABW</p>
                    <p className="mt-0.5 text-sm font-extrabold text-ink">
                      {analytics.currentAvgWeightG.toFixed(0)} g
                    </p>
                  </div>
                  <div className="rounded-2xl border border-ink/8 bg-cream/60 p-3">
                    <p className="text-[10px] font-semibold text-ink/55">Est. Biomass</p>
                    <p className="mt-0.5 text-sm font-extrabold text-ink">
                      {analytics.estCurrentBiomassKg.toFixed(0)} kg
                    </p>
                  </div>
                  <div className="rounded-2xl border border-ink/8 bg-cream/60 p-3">
                    <p className="text-[10px] font-semibold text-ink/55">Survival / FCR</p>
                    <p className="mt-0.5 text-sm font-extrabold text-ink">
                      {analytics.currentSurvivalPct.toFixed(0)}%
                      {analytics.fcr ? (
                        <span className="ml-1 text-emerald">· {analytics.fcr.toFixed(2)}</span>
                      ) : null}
                    </p>
                  </div>
                </div>
              </div>

              {/* 4 Operational Quick-Jump Cards */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <button
                  type="button"
                  onClick={() => setActiveTab("feed-app")}
                  className="rounded-2xl border border-ink/10 bg-paper p-4 text-left transition-colors hover:border-emerald"
                >
                  <p className="text-[11px] font-bold text-amber-700 uppercase">
                    Feed Application
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-ink">
                    {analytics.feedAppTotalKg.toFixed(0)} kg
                    <span className="ml-1.5 text-xs font-bold text-ink/55">
                      ({analytics.feedApps.length} logs)
                    </span>
                  </p>
                  <p className="mt-1 text-[11px] text-ink/55">
                    Spend {formatINR(analytics.feedAppTotalCost)}
                    {analytics.feedAppAvgCostPerKg > 0
                      ? ` • ${formatINR(analytics.feedAppAvgCostPerKg)}/kg`
                      : ""}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("water-app")}
                  className="rounded-2xl border border-ink/10 bg-paper p-4 text-left transition-colors hover:border-emerald"
                >
                  <p className="text-[11px] font-bold text-emerald uppercase">
                    Water Application
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-ink">
                    {analytics.waterApps.length} logs
                    <span className="ml-1.5 text-xs font-bold text-ink/55">
                      ({formatINR(analytics.waterAppTotalCost)})
                    </span>
                  </p>
                  <p className="mt-1 text-[11px] text-ink/55">
                    Liming, Salt + KMnO₄, Probiotic, Minerals &amp; more
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("water-params")}
                  className="rounded-2xl border border-ink/10 bg-paper p-4 text-left transition-colors hover:border-emerald"
                >
                  <p className="text-[11px] font-bold text-sky-700 uppercase">
                    Water Parameter
                  </p>
                  <p className="mt-1 text-sm font-extrabold text-ink">
                    {analytics.latestWater
                      ? `pH ${analytics.latestWater.ph || "—"} • NH₃ ${analytics.latestWater.ammonia || "—"} • Hard. ${analytics.latestWater.hardness || "—"}`
                      : "No readings yet"}
                  </p>
                  <p className="mt-1 text-[11px] text-ink/55">
                    Water Score:{" "}
                    {analytics.waterHealthScore != null
                      ? `${analytics.waterHealthScore}/100`
                      : "No data"}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("sampling")}
                  className="rounded-2xl border border-ink/10 bg-paper p-4 text-left transition-colors hover:border-emerald"
                >
                  <p className="text-[11px] font-bold text-emerald uppercase">
                    Sampling Details
                  </p>
                  <p className="mt-1 text-sm font-extrabold text-ink">
                    ABW {analytics.currentAvgWeightG.toFixed(0)}g • SR{" "}
                    {analytics.currentSurvivalPct.toFixed(0)}%
                  </p>
                  <p className="mt-1 text-[11px] text-ink/55">
                    Gain +{analytics.totalWeightGainG.toFixed(0)}g total •{" "}
                    {analytics.samplings.length} checks
                  </p>
                </button>
              </div>

              {/* Latest Pond Water Health Bars + Recent Activity Timeline */}
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs lg:col-span-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-ink">Latest Pond Water Status</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        analytics.waterHealthScore == null
                          ? "bg-ink/8 text-ink/60"
                          : analytics.waterHealthScore >= 80
                            ? "bg-sage text-emerald"
                            : analytics.waterHealthScore >= 55
                              ? "bg-amber/20 text-amber-900"
                              : "bg-red-100 text-red-700"
                      }`}
                    >
                      {analytics.waterHealthScore != null
                        ? `${analytics.waterHealthScore}/100`
                        : "Pending"}
                    </span>
                  </div>
                  {analytics.latestWater ? (
                    <div className="space-y-3">
                      {["ph", "ammonia", "hardness", "dissolvedOxygen", "tempC"]
                        .filter(
                          (k) =>
                            analytics.latestWater[k] !== "" &&
                            analytics.latestWater[k] != null,
                        )
                        .map((k) => {
                          const m = WATER_PARAM_META[k];
                          const check = analytics.waterChecks?.[k];
                          return (
                            <WaterParamBar
                              key={m.key}
                              label={m.label}
                              value={analytics.latestWater[m.key]}
                              unit={m.unit}
                              optMin={m.optMin}
                              optMax={m.optMax}
                              chartMin={m.chartMin}
                              chartMax={m.chartMax}
                              level={check?.level || "optimal"}
                            />
                          );
                        })}
                    </div>
                  ) : (
                    <p className="py-10 text-center text-xs text-ink/50">
                      Add pH, Ammonia &amp; Hardness readings in Water Parameter to monitor pond status.
                    </p>
                  )}
                </div>

                <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs lg:col-span-7">
                  <h3 className="text-base font-bold text-ink">Recent Pond Activity</h3>
                  {recentPondActivity.length === 0 ? (
                    <p className="py-10 text-center text-xs text-ink/50">
                      No pond logs recorded yet. Start from Feed Application, Water Application, Water Parameter, or Sampling Details.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {recentPondActivity.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveTab(item.tab)}
                          className="flex w-full items-start justify-between gap-3 rounded-2xl border border-ink/8 bg-cream/45 px-3.5 py-2.5 text-left transition-colors hover:border-emerald"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${item.badgeClass}`}
                              >
                                {item.kind}
                              </span>
                              <span className="truncate text-xs font-bold text-ink">
                                {item.title}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-ink/60">
                              {item.detail}
                            </p>
                          </div>
                          <span className="shrink-0 text-[11px] font-semibold text-ink/50">
                            {formatShortDate(item.date)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Pond Growth + Feed Charts */}
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                  <h3 className="text-base font-bold text-ink">Pond ABW (gm) Growth Curve</h3>
                  <LineAreaChart
                    data={analytics.samplingSeries}
                    yFormatter={(v) => `${Math.round(v)}g`}
                    series={[{ key: "avgWeightG", label: "ABW (gm)", color: "#0b7a53" }]}
                    emptyText="Add sampling records to plot the pond ABW growth curve."
                  />
                </div>
                <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                  <h3 className="text-base font-bold text-ink">Pond Feed Application (kg)</h3>
                  <LineAreaChart
                    data={analytics.feedAppSeries}
                    yFormatter={(v) => `${Math.round(v)} kg`}
                    series={[{ key: "kg", label: "Feed (kg)", color: "#d97706" }]}
                    emptyText="Add feed logs to plot pond feeding trend."
                  />
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════ TAB 6: FARM OVERVIEW ══════════════════ */}
          {activeTab === "farm-overview" && (
            <div className="space-y-5">
              {/* Farm-Wide Summary Across All Ponds / Seasons */}
              <div className="rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold tracking-wider text-emerald uppercase">
                      All Ponds &amp; Seasons Combined
                    </p>
                    <h2 className="text-base font-extrabold text-ink sm:text-lg">
                      Farm-Wide Performance Summary
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span className="rounded-full bg-sage px-2.5 py-1 text-emerald">
                      {farmAnalytics.activeSeasons} Active
                    </span>
                    <span className="rounded-full bg-sky-100 px-2.5 py-1 text-sky-700">
                      {farmAnalytics.harvestedSeasons} Harvested
                    </span>
                    <span className="rounded-full bg-amber/20 px-2.5 py-1 text-amber-900">
                      {farmAnalytics.planningSeasons} Planning
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                  <div className="rounded-2xl border border-red-200/70 bg-red-50/70 p-3">
                    <p className="text-[10px] font-semibold text-red-700/80">Farm Inputs</p>
                    <p className="mt-0.5 text-base font-extrabold text-red-700">
                      {formatCompactINR(farmAnalytics.totalInvestment)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-emerald/25 bg-sage/65 p-3">
                    <p className="text-[10px] font-semibold text-emerald">Farm Sales</p>
                    <p className="mt-0.5 text-base font-extrabold text-emerald">
                      {formatCompactINR(farmAnalytics.totalRevenue)}
                    </p>
                  </div>
                  <div
                    className={`rounded-2xl border p-3 ${
                      farmAnalytics.isProfit
                        ? "border-emerald/30 bg-ink text-mint"
                        : "border-red-300 bg-red-600 text-white"
                    }`}
                  >
                    <p
                      className={`text-[10px] font-semibold ${
                        farmAnalytics.isProfit ? "text-cream/70" : "text-white/80"
                      }`}
                    >
                      Farm Net P/L
                    </p>
                    <p className="mt-0.5 text-base font-extrabold">
                      {farmAnalytics.isProfit ? "+" : ""}
                      {formatCompactINR(farmAnalytics.netProfitLoss)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-ink/10 bg-cream/65 p-3">
                    <p className="text-[10px] font-semibold text-ink/55">Farm ROI %</p>
                    <p
                      className={`mt-0.5 text-base font-extrabold ${
                        farmAnalytics.isProfit ? "text-emerald" : "text-red-600"
                      }`}
                    >
                      {farmAnalytics.roiPct >= 0 ? "+" : ""}
                      {farmAnalytics.roiPct.toFixed(1)}%
                    </p>
                  </div>
                  <div className="rounded-2xl border border-ink/10 bg-cream/65 p-3">
                    <p className="text-[10px] font-semibold text-ink/55">Total Feed Logged</p>
                    <p className="mt-0.5 text-base font-extrabold text-ink">
                      {farmAnalytics.totalFeedKg.toFixed(0)} kg
                    </p>
                  </div>
                  <div className="rounded-2xl border border-ink/10 bg-cream/65 p-3">
                    <p className="text-[10px] font-semibold text-ink/55">Avg Score / FCR</p>
                    <p className="mt-0.5 text-base font-extrabold text-ink">
                      {farmAnalytics.avgWaterScore != null
                        ? `${farmAnalytics.avgWaterScore}/100`
                        : "—"}
                      {farmAnalytics.avgFcr != null ? (
                        <span className="ml-1 text-[11px] font-bold text-emerald">
                          · {farmAnalytics.avgFcr.toFixed(2)}
                        </span>
                      ) : null}
                    </p>
                  </div>
                </div>
              </div>

              {/* Ponds / Seasons Comparison Table */}
              <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                <h3 className="text-base font-bold text-ink">
                  All Ponds &amp; Seasons ({farmAnalytics.totalSeasons})
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-ink/10 text-[10px] font-bold tracking-wider text-ink/50 uppercase">
                        <th className="py-2 pr-3">Pond / Season</th>
                        <th className="px-2 py-2">Area</th>
                        <th className="px-2 py-2">Status</th>
                        <th className="px-2 py-2 text-right">Inputs</th>
                        <th className="px-2 py-2 text-right">Sales</th>
                        <th className="px-2 py-2 text-right">Net P/L</th>
                        <th className="px-2 py-2 text-right">ROI</th>
                        <th className="px-2 py-2 text-right">Biomass</th>
                        <th className="py-2 pl-2 text-right">Water</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/8">
                      {farmAnalytics.seasonSummaries.map(({ season, analytics: sAn }) => {
                        const isSelected = season.id === activeSeason.id;
                        return (
                          <tr
                            key={season.id}
                            onClick={() => setSelectedSeasonId(season.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? "bg-sage/45" : "hover:bg-cream/60"
                            }`}
                          >
                            <td className="py-2.5 pr-3">
                              <p className="font-bold text-ink">{season.pondName}</p>
                              <p className="text-[11px] text-ink/55">{season.name}</p>
                            </td>
                            <td className="px-2 py-2.5 text-ink/70">
                              {season.pondAreaDecimal} {season.areaUnit}
                            </td>
                            <td className="px-2 py-2.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  season.status === "Active"
                                    ? "bg-emerald/15 text-emerald"
                                    : season.status === "Harvested"
                                      ? "bg-sky-100 text-sky-700"
                                      : "bg-amber/20 text-amber-900"
                                }`}
                              >
                                {season.status}
                              </span>
                            </td>
                            <td className="px-2 py-2.5 text-right font-semibold text-red-700">
                              {formatCompactINR(sAn.totalInvestment)}
                            </td>
                            <td className="px-2 py-2.5 text-right font-semibold text-emerald">
                              {formatCompactINR(sAn.totalRevenue)}
                            </td>
                            <td
                              className={`px-2 py-2.5 text-right font-bold ${
                                sAn.isProfit ? "text-emerald" : "text-red-600"
                              }`}
                            >
                              {sAn.isProfit ? "+" : ""}
                              {formatCompactINR(sAn.netProfitLoss)}
                            </td>
                            <td
                              className={`px-2 py-2.5 text-right font-bold ${
                                sAn.isProfit ? "text-emerald" : "text-red-600"
                              }`}
                            >
                              {sAn.roiPct >= 0 ? "+" : ""}
                              {sAn.roiPct.toFixed(1)}%
                            </td>
                            <td className="px-2 py-2.5 text-right font-semibold text-ink">
                              {sAn.estCurrentBiomassKg.toFixed(0)} kg
                            </td>
                            <td className="py-2.5 pl-2 text-right font-semibold text-emerald">
                              {sAn.waterHealthScore != null
                                ? `${sAn.waterHealthScore}/100`
                                : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Financial Snapshot + Insights */}
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="space-y-4 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs lg:col-span-5">
                  <h2 className="text-base font-bold text-ink">
                    Financial Account (Inputs vs Sales)
                  </h2>
                  <ProfitLossGauge
                    investment={analytics.totalInvestment}
                    revenue={analytics.totalRevenue}
                    net={analytics.netProfitLoss}
                    roiPct={analytics.roiPct}
                  />
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-ink/8 bg-cream/60 p-3">
                      <p className="text-[10px] font-semibold text-ink/55">Break-even Price</p>
                      <p className="mt-0.5 text-sm font-extrabold text-ink">
                        {analytics.breakEvenPricePerKg
                          ? `${formatINR(analytics.breakEvenPricePerKg)}/kg`
                          : "—"}
                      </p>
                    </div>
                    <div className="rounded-xl border border-ink/8 bg-cream/60 p-3">
                      <p className="text-[10px] font-semibold text-ink/55">Avg Sale Price</p>
                      <p className="mt-0.5 text-sm font-extrabold text-emerald">
                        {analytics.avgSalePricePerKg
                          ? `${formatINR(analytics.avgSalePricePerKg)}/kg`
                          : "—"}
                      </p>
                    </div>
                    <div className="rounded-xl border border-ink/8 bg-cream/60 p-3">
                      <p className="text-[10px] font-semibold text-ink/55">Harvested Weight</p>
                      <p className="mt-0.5 text-sm font-extrabold text-ink">
                        {analytics.totalHarvestedKg.toFixed(0)} kg
                      </p>
                    </div>
                    <div className="rounded-xl border border-ink/8 bg-cream/60 p-3">
                      <p className="text-[10px] font-semibold text-ink/55">Water App Spend</p>
                      <p className="mt-0.5 text-sm font-extrabold text-ink">
                        {formatINR(analytics.waterAppTotalCost)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs lg:col-span-7">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-base font-bold text-ink">
                      <Activity className="size-4 text-emerald" aria-hidden="true" />
                      Real Season Analysis &amp; Insights
                    </h2>
                    <span className="rounded-full bg-sage px-2.5 py-0.5 text-[10px] font-bold text-emerald">
                      Live Auto-Check
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {analytics.insights.map((ins, i) => {
                      const st = INSIGHT_STYLES[ins.level] || INSIGHT_STYLES.info;
                      const InsIcon = st.icon;
                      return (
                        <div
                          key={i}
                          className={`flex items-start gap-2.5 rounded-2xl border p-3.5 ${st.wrap}`}
                        >
                          <InsIcon
                            className={`mt-0.5 size-4 shrink-0 ${st.iconColor}`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-ink">{ins.title}</p>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-ink/65">
                              {ins.body}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Financial Charts */}
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-ink">Monthly Inputs vs Sales</h2>
                    {seasons.length > 1 && (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setFarmMonthlyScope("season")}
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            farmMonthlyScope === "season"
                              ? "bg-ink text-mint"
                              : "border border-ink/12 bg-cream text-ink/70"
                          }`}
                        >
                          Active Pond
                        </button>
                        <button
                          type="button"
                          onClick={() => setFarmMonthlyScope("farm")}
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            farmMonthlyScope === "farm"
                              ? "bg-ink text-mint"
                              : "border border-ink/12 bg-cream text-ink/70"
                          }`}
                        >
                          All Farm
                        </button>
                      </div>
                    )}
                  </div>
                  <DualBarChart
                    data={
                      farmMonthlyScope === "farm" && seasons.length > 1
                        ? farmAnalytics.farmMonthlySeries
                        : analytics.monthlyFinanceSeries
                    }
                  />
                </div>

                <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                  <h2 className="text-base font-bold text-ink">
                    Cumulative Inputs vs Sales &amp; Net P/L
                  </h2>
                  <LineAreaChart
                    data={analytics.cashflowSeries}
                    yFormatter={(v) => formatCompactINR(v)}
                    series={[
                      { key: "investment", label: "Inputs", color: "#dc2626" },
                      { key: "revenue", label: "Sales", color: "#0b7a53" },
                      { key: "net", label: "Net P/L", color: "#0284c7", noArea: true },
                    ]}
                    emptyText="Add Inputs and Sales entries in Financial Account to plot cashflow."
                  />
                </div>
              </div>

              {/* Donut + Growth Curve */}
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                  <h2 className="text-base font-bold text-ink">Inputs Breakdown by Category</h2>
                  <DonutBreakdownChart
                    items={analytics.expenseByCategory}
                    total={analytics.totalInvestment}
                  />
                </div>

                <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                  <h2 className="text-base font-bold text-ink">Sampling — ABW (gm) Growth Curve</h2>
                  <LineAreaChart
                    data={analytics.samplingSeries}
                    yFormatter={(v) => `${Math.round(v)}g`}
                    series={[{ key: "avgWeightG", label: "ABW (gm)", color: "#0b7a53" }]}
                    emptyText="Add sampling records to plot the ABW (gm) growth curve."
                  />
                </div>
              </div>

              {/* Water Parameter Trend Graph */}
              <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-ink">Water Parameter Trend Plot</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {["ph", "ammonia", "hardness", "dissolvedOxygen", "tempC"].map((key) => {
                      const m = WATER_PARAM_META[key];
                      const active = waterChartMetric === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setWaterChartMetric(key)}
                          className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                            active
                              ? "bg-ink text-mint"
                              : "border border-ink/12 bg-cream text-ink/70 hover:border-emerald"
                          }`}
                        >
                          {m.short}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <LineAreaChart
                  data={waterChartData}
                  yFormatter={(v) =>
                    `${Number(v).toFixed(
                      waterMetricMeta.key === "ammonia"
                        ? 2
                        : waterMetricMeta.key === "hardness"
                          ? 0
                          : 1,
                    )}${waterMetricMeta.unit ? ` ${waterMetricMeta.unit}` : ""}`
                  }
                  targetBand={{
                    min: waterMetricMeta.optMin,
                    max: waterMetricMeta.optMax,
                    label: `Ideal ${waterMetricMeta.optMin}–${waterMetricMeta.optMax}${waterMetricMeta.unit ? ` ${waterMetricMeta.unit}` : ""}`,
                  }}
                  series={[
                    {
                      key: "val",
                      label: waterMetricMeta.label,
                      color: waterMetricMeta.color,
                    },
                  ]}
                  emptyText="Add pH, Ammonia & Hardness readings to see the trend plot."
                />
              </div>
            </div>
          )}

          {/* ══════════════════ TAB 7: FINANCIAL ACCOUNT (INPUTS VS SALES) ══════════════════ */}
          {activeTab === "accounts" && (
            <div className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-12">
                <form
                  onSubmit={handleAddAccount}
                  className="space-y-3.5 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs lg:col-span-5"
                >
                  <div>
                    <h2 className="text-base font-bold text-ink">
                      Financial Account (Inputs vs Sales)
                    </h2>
                    <p className="text-xs text-ink/55">
                      Log farm inputs (seed, feed, liming, labour) vs harvest/fish sales.
                    </p>
                  </div>

                  {/* Inputs / Sales Toggle */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-cream p-1">
                    <button
                      type="button"
                      onClick={() => handleAccountKindChange("expense")}
                      className={`inline-flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-bold transition-colors ${
                        acForm.kind === "expense"
                          ? "bg-red-600 text-white shadow-xs"
                          : "text-ink/70 hover:text-ink"
                      }`}
                    >
                      <ArrowDownRight className="size-3.5" />
                      Inputs (Expense)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAccountKindChange("income")}
                      className={`inline-flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-bold transition-colors ${
                        acForm.kind === "income"
                          ? "bg-emerald text-white shadow-xs"
                          : "text-ink/70 hover:text-ink"
                      }`}
                    >
                      <ArrowUpRight className="size-3.5" />
                      Sales (Income)
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block text-xs">
                      <span className="mb-1 block font-semibold text-ink/70">Date</span>
                      <input
                        type="date"
                        value={acForm.date}
                        onChange={(e) => setAcForm((p) => ({ ...p, date: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                      />
                    </label>
                    <label className="block text-xs">
                      <span className="mb-1 block font-semibold text-ink/70">Category</span>
                      <select
                        value={acForm.category}
                        onChange={(e) => setAcForm((p) => ({ ...p, category: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 py-0 text-xs leading-normal outline-none focus:border-emerald"
                      >
                        {(acForm.kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(
                          (cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                  </div>

                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-ink/70">
                      Description / Title
                    </span>
                    <input
                      type="text"
                      placeholder={
                        acForm.kind === "income"
                          ? "e.g. Harvest Sale — Rohu"
                          : "e.g. Grower Feed 4mm (30 bags)"
                      }
                      value={acForm.title}
                      onChange={(e) => setAcForm((p) => ({ ...p, title: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                    />
                  </label>

                  <div className="grid grid-cols-3 gap-2.5">
                    <label className="block text-xs">
                      <span className="mb-1 block font-semibold text-ink/70">Qty (kg)</span>
                      <input
                        type="number"
                        step="0.5"
                        placeholder="Optional"
                        value={acForm.quantityKg}
                        onChange={(e) => {
                          const qty = e.target.value;
                          setAcForm((p) => ({
                            ...p,
                            quantityKg: qty,
                            amount: handleAutoCalcAmount(qty, p.ratePerKg),
                          }));
                        }}
                        className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                      />
                    </label>
                    <label className="block text-xs">
                      <span className="mb-1 block font-semibold text-ink/70">Rate ₹/kg</span>
                      <input
                        type="number"
                        step="1"
                        placeholder="Optional"
                        value={acForm.ratePerKg}
                        onChange={(e) => {
                          const rate = e.target.value;
                          setAcForm((p) => ({
                            ...p,
                            ratePerKg: rate,
                            amount: handleAutoCalcAmount(p.quantityKg, rate),
                          }));
                        }}
                        className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                      />
                    </label>
                    <label className="block text-xs">
                      <span className="mb-1 block font-semibold text-ink/70">Total ₹ *</span>
                      <input
                        type="number"
                        min="1"
                        placeholder="15000"
                        value={acForm.amount}
                        onChange={(e) => setAcForm((p) => ({ ...p, amount: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs font-bold outline-none focus:border-emerald"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block text-xs">
                      <span className="mb-1 block font-semibold text-ink/70">Payment Mode</span>
                      <select
                        value={acForm.paymentMode}
                        onChange={(e) =>
                          setAcForm((p) => ({ ...p, paymentMode: e.target.value }))
                        }
                        className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                      >
                        {PAYMENT_MODES.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-xs">
                      <span className="mb-1 block font-semibold text-ink/70">
                        {acForm.kind === "income" ? "Buyer / Mandi" : "Vendor / Supplier"}
                      </span>
                      <input
                        type="text"
                        placeholder="Optional"
                        value={acForm.partyName}
                        onChange={(e) =>
                          setAcForm((p) => ({ ...p, partyName: e.target.value }))
                        }
                        className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    className={`inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-white transition-colors ${
                      acForm.kind === "income"
                        ? "bg-emerald hover:bg-ink hover:text-mint"
                        : "bg-ink text-mint hover:bg-red-600 hover:text-white"
                    }`}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    {acForm.kind === "income" ? "Save Sale Entry" : "Save Input Entry"}
                  </button>
                </form>

                {/* Financial Charts */}
                <div className="space-y-4 lg:col-span-7">
                  <ProfitLossGauge
                    investment={analytics.totalInvestment}
                    revenue={analytics.totalRevenue}
                    net={analytics.netProfitLoss}
                    roiPct={analytics.roiPct}
                  />
                  <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                    <h3 className="text-sm font-bold text-ink">Inputs Breakdown by Category</h3>
                    <DonutBreakdownChart
                      items={analytics.expenseByCategory}
                      total={analytics.totalInvestment}
                    />
                  </div>
                </div>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                  <h3 className="text-sm font-bold text-ink">Monthly Inputs vs Sales</h3>
                  <DualBarChart data={analytics.monthlyFinanceSeries} />
                </div>
                <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                  <h3 className="text-sm font-bold text-ink">
                    Cumulative Sales &amp; Net Profit / Loss
                  </h3>
                  <LineAreaChart
                    data={analytics.cashflowSeries}
                    yFormatter={(v) => formatCompactINR(v)}
                    series={[
                      { key: "net", label: "Net P/L", color: "#0284c7" },
                      { key: "revenue", label: "Sales", color: "#0b7a53", noArea: true },
                    ]}
                  />
                </div>
              </div>

              {/* Ledger */}
              <div className="space-y-3 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-ink">
                    Inputs vs Sales Ledger ({filteredAccounts.length})
                  </h3>
                  <div className="flex gap-1.5">
                    {[
                      { id: "all", label: "All" },
                      { id: "expense", label: "Inputs" },
                      { id: "income", label: "Sales" },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setAccountFilter(f.id)}
                        className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                          accountFilter === f.id
                            ? "bg-ink text-mint"
                            : "border border-ink/12 bg-cream text-ink/70"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredAccounts.length === 0 ? (
                  <p className="py-6 text-center text-xs text-ink/50">
                    No financial entries found.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {filteredAccounts.map((tx) => {
                      const isInc = tx.kind === "income";
                      return (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-ink/8 bg-cream/45 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-bold text-ink">
                                {tx.title}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  isInc
                                    ? "bg-emerald/15 text-emerald"
                                    : "bg-red-100 text-red-700"
                                }`}
                              >
                                {isInc ? "Sale" : "Input"} · {tx.category}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-ink/55">
                              {formatShortDate(tx.date)} • {tx.paymentMode || "Cash"}
                              {tx.quantityKg > 0
                                ? ` • ${tx.quantityKg} kg${tx.ratePerKg ? ` @ ${formatINR(tx.ratePerKg)}` : ""}`
                                : ""}
                              {tx.partyName ? ` • ${tx.partyName}` : ""}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={`text-sm font-extrabold ${
                                isInc ? "text-emerald" : "text-red-600"
                              }`}
                            >
                              {isInc ? "+" : "-"}
                              {formatINR(tx.amount)}
                            </span>
                            <button
                              type="button"
                              aria-label="Delete transaction"
                              onClick={() => handleDeleteAccount(tx.id)}
                              className="grid size-7 place-items-center rounded-lg text-ink/40 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* ── Create / Edit Season Modal ── */}
      {seasonModalOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-ink/60 px-4 py-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="season-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSeasonModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSaveSeason}
            className="pop-in relative max-h-[90vh] w-full max-w-md space-y-3.5 overflow-y-auto rounded-[28px] border border-ink/10 bg-paper p-6 text-ink shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setSeasonModalOpen(false)}
              aria-label="Close"
              className="absolute top-4 right-4 grid size-8 place-items-center rounded-full border border-ink/10 bg-cream text-ink/60 hover:bg-ink hover:text-cream"
            >
              <X className="size-4" />
            </button>

            <div>
              <p className="text-[10px] font-bold tracking-wider text-emerald uppercase">
                Fish Season Setup
              </p>
              <h2 id="season-modal-title" className="text-xl font-bold text-ink">
                {editingSeasonId ? "Edit Fish Season" : "Create New Fish Season"}
              </h2>
            </div>

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-ink/70">Season Name *</span>
              <input
                required
                type="text"
                placeholder="e.g. Rohu-Catla Monsoon 2027"
                value={seasonForm.name}
                onChange={(e) => setSeasonForm((p) => ({ ...p, name: e.target.value }))}
                className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-ink/70">Pond Name</span>
                <input
                  type="text"
                  placeholder="Pond A"
                  value={seasonForm.pondName}
                  onChange={(e) => setSeasonForm((p) => ({ ...p, pondName: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-ink/70">Species</span>
                <input
                  type="text"
                  placeholder="Rohu & Catla"
                  value={seasonForm.species}
                  onChange={(e) => setSeasonForm((p) => ({ ...p, species: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-ink/70">Role</span>
                <select
                  value={seasonForm.role}
                  onChange={(e) => setSeasonForm((p) => ({ ...p, role: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                >
                  {SEASON_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-ink/70">Status</span>
                <select
                  value={seasonForm.status}
                  onChange={(e) => setSeasonForm((p) => ({ ...p, status: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                >
                  {SEASON_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-ink/70">Pond Area</span>
                <input
                  type="number"
                  step="0.5"
                  value={seasonForm.pondAreaDecimal}
                  onChange={(e) =>
                    setSeasonForm((p) => ({ ...p, pondAreaDecimal: e.target.value }))
                  }
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-ink/70">Unit</span>
                <select
                  value={seasonForm.areaUnit}
                  onChange={(e) => setSeasonForm((p) => ({ ...p, areaUnit: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                >
                  {AREA_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-ink/70">Stocked Fish Qty</span>
                <input
                  type="number"
                  min="0"
                  value={seasonForm.stockedCount}
                  onChange={(e) =>
                    setSeasonForm((p) => ({ ...p, stockedCount: e.target.value }))
                  }
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-ink/70">Initial ABW (gm)</span>
                <input
                  type="number"
                  min="0"
                  value={seasonForm.initialAvgWeightG}
                  onChange={(e) =>
                    setSeasonForm((p) => ({ ...p, initialAvgWeightG: e.target.value }))
                  }
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-ink/70">Start Date</span>
                <input
                  type="date"
                  value={seasonForm.startDate}
                  onChange={(e) => setSeasonForm((p) => ({ ...p, startDate: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-ink/70">Target Harvest</span>
                <input
                  type="date"
                  value={seasonForm.targetHarvestDate}
                  onChange={(e) =>
                    setSeasonForm((p) => ({ ...p, targetHarvestDate: e.target.value }))
                  }
                  className="h-10 w-full rounded-xl border border-ink/15 bg-cream/40 px-3 text-xs outline-none focus:border-emerald"
                />
              </label>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSeasonModalOpen(false)}
                className="h-11 flex-1 rounded-xl border border-ink/15 bg-cream text-xs font-bold text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-11 flex-1 rounded-xl bg-ink text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
              >
                {editingSeasonId ? "Save Changes" : "Create Season"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
