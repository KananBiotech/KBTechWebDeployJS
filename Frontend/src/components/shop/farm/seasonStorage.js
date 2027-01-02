export const SEASON_ROLES = ["Farmer", "Doctor", "User"];
export const SEASON_STATUSES = ["Active", "Harvested", "Planning"];
export const AREA_UNITS = ["Acre"];

export const LIMING_SUBTYPES = [
  { id: "CaO", label: "CaO (Quick Lime)" },
  { id: "CaCO₃", label: "CaCO₃ (Agri Lime)" },
  { id: "CaMg(CO₃)₂", label: "CaMg(CO₃)₂ (Dolomite)" },
];

export const WATER_APP_TYPES = [
  "Liming",
  "Salt + KMnO₄",
  "Probiotic",
  "Minerals",
  "Sanitizer",
  "Zeolite + Gas",
  "Fertilization",
];

export const FEED_TYPES = [
  "Farm made feed",
  "Sinking Feed",
  "Floating Feed",
  "Supplement Feed",
];

export const FEED_SUBTYPES = {
  "Farm made feed": ["DORB", "Ground Nut Oil Cake", "Mustard Oil Cake", "Others"],
  "Floating Feed": ["1mm", "2mm", "3mm", "4mm"],
  "Supplement Feed": [
    "Minerals",
    "Gut Probiotic",
    "Salt",
    "Turmeric",
    "Growth Promoter",
    "Liver Tonic",
    "Antibiotic",
    "Calcium",
    "Vitamin C",
    "Others",
  ],
};

export const FEED_SLOTS = [
  "Morning (6-8 AM)",
  "Noon (12-1 PM)",
  "Afternoon (3-4 PM)",
  "Evening (5-7 PM)",
];

export const WATER_TIME_SLOTS = ["Morning (5-8 AM)", "Noon (12-2 PM)", "Evening (5-7 PM)"];

export const HEALTH_STATUSES = ["Healthy", "Mild Stress", "Action Needed"];

export const EXPENSE_CATEGORIES = [
  "Fish Seed",
  "Feed",
  "Liming",
  "Salt + KMnO₄",
  "Probiotic",
  "Minerals",
  "Sanitizer",
  "Zeolite + Gas",
  "Fertilization",
  "Medicine",
  "Labour",
  "Electricity & Fuel",
  "Pond Lease",
  "Equipment",
  "Transport",
  "Other",
];

export const INCOME_CATEGORIES = ["Harvest Sale", "Partial Sale", "Seed Sale", "Other Sales"];

export const PAYMENT_MODES = ["Cash", "UPI", "Bank", "Credit"];

export const CORE_WATER_PARAM_KEYS = ["ph", "ammonia", "hardness"];
export const EXTRA_WATER_PARAM_KEYS = [
  "dissolvedOxygen",
  "tempC",
  "transparencyCm",
  "alkalinity",
  "salinity",
];

// Core handwritten parameters first: pH, Ammonia, Hardness
export const WATER_PARAM_META = {
  ph: {
    key: "ph",
    label: "pH Level",
    short: "pH",
    unit: "",
    optMin: 6.8,
    optMax: 8.2,
    warnMin: 6.2,
    warnMax: 8.8,
    chartMin: 5.5,
    chartMax: 9.5,
    step: "0.1",
    color: "#0b7a53",
  },
  ammonia: {
    key: "ammonia",
    label: "Ammonia (NH₃)",
    short: "Ammonia",
    unit: "mg/L",
    optMin: 0,
    optMax: 0.05,
    warnMin: 0,
    warnMax: 0.2,
    chartMin: 0,
    chartMax: 0.5,
    step: "0.01",
    color: "#dc2626",
  },
  hardness: {
    key: "hardness",
    label: "Hardness (CaCO₃)",
    short: "Hardness",
    unit: "ppm",
    optMin: 80,
    optMax: 200,
    warnMin: 50,
    warnMax: 260,
    chartMin: 0,
    chartMax: 320,
    step: "5",
    color: "#0284c7",
  },
  dissolvedOxygen: {
    key: "dissolvedOxygen",
    label: "Dissolved Oxygen (DO)",
    short: "DO",
    unit: "mg/L",
    optMin: 5.0,
    optMax: 9.5,
    warnMin: 3.5,
    warnMax: 11.0,
    chartMin: 0,
    chartMax: 12,
    step: "0.1",
    color: "#0d9488",
  },
  tempC: {
    key: "tempC",
    label: "Water Temperature",
    short: "Temp",
    unit: "°C",
    optMin: 24,
    optMax: 30,
    warnMin: 18,
    warnMax: 34,
    chartMin: 15,
    chartMax: 38,
    step: "0.5",
    color: "#d97706",
  },
  transparencyCm: {
    key: "transparencyCm",
    label: "Transparency (Secchi)",
    short: "Secchi",
    unit: "cm",
    optMin: 25,
    optMax: 45,
    warnMin: 18,
    warnMax: 60,
    chartMin: 0,
    chartMax: 75,
    step: "1",
    color: "#0f766e",
  },
  alkalinity: {
    key: "alkalinity",
    label: "Alkalinity",
    short: "Alk.",
    unit: "ppm",
    optMin: 80,
    optMax: 200,
    warnMin: 50,
    warnMax: 260,
    chartMin: 0,
    chartMax: 300,
    step: "5",
    color: "#6366f1",
  },
  salinity: {
    key: "salinity",
    label: "Salinity",
    short: "Salinity",
    unit: "ppt",
    optMin: 0,
    optMax: 2,
    warnMin: 0,
    warnMax: 5,
    chartMin: 0,
    chartMax: 15,
    step: "0.5",
    color: "#7c3aed",
  },
};

export function storageKeyForSeasons(userId) {
  return `kbtech-farm-seasons-${userId || "guest"}`;
}

function isSampleSeason(season) {
  return Boolean(season?.isSample || String(season?.id || "").startsWith("s-demo-"));
}

export function readFarmSeasons(userId) {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKeyForSeasons(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s) => !isSampleSeason(s)) : [];
  } catch {
    return [];
  }
}

export function saveFarmSeasons(userId, seasons) {
  if (typeof window === "undefined") return;
  try {
    const realSeasons = Array.isArray(seasons)
      ? seasons.filter((s) => !isSampleSeason(s))
      : [];
    window.localStorage.setItem(storageKeyForSeasons(userId), JSON.stringify(realSeasons));
  } catch {
    // ignore storage errors
  }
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

export function formatCompactINR(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return "₹0";
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

export function formatShortDate(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function evaluateWaterParam(key, rawValue) {
  const meta = WATER_PARAM_META[key];
  if (!meta) return { level: "caution", label: "—" };
  const num = Number(rawValue);
  if (rawValue === "" || rawValue == null || !Number.isFinite(num)) {
    return { level: "missing", label: "Not entered" };
  }
  if (num >= meta.optMin && num <= meta.optMax) {
    return { level: "optimal", label: "Optimal" };
  }
  if (num >= meta.warnMin && num <= meta.warnMax) {
    return { level: "caution", label: "Monitor" };
  }
  return { level: "critical", label: "Action Needed" };
}

function daysBetween(a, b) {
  const da = new Date(`${a}T00:00:00`);
  const db = new Date(`${b}T00:00:00`);
  if (Number.isNaN(da.getTime()) || Number.isNaN(db.getTime())) return 0;
  return Math.max(0, Math.round((db.getTime() - da.getTime()) / 86400000));
}

export function computeSeasonAnalytics(season) {
  if (!season) return null;

  const feedApps = [...(season.feedApplications || [])].sort((a, b) =>
    (a.date || "").localeCompare(b.date || ""),
  );
  const waterApps = [...(season.waterApplications || [])].sort((a, b) =>
    (a.date || "").localeCompare(b.date || ""),
  );
  const waterParams = [...(season.waterParameters || [])].sort((a, b) =>
    (a.date || "").localeCompare(b.date || ""),
  );
  const samplings = [...(season.samplings || [])].sort((a, b) =>
    (a.date || "").localeCompare(b.date || ""),
  );
  const accounts = [...(season.accounts || [])].sort((a, b) =>
    (a.date || "").localeCompare(b.date || ""),
  );

  // ── Financial Account Analytics (Inputs vs Sales) ──
  let totalInvestment = 0;
  let totalRevenue = 0;
  let totalHarvestedKg = 0;
  let harvestRevenue = 0;
  const expenseMap = new Map();
  const incomeMap = new Map();
  const monthMap = new Map();

  let runningInv = 0;
  let runningRev = 0;
  const cashflowSeries = [];

  for (const tx of accounts) {
    const amt = Number(tx.amount) || 0;
    const cat = tx.category || (tx.kind === "income" ? "Other Sales" : "Other");
    const monthKey = (tx.date || "").slice(0, 7) || "Unknown";

    if (!monthMap.has(monthKey)) {
      monthMap.set(monthKey, { monthKey, expense: 0, income: 0 });
    }
    const mEntry = monthMap.get(monthKey);

    if (tx.kind === "income") {
      totalRevenue += amt;
      runningRev += amt;
      incomeMap.set(cat, (incomeMap.get(cat) || 0) + amt);
      mEntry.income += amt;
      const qtyKg = Number(tx.quantityKg) || 0;
      if (qtyKg > 0) {
        totalHarvestedKg += qtyKg;
        harvestRevenue += amt;
      }
    } else {
      totalInvestment += amt;
      runningInv += amt;
      expenseMap.set(cat, (expenseMap.get(cat) || 0) + amt);
      mEntry.expense += amt;
    }

    const label = formatShortDate(tx.date);
    const prev = cashflowSeries[cashflowSeries.length - 1];
    if (prev && prev.date === tx.date) {
      prev.investment = runningInv;
      prev.revenue = runningRev;
      prev.net = runningRev - runningInv;
    } else {
      cashflowSeries.push({
        date: tx.date,
        label,
        investment: runningInv,
        revenue: runningRev,
        net: runningRev - runningInv,
      });
    }
  }

  const netProfitLoss = totalRevenue - totalInvestment;
  const isProfit = netProfitLoss >= 0;
  const roiPct = totalInvestment > 0 ? (netProfitLoss / totalInvestment) * 100 : 0;
  const profitMarginPct = totalRevenue > 0 ? (netProfitLoss / totalRevenue) * 100 : 0;

  const expenseByCategory = [...expenseMap.entries()]
    .map(([category, amount]) => ({
      category,
      amount,
      pct: totalInvestment > 0 ? (amount / totalInvestment) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const incomeByCategory = [...incomeMap.entries()]
    .map(([category, amount]) => ({
      category,
      amount,
      pct: totalRevenue > 0 ? (amount / totalRevenue) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const monthlyFinanceSeries = [...monthMap.values()]
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map((m) => {
      const [y, mo] = m.monthKey.split("-");
      const d = y && mo ? new Date(Number(y), Number(mo) - 1, 1) : null;
      const label =
        d && !Number.isNaN(d.getTime())
          ? d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" })
          : m.monthKey;
      return {
        ...m,
        label,
        net: m.income - m.expense,
      };
    });

  // ── Feed Applications (by type & timeline) ──
  const feedAppTotalKg = feedApps.reduce((s, a) => s + (Number(a.quantityKg) || 0), 0);
  const feedAppTotalCost = feedApps.reduce((s, a) => s + (Number(a.cost) || 0), 0);
  const feedAppAvgCostPerKg = feedAppTotalKg > 0 ? feedAppTotalCost / feedAppTotalKg : 0;
  const feedAppCountMap = new Map();
  const feedAppKgMap = new Map();
  const feedAppCostMap = new Map();
  for (const t of FEED_TYPES) {
    feedAppCountMap.set(t, 0);
    feedAppKgMap.set(t, 0);
    feedAppCostMap.set(t, 0);
  }
  for (const a of feedApps) {
    const key = a.feedType || FEED_TYPES[0];
    feedAppCountMap.set(key, (feedAppCountMap.get(key) || 0) + 1);
    feedAppKgMap.set(key, (feedAppKgMap.get(key) || 0) + (Number(a.quantityKg) || 0));
    feedAppCostMap.set(key, (feedAppCostMap.get(key) || 0) + (Number(a.cost) || 0));
  }
  const feedAppByType = [...feedAppCountMap.entries()].map(([type, count]) => ({
    type,
    count,
    kg: feedAppKgMap.get(type) || 0,
    cost: feedAppCostMap.get(type) || 0,
  }));
  const feedAppSeries = feedApps.map((a) => ({
    date: a.date,
    label: formatShortDate(a.date),
    kg: Number(a.quantityKg) || 0,
    cost: Number(a.cost) || 0,
  }));

  // ── Water Applications (by all 7 exact types) ──
  const waterAppTotalCost = waterApps.reduce((s, a) => s + (Number(a.cost) || 0), 0);
  const waterAppCountMap = new Map();
  const waterAppCostMap = new Map();
  for (const t of WATER_APP_TYPES) {
    waterAppCountMap.set(t, 0);
    waterAppCostMap.set(t, 0);
  }
  for (const a of waterApps) {
    const key = a.type || "Other";
    waterAppCountMap.set(key, (waterAppCountMap.get(key) || 0) + 1);
    waterAppCostMap.set(key, (waterAppCostMap.get(key) || 0) + (Number(a.cost) || 0));
  }
  const waterAppByType = [...waterAppCountMap.entries()].map(([type, count]) => ({
    type,
    count,
    cost: waterAppCostMap.get(type) || 0,
  }));

  // ── Fish Sampling & Growth (ABW, Weight Gain, Estimated SR, Est. Biomass, Remarks) ──
  const stockedCount = Math.max(0, Number(season.stockedCount) || 0);
  const initialAvgWeightG = Math.max(0, Number(season.initialAvgWeightG) || 0);
  const initialBiomassKg = (stockedCount * initialAvgWeightG) / 1000;

  let cumulativeFeedKg = 0;
  let totalMortality = 0;
  const samplingSeries = [];

  if (stockedCount > 0 && initialAvgWeightG > 0 && season.startDate) {
    samplingSeries.push({
      id: "start",
      date: season.startDate,
      label: formatShortDate(season.startDate),
      avgWeightG: initialAvgWeightG,
      weightGainG: 0,
      survivalPct: 100,
      estAlive: stockedCount,
      estBiomassKg: initialBiomassKg,
      adgGPerDay: 0,
      feedGivenKg: 0,
      mortalityCount: 0,
      healthStatus: "Healthy",
      remarks: "Initial stocking",
      isInitial: true,
    });
  }

  for (const sp of samplings) {
    const avgWeightG = Math.max(0, Number(sp.avgWeightG) || 0);
    const survivalPct = Math.min(100, Math.max(0, Number(sp.estSurvivalPct) || 100));
    const feedKg = Math.max(0, Number(sp.feedGivenKg) || 0);
    const mort = Math.max(0, Number(sp.mortalityCount) || 0);
    cumulativeFeedKg += feedKg;
    totalMortality += mort;

    const estAlive = Math.round(stockedCount * (survivalPct / 100));
    const estBiomassKg =
      sp.estBiomassKg != null && sp.estBiomassKg !== "" && Number(sp.estBiomassKg) > 0
        ? Number(sp.estBiomassKg)
        : (estAlive * avgWeightG) / 1000;

    const prev = samplingSeries[samplingSeries.length - 1];
    const computedGain = prev ? avgWeightG - prev.avgWeightG : avgWeightG - initialAvgWeightG;
    const weightGainG =
      sp.weightGainG !== "" && sp.weightGainG != null && Number.isFinite(Number(sp.weightGainG))
        ? Number(sp.weightGainG)
        : computedGain;

    let adgGPerDay = 0;
    if (prev) {
      const gap = daysBetween(prev.date, sp.date);
      if (gap > 0) adgGPerDay = (avgWeightG - prev.avgWeightG) / gap;
    }

    samplingSeries.push({
      id: sp.id,
      date: sp.date,
      label: formatShortDate(sp.date),
      sampleCount: sp.sampleCount,
      avgWeightG,
      weightGainG,
      survivalPct,
      estAlive,
      estBiomassKg,
      adgGPerDay,
      feedGivenKg: feedKg,
      mortalityCount: mort,
      healthStatus: sp.healthStatus || "Healthy",
      remarks: sp.remarks ?? sp.doctorNotes ?? "",
    });
  }

  const latestSampling = samplingSeries.length ? samplingSeries[samplingSeries.length - 1] : null;
  const estCurrentBiomassKg = latestSampling ? latestSampling.estBiomassKg : initialBiomassKg;
  const estimatedFishAlive = latestSampling ? latestSampling.estAlive : stockedCount;
  const currentSurvivalPct = latestSampling ? latestSampling.survivalPct : 100;
  const currentAvgWeightG = latestSampling ? latestSampling.avgWeightG : initialAvgWeightG;
  const totalWeightGainG = Math.max(0, currentAvgWeightG - initialAvgWeightG);

  // Avoid double-counting harvested fish against latest sampling biomass estimate
  const totalProducedBiomassKg = Math.max(estCurrentBiomassKg, totalHarvestedKg);
  const biomassGainKg = Math.max(0, totalProducedBiomassKg - initialBiomassKg);
  const fcr = biomassGainKg > 0 && cumulativeFeedKg > 0 ? cumulativeFeedKg / biomassGainKg : null;

  const firstPoint = samplingSeries[0];
  const overallDays =
    firstPoint && latestSampling && firstPoint !== latestSampling
      ? daysBetween(firstPoint.date, latestSampling.date)
      : 0;
  const overallAdg =
    overallDays > 0 && latestSampling
      ? (latestSampling.avgWeightG - firstPoint.avgWeightG) / overallDays
      : null;

  const avgSalePricePerKg = totalHarvestedKg > 0 ? harvestRevenue / totalHarvestedKg : null;
  const referenceKg =
    season.status === "Harvested" && totalHarvestedKg > 0
      ? totalHarvestedKg
      : Math.max(totalHarvestedKg, estCurrentBiomassKg);
  const costPerKgProduced =
    referenceKg > 0 && totalInvestment > 0 ? totalInvestment / referenceKg : null;
  const breakEvenPricePerKg = costPerKgProduced;

  const remainingBiomassKg = Math.max(0, estCurrentBiomassKg - totalHarvestedKg);
  const benchmarkPrice = avgSalePricePerKg || 190;
  const projectedRemainingValue =
    season.status === "Harvested" ? 0 : remainingBiomassKg * benchmarkPrice;
  const projectedTotalRevenue = totalRevenue + projectedRemainingValue;
  const projectedNetProfit = projectedTotalRevenue - totalInvestment;

  // ── Water Parameters (Core: pH, Ammonia, Hardness) ──
  const latestWater = waterParams.length ? waterParams[waterParams.length - 1] : null;
  const waterChecks = {};
  let waterScoreSum = 0;
  let waterScoreMax = 0;

  if (latestWater) {
    for (const key of Object.keys(WATER_PARAM_META)) {
      const check = evaluateWaterParam(key, latestWater[key]);
      waterChecks[key] = check;
      if (check.level !== "missing") {
        const weight = CORE_WATER_PARAM_KEYS.includes(key)
          ? 2
          : ["dissolvedOxygen", "tempC"].includes(key)
            ? 1.5
            : 1;
        waterScoreMax += weight * 100;
        if (check.level === "optimal") waterScoreSum += weight * 100;
        else if (check.level === "caution") waterScoreSum += weight * 62;
        else waterScoreSum += weight * 20;
      }
    }
  }
  const waterHealthScore =
    waterScoreMax > 0 ? Math.round(waterScoreSum / (waterScoreMax / 100)) : null;

  // ── Season Timeline ──
  const endRefDate =
    season.status === "Harvested" && accounts.length
      ? accounts[accounts.length - 1].date
      : todayISO();
  const seasonDaysElapsed = season.startDate ? daysBetween(season.startDate, endRefDate) : 0;

  // ── Real Actionable Insights ──
  const insights = [];

  if (totalInvestment > 0 || totalRevenue > 0) {
    if (season.status === "Harvested" || totalRevenue >= totalInvestment) {
      if (isProfit) {
        insights.push({
          level: "optimal",
          title: `Profitable season: +${formatINR(netProfitLoss)} (${roiPct.toFixed(1)}% ROI)`,
          body: `Sales of ${formatINR(totalRevenue)} exceeded total inputs of ${formatINR(totalInvestment)}.`,
        });
      } else {
        insights.push({
          level: "critical",
          title: `Season net loss: ${formatINR(netProfitLoss)} (${roiPct.toFixed(1)}% ROI)`,
          body: `Total inputs (${formatINR(totalInvestment)}) exceeded sales (${formatINR(totalRevenue)}). Review top cost drivers below.`,
        });
      }
    } else if (remainingBiomassKg > 0) {
      insights.push({
        level: projectedNetProfit >= 0 ? "info" : "caution",
        title: `Projected outcome: ${projectedNetProfit >= 0 ? "+" : ""}${formatINR(projectedNetProfit)}`,
        body: `Break-even rate: ${breakEvenPricePerKg ? `${formatINR(breakEvenPricePerKg)}/kg` : "—"}. Remaining est. biomass (${remainingBiomassKg.toFixed(0)} kg) at ${formatINR(benchmarkPrice)}/kg ≈ ${formatINR(projectedRemainingValue)}.`,
      });
    }
  }

  if (expenseByCategory.length > 0 && totalInvestment > 0) {
    const top = expenseByCategory[0];
    insights.push({
      level: top.pct >= 55 ? "caution" : "info",
      title: `Top input cost: ${top.category} (${top.pct.toFixed(0)}%)`,
      body: `${formatINR(top.amount)} spent on ${top.category}. ${
        top.category === "Feed" && top.pct >= 50
          ? "Check ABW & weight gain fortnightly to optimize feeding rate and lower FCR."
          : "Compare vendor pricing across batches to protect season profit margin."
      }`,
    });
  }

  if (fcr !== null) {
    if (fcr <= 1.6) {
      insights.push({
        level: "optimal",
        title: `Excellent FCR: ${fcr.toFixed(2)}`,
        body: "Feed conversion efficiency is strong across this fish season.",
      });
    } else if (fcr <= 2.2) {
      insights.push({
        level: "caution",
        title: `Moderate FCR: ${fcr.toFixed(2)}`,
        body: "Feed efficiency can improve — check Ammonia, Hardness, and feeding response.",
      });
    } else {
      insights.push({
        level: "critical",
        title: `High FCR: ${fcr.toFixed(2)} — possible feed waste`,
        body: "Review water parameters (pH, Ammonia, Hardness) and inspect fish health.",
      });
    }
  }

  if (latestWater) {
    const criticalParams = Object.entries(waterChecks)
      .filter(([, v]) => v.level === "critical")
      .map(([k]) => WATER_PARAM_META[k]?.short);
    const cautionParams = Object.entries(waterChecks)
      .filter(([, v]) => v.level === "caution")
      .map(([k]) => WATER_PARAM_META[k]?.short);

    if (criticalParams.length > 0) {
      insights.push({
        level: "critical",
        title: `Water alert: ${criticalParams.join(", ")} out of safe range`,
        body: "Consider Liming / Zeolite + Gas / Sanitizer as advised by a Fish Doctor and pause heavy feeding.",
      });
    } else if (cautionParams.length > 0) {
      insights.push({
        level: "caution",
        title: `Monitor water: ${cautionParams.join(", ")}`,
        body: `Current pond water score is ${waterHealthScore}/100. Recheck pH, Ammonia & Hardness soon.`,
      });
    } else if (waterHealthScore !== null) {
      insights.push({
        level: "optimal",
        title: `Pond water healthy (${waterHealthScore}/100)`,
        body: "pH, Ammonia, Hardness, and logged parameters are within optimal ranges.",
      });
    }
  } else {
    insights.push({
      level: "info",
      title: "Log pH, Ammonia & Hardness readings",
      body: "Add water parameter logs to unlock live Pond Health Score and optimal-range trend graphs.",
    });
  }

  if (samplings.length > 0) {
    const lastSampleDate = samplings[samplings.length - 1].date;
    const gap = daysBetween(lastSampleDate, todayISO());
    if (season.status === "Active" && gap > 15) {
      insights.push({
        level: "caution",
        title: `Sampling overdue (${gap} days since last check)`,
        body: "Record ABW (gm), Weight gain (g), Estimated SR & Est. Biomass (kg) every 15 days.",
      });
    }
  }

  if (waterAppTotalCost > 0 && totalInvestment > 0) {
    const share = (waterAppTotalCost / totalInvestment) * 100;
    insights.push({
      level: "info",
      title: `Water applications: ${waterApps.length} logs (${formatINR(waterAppTotalCost)})`,
      body: `Represents ${share.toFixed(1)}% of total season inputs.`,
    });
  }

  return {
    feedApps,
    feedAppTotalKg,
    feedAppTotalCost,
    feedAppAvgCostPerKg,
    feedAppByType,
    feedAppSeries,
    waterApps,
    waterParams,
    samplings,
    accounts,
    totalInvestment,
    totalRevenue,
    netProfitLoss,
    isProfit,
    roiPct,
    profitMarginPct,
    expenseByCategory,
    incomeByCategory,
    monthlyFinanceSeries,
    cashflowSeries,
    waterAppTotalCost,
    waterAppByType,
    stockedCount,
    initialAvgWeightG,
    initialBiomassKg,
    samplingSeries,
    latestSampling,
    estCurrentBiomassKg,
    estimatedFishAlive,
    currentSurvivalPct,
    currentAvgWeightG,
    totalWeightGainG,
    cumulativeFeedKg,
    totalMortality,
    biomassGainKg,
    fcr,
    overallAdg,
    totalHarvestedKg,
    avgSalePricePerKg,
    costPerKgProduced,
    breakEvenPricePerKg,
    remainingBiomassKg,
    projectedRemainingValue,
    projectedTotalRevenue,
    projectedNetProfit,
    latestWater,
    waterChecks,
    waterHealthScore,
    seasonDaysElapsed,
    insights,
  };
}

export function computeFarmAnalytics(seasons = []) {
  const seasonSummaries = seasons.map((season) => ({
    season,
    analytics: computeSeasonAnalytics(season),
  }));

  let totalInvestment = 0;
  let totalRevenue = 0;
  let totalHarvestedKg = 0;
  let totalBiomassKg = 0;
  let totalStockedCount = 0;
  let totalFeedKg = 0;
  let totalFeedCost = 0;
  let totalWaterAppCost = 0;
  let totalFeedLogs = 0;
  let totalWaterLogs = 0;
  let totalParamLogs = 0;
  let totalSamplingLogs = 0;
  let activeSeasons = 0;
  let harvestedSeasons = 0;
  let planningSeasons = 0;

  const waterScores = [];
  const fcrs = [];
  const monthMap = new Map();

  for (const { season, analytics } of seasonSummaries) {
    if (!analytics) continue;
    totalInvestment += analytics.totalInvestment;
    totalRevenue += analytics.totalRevenue;
    totalHarvestedKg += analytics.totalHarvestedKg;
    totalBiomassKg += analytics.estCurrentBiomassKg;
    totalStockedCount += analytics.stockedCount;
    totalFeedKg += analytics.feedAppTotalKg > 0 ? analytics.feedAppTotalKg : analytics.cumulativeFeedKg;
    totalFeedCost += analytics.feedAppTotalCost;
    totalWaterAppCost += analytics.waterAppTotalCost;
    totalFeedLogs += analytics.feedApps.length;
    totalWaterLogs += analytics.waterApps.length;
    totalParamLogs += analytics.waterParams.length;
    totalSamplingLogs += analytics.samplings.length;

    if (season.status === "Active") activeSeasons += 1;
    else if (season.status === "Harvested") harvestedSeasons += 1;
    else planningSeasons += 1;

    if (analytics.waterHealthScore != null) waterScores.push(analytics.waterHealthScore);
    if (analytics.fcr != null && analytics.fcr > 0) fcrs.push(analytics.fcr);

    for (const m of analytics.monthlyFinanceSeries) {
      if (!monthMap.has(m.monthKey)) {
        monthMap.set(m.monthKey, { monthKey: m.monthKey, label: m.label, expense: 0, income: 0 });
      }
      const entry = monthMap.get(m.monthKey);
      entry.expense += m.expense;
      entry.income += m.income;
    }
  }

  const netProfitLoss = totalRevenue - totalInvestment;
  const roiPct = totalInvestment > 0 ? (netProfitLoss / totalInvestment) * 100 : 0;
  const avgWaterScore = waterScores.length
    ? Math.round(waterScores.reduce((s, v) => s + v, 0) / waterScores.length)
    : null;
  const avgFcr = fcrs.length ? fcrs.reduce((s, v) => s + v, 0) / fcrs.length : null;
  const farmMonthlySeries = [...monthMap.values()]
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map((m) => ({
      ...m,
      net: m.income - m.expense,
    }));

  return {
    seasonSummaries,
    totalSeasons: seasons.length,
    activeSeasons,
    harvestedSeasons,
    planningSeasons,
    totalInvestment,
    totalRevenue,
    netProfitLoss,
    isProfit: netProfitLoss >= 0,
    roiPct,
    totalHarvestedKg,
    totalBiomassKg,
    totalStockedCount,
    totalFeedKg,
    totalFeedCost,
    totalWaterAppCost,
    totalFeedLogs,
    totalWaterLogs,
    totalParamLogs,
    totalSamplingLogs,
    avgWaterScore,
    avgFcr,
    farmMonthlySeries,
  };
}

export function createDemoSeason() {
  const id = `s-demo-${Date.now()}`;
  return {
    id,
    isSample: true,
    name: "Rohu & Catla Monsoon Season 2026",
    pondName: "Pond A (Main Grow-out)",
    species: "Rohu, Catla & Mrigal",
    pondAreaDecimal: 45,
    areaUnit: "Decimal",
    role: "Farmer",
    stockedCount: 4500,
    initialAvgWeightG: 30,
    startDate: "2026-06-05",
    targetHarvestDate: "2026-12-20",
    status: "Harvested",
    notes: "Sample season with Feed, Liming, Salt + KMnO₄, Probiotic, Minerals, Sanitizer, Zeolite + Gas & Fertilization.",
    feedApplications: [
      {
        id: "fa-1",
        date: "2026-06-25",
        time: "Morning (6-8 AM)",
        feedType: "Floating Feed",
        subType: "1mm",
        brandName: "AgroFeed Starter 1mm",
        quantityKg: 600,
        bags: 20,
        proteinPct: 28,
        cost: 34000,
        appliedBy: "Farmer",
        purpose: "Early fingerling growth & uniform sizing",
        notes: "Split across morning & evening trays.",
        linkedAccountId: "ac-3",
      },
      {
        id: "fa-2",
        date: "2026-07-30",
        time: "Morning (6-8 AM)",
        feedType: "Sinking Feed",
        brandName: "AgroFeed Sinking 2mm",
        quantityKg: 1200,
        bags: 40,
        proteinPct: 26,
        cost: 64000,
        appliedBy: "Farmer",
        purpose: "Mid-stage biomass build-up",
        notes: "Strong feeding response within 15 minutes.",
        linkedAccountId: "ac-4",
      },
      {
        id: "fa-3",
        date: "2026-09-15",
        time: "Afternoon (3-4 PM)",
        feedType: "Farm made feed",
        subType: "DORB",
        brandName: "Farm-Mixed Grower Mash",
        quantityKg: 1500,
        bags: 50,
        proteinPct: 24,
        cost: 78000,
        appliedBy: "Farmer",
        purpose: "Rapid muscle gain post monsoon",
        notes: "Reduced ration slightly during ammonia check.",
        linkedAccountId: "ac-7",
      },
      {
        id: "fa-4",
        date: "2026-11-05",
        time: "Evening (5-7 PM)",
        feedType: "Supplement Feed",
        subType: "Minerals",
        brandName: "AgroFeed Finisher + Supplement",
        quantityKg: 1100,
        bags: 35,
        proteinPct: 22,
        cost: 52500,
        appliedBy: "Farmer",
        purpose: "Pre-harvest weight finishing",
        notes: "Maintained low FCR heading into harvest.",
        linkedAccountId: "ac-9",
      },
    ],
    waterApplications: [
      {
        id: "wa-1",
        date: "2026-06-01",
        type: "Liming",
        subType: "CaO",
        itemName: "Quick Lime (CaO) — Pond Prep",
        quantity: 45,
        unit: "kg",
        cost: 1800,
        purpose: "Pond sterilization & bottom disinfection",
        appliedBy: "Farmer",
        notes: "Applied evenly before monsoon rain.",
        linkedAccountId: "ac-wa-1",
      },
      {
        id: "wa-2",
        date: "2026-06-04",
        type: "Fertilization",
        subType: "",
        itemName: "Organic + Inorganic Plankton Fertilizer",
        quantity: 20,
        unit: "kg",
        cost: 1200,
        purpose: "Develop natural green plankton feed",
        appliedBy: "Farmer",
        notes: "Secchi target 30–35 cm before stocking.",
        linkedAccountId: "ac-wa-2",
      },
      {
        id: "wa-3",
        date: "2026-06-18",
        type: "Probiotic",
        subType: "",
        itemName: "AquaBio Pro Soil+Water",
        quantity: 2,
        unit: "kg",
        cost: 2400,
        purpose: "Build beneficial bacteria & reduce sludge",
        appliedBy: "Doctor",
        notes: "Repeat every 21–30 days.",
        linkedAccountId: "ac-wa-3",
      },
      {
        id: "wa-4",
        date: "2026-07-14",
        type: "Minerals",
        subType: "",
        itemName: "Aquaculture Mineral Mix",
        quantity: 5,
        unit: "kg",
        cost: 1600,
        purpose: "Maintain hardness & support healthy scale/bone growth",
        appliedBy: "Doctor",
        notes: "Broadcast in morning hours.",
        linkedAccountId: "ac-wa-4",
      },
      {
        id: "wa-5",
        date: "2026-08-12",
        type: "Zeolite + Gas",
        subType: "",
        itemName: "GeoLite Zeolite + Gas Adsorber",
        quantity: 25,
        unit: "kg",
        cost: 2100,
        purpose: "Reduce ammonia spike & pond bottom toxic gases",
        appliedBy: "Doctor",
        notes: "Applied after 4 cloudy days.",
        linkedAccountId: "ac-wa-5",
      },
      {
        id: "wa-6",
        date: "2026-08-22",
        type: "Liming",
        subType: "CaMg(CO₃)₂",
        itemName: "Dolomite — pH & Hardness Buffer",
        quantity: 30,
        unit: "kg",
        cost: 1350,
        purpose: "Stabilize pH & raise Hardness",
        appliedBy: "Farmer",
        notes: "Hardness recovered from 72 to 128 ppm.",
        linkedAccountId: "ac-wa-6",
      },
      {
        id: "wa-7",
        date: "2026-09-20",
        type: "Salt + KMnO₄",
        subType: "",
        itemName: "Common Salt + KMnO₄ Bath",
        quantity: 15,
        unit: "kg",
        cost: 1100,
        purpose: "Parasite prevention & gill cleaning",
        appliedBy: "Doctor",
        notes: "Low dose KMnO₄ dissolved properly before splashing.",
        linkedAccountId: "ac-wa-7",
      },
      {
        id: "wa-8",
        date: "2026-10-20",
        type: "Sanitizer",
        subType: "",
        itemName: "BKC 80% Water Sanitizer",
        quantity: 1,
        unit: "L",
        cost: 1650,
        purpose: "Pre-winter fungal & bacterial prevention",
        appliedBy: "Doctor",
        notes: "Kept aerator ON for 6 hours after dosing.",
        linkedAccountId: "ac-wa-8",
      },
    ],
    waterParameters: [
      {
        id: "wp-1",
        date: "2026-06-10",
        time: "Morning (5-8 AM)",
        ph: "7.3",
        ammonia: "0.02",
        hardness: "115",
        dissolvedOxygen: "6.4",
        tempC: "28",
        transparencyCm: "34",
        alkalinity: "120",
        salinity: "0",
        notes: "Good initial pond prep after CaO liming.",
      },
      {
        id: "wp-2",
        date: "2026-07-08",
        time: "Morning (5-8 AM)",
        ph: "7.5",
        ammonia: "0.03",
        hardness: "105",
        dissolvedOxygen: "5.8",
        tempC: "29",
        transparencyCm: "32",
        alkalinity: "125",
        salinity: "0",
        notes: "Steady after rain; scheduled Minerals dose.",
      },
      {
        id: "wp-3",
        date: "2026-08-11",
        time: "Morning (5-8 AM)",
        ph: "6.6",
        ammonia: "0.14",
        hardness: "72",
        dissolvedOxygen: "4.3",
        tempC: "30.5",
        transparencyCm: "22",
        alkalinity: "95",
        salinity: "0",
        notes: "NH₃ spike & low Hardness after rain. Applied Zeolite + Gas & Dolomite.",
      },
      {
        id: "wp-4",
        date: "2026-09-05",
        time: "Morning (5-8 AM)",
        ph: "7.4",
        ammonia: "0.04",
        hardness: "128",
        dissolvedOxygen: "6.1",
        tempC: "28.5",
        transparencyCm: "31",
        alkalinity: "118",
        salinity: "0",
        notes: "Recovered well post Dolomite + Zeolite + Gas.",
      },
      {
        id: "wp-5",
        date: "2026-10-12",
        time: "Morning (5-8 AM)",
        ph: "7.6",
        ammonia: "0.02",
        hardness: "140",
        dissolvedOxygen: "6.7",
        tempC: "26.5",
        transparencyCm: "35",
        alkalinity: "130",
        salinity: "0",
        notes: "Optimal pH, Ammonia & Hardness.",
      },
      {
        id: "wp-6",
        date: "2026-11-22",
        time: "Morning (5-8 AM)",
        ph: "7.5",
        ammonia: "0.01",
        hardness: "145",
        dissolvedOxygen: "7.1",
        tempC: "24.5",
        transparencyCm: "38",
        alkalinity: "135",
        salinity: "0",
        notes: "Prime pre-harvest water condition.",
      },
    ],
    samplings: [
      {
        id: "sp-1",
        date: "2026-07-05",
        sampleCount: 30,
        avgWeightG: 95,
        weightGainG: 65,
        estSurvivalPct: 96,
        feedGivenKg: 260,
        mortalityCount: 180,
        healthStatus: "Healthy",
        remarks: "Uniform fingerling growth, bright gills.",
      },
      {
        id: "sp-2",
        date: "2026-08-12",
        sampleCount: 30,
        avgWeightG: 225,
        weightGainG: 130,
        estSurvivalPct: 93,
        feedGivenKg: 620,
        mortalityCount: 135,
        healthStatus: "Mild Stress",
        remarks: "Mild flashing after NH₃ rise; advised Zeolite + Gas & Dolomite.",
      },
      {
        id: "sp-3",
        date: "2026-09-18",
        sampleCount: 35,
        avgWeightG: 410,
        weightGainG: 185,
        estSurvivalPct: 92,
        feedGivenKg: 1050,
        mortalityCount: 45,
        healthStatus: "Healthy",
        remarks: "Strong recovery post Salt + KMnO₄ & Probiotic.",
      },
      {
        id: "sp-4",
        date: "2026-10-25",
        sampleCount: 35,
        avgWeightG: 620,
        weightGainG: 210,
        estSurvivalPct: 91,
        feedGivenKg: 1350,
        mortalityCount: 40,
        healthStatus: "Healthy",
        remarks: "Ready for partial festive harvest.",
      },
      {
        id: "sp-5",
        date: "2026-12-05",
        sampleCount: 40,
        avgWeightG: 840,
        weightGainG: 220,
        estSurvivalPct: 90,
        feedGivenKg: 1120,
        mortalityCount: 45,
        healthStatus: "Healthy",
        remarks: "Prime market weight across Rohu & Catla.",
      },
    ],
    accounts: [
      { id: "ac-wa-1", date: "2026-06-01", kind: "expense", category: "Liming", title: "Quick Lime (CaO) (45 kg)", amount: 1800, paymentMode: "Cash", partyName: "Local Agro Store" },
      { id: "ac-wa-2", date: "2026-06-04", kind: "expense", category: "Fertilization", title: "Plankton Fertilizer (20 kg)", amount: 1200, paymentMode: "Cash", partyName: "Local Agro Store" },
      { id: "ac-1", date: "2026-06-05", kind: "expense", category: "Fish Seed", title: "4,500 Rohu/Catla Fingerlings", amount: 36000, paymentMode: "UPI", partyName: "Kanan Hatchery" },
      { id: "ac-2", date: "2026-06-05", kind: "expense", category: "Pond Lease", title: "Seasonal Pond Lease", amount: 28000, paymentMode: "Bank", partyName: "Pond Owner" },
      { id: "ac-wa-3", date: "2026-06-18", kind: "expense", category: "Probiotic", title: "AquaBio Pro Soil+Water (2 kg)", amount: 2400, paymentMode: "UPI", partyName: "KBTech Vet Supply" },
      { id: "ac-3", date: "2026-06-25", kind: "expense", category: "Feed", title: "Floating Starter Feed (20 bags)", amount: 34000, paymentMode: "Bank", partyName: "AgroFeed Mills" },
      { id: "ac-wa-4", date: "2026-07-14", kind: "expense", category: "Minerals", title: "Aquaculture Mineral Mix (5 kg)", amount: 1600, paymentMode: "UPI", partyName: "KBTech Vet Supply" },
      { id: "ac-4", date: "2026-07-30", kind: "expense", category: "Feed", title: "Grower Feed 2mm (40 bags)", amount: 64000, paymentMode: "Bank", partyName: "AgroFeed Mills" },
      { id: "ac-5", date: "2026-07-31", kind: "expense", category: "Electricity & Fuel", title: "Aerator & Pump Power (Jun–Jul)", amount: 11500, paymentMode: "UPI", partyName: "WBSEDCL" },
      { id: "ac-wa-5", date: "2026-08-12", kind: "expense", category: "Zeolite + Gas", title: "GeoLite Zeolite + Gas (25 kg)", amount: 2100, paymentMode: "Cash", partyName: "KBTech Vet Supply" },
      { id: "ac-wa-6", date: "2026-08-22", kind: "expense", category: "Liming", title: "Dolomite CaMg(CO₃)₂ (30 kg)", amount: 1350, paymentMode: "Cash", partyName: "Local Agro Store" },
      { id: "ac-6", date: "2026-08-28", kind: "expense", category: "Labour", title: "Netting, Feeding & Guarding", amount: 24000, paymentMode: "Cash", partyName: "Farm Crew" },
      { id: "ac-7", date: "2026-09-15", kind: "expense", category: "Feed", title: "Grower Feed 4mm (50 bags)", amount: 78000, paymentMode: "Bank", partyName: "AgroFeed Mills" },
      { id: "ac-wa-7", date: "2026-09-20", kind: "expense", category: "Salt + KMnO₄", title: "Salt + KMnO₄ Bath (15 kg)", amount: 1100, paymentMode: "Cash", partyName: "KBTech Vet Supply" },
      { id: "ac-wa-8", date: "2026-10-20", kind: "expense", category: "Sanitizer", title: "BKC 80% Water Sanitizer (1 L)", amount: 1650, paymentMode: "UPI", partyName: "KBTech Vet Supply" },
      { id: "ac-8", date: "2026-10-28", kind: "income", category: "Partial Sale", title: "Partial Harvest — Festive Market", amount: 212000, quantityKg: 1060, ratePerKg: 200, paymentMode: "Bank", partyName: "Howrah Wholesale" },
      { id: "ac-9", date: "2026-11-05", kind: "expense", category: "Feed", title: "Finisher Feed (35 bags)", amount: 52500, paymentMode: "Bank", partyName: "AgroFeed Mills" },
      { id: "ac-10", date: "2026-11-28", kind: "expense", category: "Electricity & Fuel", title: "Power & Harvest Transport", amount: 16500, paymentMode: "UPI", partyName: "Local Carrier" },
      { id: "ac-11", date: "2026-12-08", kind: "income", category: "Harvest Sale", title: "Final Harvest — Rohu & Catla", amount: 448000, quantityKg: 2240, ratePerKg: 200, paymentMode: "Bank", partyName: "Regional Fish Mandi" },
    ],
  };
}

function csvEscape(v) {
  const s = String(v ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportSeasonCsv(season, analytics) {
  const rows = [];
  rows.push(["KBTech Fish Season Report"]);
  rows.push(["Season Name", season.name]);
  rows.push(["Pond", season.pondName, "Area", `${season.pondAreaDecimal} ${season.areaUnit}`]);
  rows.push(["Species", season.species, "Role", season.role, "Status", season.status]);
  rows.push(["Start Date", season.startDate, "Target Harvest", season.targetHarvestDate]);
  rows.push([]);
  rows.push(["FINANCIAL ACCOUNT SUMMARY (INPUTS VS SALES)"]);
  rows.push(["Total Inputs (INR)", analytics.totalInvestment]);
  rows.push(["Total Sales (INR)", analytics.totalRevenue]);
  rows.push(["Net Profit / Loss (INR)", analytics.netProfitLoss]);
  rows.push(["ROI (%)", analytics.roiPct.toFixed(1)]);
  rows.push(["Total Harvested (kg)", analytics.totalHarvestedKg.toFixed(1)]);
  rows.push(["Avg Sale Price (INR/kg)", analytics.avgSalePricePerKg ? analytics.avgSalePricePerKg.toFixed(1) : "—"]);
  rows.push(["Cost / Break-even (INR/kg)", analytics.breakEvenPricePerKg ? analytics.breakEvenPricePerKg.toFixed(1) : "—"]);
  rows.push(["Est. Current Biomass (kg)", analytics.estCurrentBiomassKg.toFixed(1)]);
  rows.push(["FCR", analytics.fcr ? analytics.fcr.toFixed(2) : "—"]);
  rows.push(["Water Health Score", analytics.waterHealthScore ?? "—"]);
  rows.push([]);
  rows.push(["FEED APPLICATIONS"]);
  rows.push(["Date", "Time", "Feed Type", "Sub-type", "Brand / Item", "Quantity (kg)", "Bags", "Protein (%)", "Cost (INR)", "Applied By", "Purpose", "Notes"]);
  for (const f of analytics.feedApps) {
    rows.push([f.date, f.time, f.feedType, f.subType || "", f.brandName, f.quantityKg, f.bags || "", f.proteinPct || "", f.cost, f.appliedBy, f.purpose, f.notes]);
  }
  rows.push([]);
  rows.push(["WATER APPLICATIONS"]);
  rows.push(["Date", "Type", "Sub-type (Liming)", "Item", "Quantity", "Unit", "Cost (INR)", "Applied By", "Purpose", "Notes"]);
  for (const w of analytics.waterApps) {
    rows.push([w.date, w.type, w.subType || "", w.itemName, w.quantity, w.unit, w.cost, w.appliedBy, w.purpose, w.notes]);
  }
  rows.push([]);
  rows.push(["WATER PARAMETERS"]);
  rows.push(["Date", "Time", "pH", "Ammonia (mg/L)", "Hardness (ppm)", "DO (mg/L)", "Temp (C)", "Transparency (cm)", "Alkalinity (ppm)", "Salinity (ppt)", "Notes"]);
  for (const p of analytics.waterParams) {
    rows.push([p.date, p.time, p.ph, p.ammonia, p.hardness, p.dissolvedOxygen, p.tempC, p.transparencyCm, p.alkalinity, p.salinity, p.notes]);
  }
  rows.push([]);
  rows.push(["SAMPLING DETAILS"]);
  rows.push(["Date", "ABW (gm)", "Weight Gain (g)", "Estimated SR (%)", "Est. Biomass (kg)", "Remarks"]);
  for (const s of analytics.samplingSeries.filter((x) => !x.isInitial)) {
    rows.push([s.date, s.avgWeightG, s.weightGainG, s.survivalPct, s.estBiomassKg.toFixed(1), s.remarks]);
  }
  rows.push([]);
  rows.push(["FINANCIAL ACCOUNT (INPUTS VS SALES)"]);
  rows.push(["Date", "Type", "Category", "Title", "Amount (INR)", "Qty (kg)", "Rate (INR/kg)", "Payment Mode", "Party", "Notes"]);
  for (const a of analytics.accounts) {
    rows.push([a.date, a.kind === "income" ? "Sales" : "Inputs", a.category, a.title, a.amount, a.quantityKg || "", a.ratePerKg || "", a.paymentMode, a.partyName, a.notes]);
  }

  const csv = rows.map((r) => r.map(csvEscape).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const safeName = (season.name || "fish-season").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  link.href = url;
  link.download = `${safeName}-report.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
