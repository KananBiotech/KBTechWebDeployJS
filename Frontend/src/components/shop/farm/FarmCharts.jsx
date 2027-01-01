import { useState } from "react";
import { formatCompactINR, formatINR } from "./seasonStorage.js";

const PALETTE = [
  "#0b7a53",
  "#0284c7",
  "#f59e0b",
  "#10b981",
  "#6366f1",
  "#ec4899",
  "#0d9488",
  "#dc2626",
  "#84cc16",
  "#64748b",
];

/**
 * Interactive SVG Line + Area chart with optional target band & multi-series support.
 */
export function LineAreaChart({
  data = [],
  series = [],
  height = 220,
  yFormatter = (v) => String(Math.round(v)),
  targetBand = null, // { min, max, label }
  emptyText = "Add at least 2 entries to view the trend graph.",
}) {
  const [activeIdx, setActiveIdx] = useState(null);

  if (!data.length || !series.length) {
    return (
      <div className="grid h-44 place-items-center rounded-2xl border border-dashed border-ink/15 bg-cream/40 px-4 text-center text-xs text-ink/50">
        {emptyText}
      </div>
    );
  }

  const width = 620;
  const padL = 52;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allVals = [];
  for (const row of data) {
    for (const s of series) {
      const v = Number(row[s.key]);
      if (Number.isFinite(v)) allVals.push(v);
    }
  }
  if (targetBand) {
    if (Number.isFinite(targetBand.min)) allVals.push(targetBand.min);
    if (Number.isFinite(targetBand.max)) allVals.push(targetBand.max);
  }
  if (!allVals.length) {
    return (
      <div className="grid h-44 place-items-center rounded-2xl border border-dashed border-ink/15 bg-cream/40 px-4 text-center text-xs text-ink/50">
        {emptyText}
      </div>
    );
  }

  let rawMin = Math.min(...allVals);
  let rawMax = Math.max(...allVals);
  if (rawMin === rawMax) {
    rawMin = rawMin === 0 ? 0 : rawMin * 0.85;
    rawMax = rawMax === 0 ? 10 : rawMax * 1.15;
  }
  const margin = (rawMax - rawMin) * 0.12;
  const yMin = rawMin >= 0 && rawMin - margin < 0 ? 0 : rawMin - margin;
  const yMax = rawMax + margin;
  const ySpan = yMax - yMin || 1;

  const xAt = (i) =>
    data.length === 1 ? padL + plotW / 2 : padL + (i / (data.length - 1)) * plotW;
  const yAt = (v) => padT + plotH - ((v - yMin) / ySpan) * plotH;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + t * ySpan);
  const labelStep = Math.max(1, Math.ceil(data.length / 6));
  const selectedIdx =
    activeIdx != null && activeIdx < data.length ? activeIdx : data.length - 1;
  const selectedRow = data[selectedIdx];

  return (
    <div className="space-y-2">
      {/* Legend + active readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5 font-semibold text-ink/75">
              <span
                className="size-2.5 rounded-full"
                style={{ backgroundColor: s.color }}
                aria-hidden="true"
              />
              {s.label}
            </span>
          ))}
          {targetBand && (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald">
              <span className="h-2.5 w-3 rounded-xs border border-emerald/40 bg-emerald/15" />
              {targetBand.label || "Optimal Range"}
            </span>
          )}
        </div>
        {selectedRow && (
          <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-ink/10 bg-cream/80 px-2.5 py-0.5 text-[11px] font-semibold text-ink">
            <span className="text-ink/55">{selectedRow.label}:</span>
            {series.map((s) => {
              const v = Number(selectedRow[s.key]);
              return (
                <span key={s.key} style={{ color: s.color }}>
                  {Number.isFinite(v) ? yFormatter(v) : "—"}
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={series.map((s) => s.label).join(" vs ")}
          onMouseLeave={() => setActiveIdx(null)}
        >
          <defs>
            {series.map((s) => (
              <linearGradient
                key={`grad-${s.key}`}
                id={`kb-area-${s.key}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor={s.color} stopOpacity="0.22" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0.01" />
              </linearGradient>
            ))}
          </defs>

          {/* Horizontal gridlines */}
          {ticks.map((t, i) => {
            const y = yAt(t);
            return (
              <g key={i}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#07110e"
                  strokeOpacity={t === 0 ? 0.25 : 0.08}
                  strokeDasharray={t === 0 ? undefined : "4 4"}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="#07110e"
                  fillOpacity="0.52"
                >
                  {yFormatter(t)}
                </text>
              </g>
            );
          })}

          {/* Optional optimal range band */}
          {targetBand &&
            Number.isFinite(targetBand.min) &&
            Number.isFinite(targetBand.max) && (
              <rect
                x={padL}
                y={yAt(Math.min(yMax, targetBand.max))}
                width={plotW}
                height={Math.max(
                  2,
                  yAt(Math.max(yMin, targetBand.min)) -
                    yAt(Math.min(yMax, targetBand.max)),
                )}
                fill="#0b7a53"
                fillOpacity="0.11"
                stroke="#0b7a53"
                strokeOpacity="0.28"
                strokeDasharray="3 3"
              />
            )}

          {/* Area + Line paths */}
          {series.map((s) => {
            const pts = data
              .map((row, idx) => ({
                idx,
                x: xAt(idx),
                v: Number(row[s.key]),
                y: Number.isFinite(Number(row[s.key])) ? yAt(Number(row[s.key])) : null,
              }))
              .filter((p) => p.y !== null);

            if (!pts.length) return null;

            const lineD = pts
              .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
              .join(" ");
            const baseY = yAt(Math.max(yMin, 0));
            const areaD =
              pts.length > 1
                ? `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY.toFixed(1)} L ${pts[0].x.toFixed(1)} ${baseY.toFixed(1)} Z`
                : "";

            return (
              <g key={s.key}>
                {areaD && !s.noArea && (
                  <path d={areaD} fill={`url(#kb-area-${s.key})`} />
                )}
                {pts.length > 1 && (
                  <path
                    d={lineD}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {pts.map((p) => {
                  const isSel = p.idx === selectedIdx;
                  return (
                    <circle
                      key={p.idx}
                      cx={p.x}
                      cy={p.y}
                      r={isSel ? 5.2 : 3.4}
                      fill={isSel ? "#ffffff" : s.color}
                      stroke={s.color}
                      strokeWidth={isSel ? 2.8 : 1.5}
                    />
                  );
                })}
              </g>
            );
          })}

          {/* Active vertical crosshair */}
          {selectedRow && (
            <line
              x1={xAt(selectedIdx)}
              y1={padT}
              x2={xAt(selectedIdx)}
              y2={height - padB}
              stroke="#07110e"
              strokeOpacity="0.16"
              strokeDasharray="3 3"
            />
          )}

          {/* X-axis labels */}
          {data.map((row, idx) => {
            if (idx % labelStep !== 0 && idx !== data.length - 1) return null;
            return (
              <text
                key={`x-${idx}`}
                x={xAt(idx)}
                y={height - 10}
                textAnchor="middle"
                fontSize="10"
                fill="#07110e"
                fillOpacity={idx === selectedIdx ? 0.9 : 0.52}
                fontWeight={idx === selectedIdx ? "700" : "400"}
              >
                {row.label}
              </text>
            );
          })}

          {/* Invisible hit columns for easy mobile tap & desktop hover */}
          {data.map((_, idx) => {
            const step = data.length > 1 ? plotW / (data.length - 1) : plotW;
            const x = data.length > 1 ? xAt(idx) - step / 2 : padL;
            return (
              <rect
                key={`hit-${idx}`}
                x={Math.max(padL, x)}
                y={padT}
                width={Math.max(12, step)}
                height={plotH + padB}
                fill="transparent"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
                className="cursor-pointer"
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/**
 * Monthly Investment (Expense) vs Revenue (Income) grouped bar chart.
 */
export function DualBarChart({
  data = [],
  height = 220,
  emptyText = "Add expenses or sales in Financial Account to view monthly comparison.",
}) {
  const [activeIdx, setActiveIdx] = useState(null);

  if (!data.length) {
    return (
      <div className="grid h-44 place-items-center rounded-2xl border border-dashed border-ink/15 bg-cream/40 px-4 text-center text-xs text-ink/50">
        {emptyText}
      </div>
    );
  }

  const width = 620;
  const padL = 52;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(Number(d.expense) || 0, Number(d.income) || 0)),
  );
  const yMax = maxVal * 1.15;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * yMax);

  const slotW = plotW / data.length;
  const barW = Math.min(24, Math.max(7, slotW * 0.3));
  const selectedIdx =
    activeIdx != null && activeIdx < data.length ? activeIdx : data.length - 1;
  const active = data[selectedIdx];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-3 font-semibold text-ink/75">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-[#dc2626]/80" />
            Inputs
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-[#0b7a53]" />
            Sales
          </span>
        </div>
        {active && (
          <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-ink/10 bg-cream/80 px-2.5 py-0.5 text-[11px] font-semibold">
            <span className="text-ink/55">{active.label}:</span>
            <span className="text-red-600">-{formatCompactINR(active.expense)}</span>
            <span className="text-emerald">+{formatCompactINR(active.income)}</span>
            <span className={active.net >= 0 ? "text-emerald" : "text-red-600"}>
              ({active.net >= 0 ? "Profit " : "Loss "}
              {formatINR(Math.abs(active.net))})
            </span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full select-none"
        role="img"
        aria-label="Monthly investment vs revenue"
        onMouseLeave={() => setActiveIdx(null)}
      >
        {ticks.map((t, i) => {
          const y = padT + plotH - (t / yMax) * plotH;
          return (
            <g key={i}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#07110e"
                strokeOpacity={t === 0 ? 0.25 : 0.08}
                strokeDasharray={t === 0 ? undefined : "4 4"}
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="#07110e"
                fillOpacity="0.52"
              >
                {formatCompactINR(t)}
              </text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const cx = padL + i * slotW + slotW / 2;
          const expH = ((Number(d.expense) || 0) / yMax) * plotH;
          const incH = ((Number(d.income) || 0) / yMax) * plotH;
          const isSel = i === selectedIdx;

          return (
            <g
              key={d.monthKey}
              onMouseEnter={() => setActiveIdx(i)}
              onClick={() => setActiveIdx(i)}
              className="cursor-pointer"
            >
              {isSel && (
                <rect
                  x={padL + i * slotW + 2}
                  y={padT}
                  width={Math.max(4, slotW - 4)}
                  height={plotH}
                  rx="8"
                  fill="#0b7a53"
                  fillOpacity="0.06"
                />
              )}
              <rect
                x={cx - barW - 2}
                y={padT + plotH - expH}
                width={barW}
                height={Math.max(0, expH)}
                rx="4"
                fill="#dc2626"
                fillOpacity={isSel ? 0.92 : 0.68}
              />
              <rect
                x={cx + 2}
                y={padT + plotH - incH}
                width={barW}
                height={Math.max(0, incH)}
                rx="4"
                fill="#0b7a53"
                fillOpacity={isSel ? 1 : 0.78}
              />
              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                fontSize="10"
                fill="#07110e"
                fillOpacity={isSel ? 0.95 : 0.55}
                fontWeight={isSel ? "700" : "400"}
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Expense / Investment Category Donut Chart with legend.
 */
export function DonutBreakdownChart({
  items = [],
  total = 0,
  emptyText = "Add expenses to see your investment breakdown.",
}) {
  const [activeIdx, setActiveIdx] = useState(null);

  if (!items.length || total <= 0) {
    return (
      <div className="grid h-44 place-items-center rounded-2xl border border-dashed border-ink/15 bg-cream/40 px-4 text-center text-xs text-ink/50">
        {emptyText}
      </div>
    );
  }

  const size = 152;
  const cx = size / 2;
  const cy = size / 2;
  const r = 56;
  const stroke = 20;
  const circ = 2 * Math.PI * r;

  let offset = 0;
  const segments = items.map((item, idx) => {
    const frac = item.amount / total;
    const dash = Math.max(0, frac * circ);
    const seg = {
      ...item,
      idx,
      color: PALETTE[idx % PALETTE.length],
      dash,
      offset,
    };
    offset += dash;
    return seg;
  });

  const active = activeIdx != null ? segments[activeIdx] : segments[0];

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative shrink-0">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Investment breakdown">
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="#07110e"
            strokeOpacity="0.06"
            strokeWidth={stroke}
          />
          {segments.map((seg) => {
            const isActive = activeIdx === seg.idx;
            return (
              <circle
                key={seg.category}
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth={isActive ? stroke + 4 : stroke}
                strokeDasharray={`${seg.dash} ${circ}`}
                strokeDashoffset={-seg.offset}
                transform={`rotate(-90 ${cx} ${cy})`}
                onMouseEnter={() => setActiveIdx(seg.idx)}
                onClick={() => setActiveIdx(seg.idx)}
                className="cursor-pointer transition-all duration-150"
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="max-w-[76px] truncate text-[10px] font-semibold text-ink/55">
            {activeIdx != null ? active.category : "Total"}
          </span>
          <span className="text-sm font-extrabold text-ink">
            {formatCompactINR(activeIdx != null ? active.amount : total)}
          </span>
          {activeIdx != null && (
            <span className="text-[10px] font-bold text-emerald">
              {active.pct.toFixed(0)}%
            </span>
          )}
        </div>
      </div>

      <ul className="w-full space-y-1.5 text-xs">
        {segments.map((seg) => (
          <li key={seg.category}>
            <button
              type="button"
              onMouseEnter={() => setActiveIdx(seg.idx)}
              onMouseLeave={() => setActiveIdx(null)}
              onClick={() => setActiveIdx(activeIdx === seg.idx ? null : seg.idx)}
              className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors ${
                activeIdx === seg.idx ? "bg-sage/75" : "hover:bg-cream/80"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="truncate font-semibold text-ink">{seg.category}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="font-bold text-ink">{formatINR(seg.amount)}</span>
                <span className="ml-1.5 text-[10px] font-semibold text-ink/50">
                  {seg.pct.toFixed(0)}%
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Investment vs Revenue visual profit/loss comparison bar.
 */
export function ProfitLossGauge({ investment = 0, revenue = 0, net = 0, roiPct = 0 }) {
  const max = Math.max(1, investment, revenue);
  const invPct = Math.min(100, (investment / max) * 100);
  const revPct = Math.min(100, (revenue / max) * 100);
  const isProfit = net >= 0;

  return (
    <div className="space-y-3 rounded-2xl border border-ink/8 bg-cream/55 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-ink/70">Inputs vs Sales Summary</span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
            isProfit
              ? "bg-emerald/15 text-emerald"
              : "bg-red-100 text-red-700"
          }`}
        >
          {isProfit ? `Profit +${roiPct.toFixed(1)}% ROI` : `Loss ${roiPct.toFixed(1)}% ROI`}
        </span>
      </div>

      <div className="space-y-2.5">
        <div>
          <div className="mb-1 flex justify-between text-[11px] font-semibold">
            <span className="text-ink/65">Total Inputs (Investment)</span>
            <span className="text-red-600">{formatINR(investment)}</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-ink/8">
            <div
              className="h-full rounded-full bg-red-500/80 transition-all duration-500"
              style={{ width: `${invPct}%` }}
            />
          </div>
        </div>

        <div>
          <div className="mb-1 flex justify-between text-[11px] font-semibold">
            <span className="text-ink/65">Total Sales (Revenue)</span>
            <span className="text-emerald">{formatINR(revenue)}</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-ink/8">
            <div
              className="h-full rounded-full bg-emerald transition-all duration-500"
              style={{ width: `${revPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-ink/8 pt-2.5 text-xs">
        <span className="font-semibold text-ink/65">
          {isProfit ? "Net Profit" : "Net Loss"}
        </span>
        <span
          className={`text-base font-extrabold ${
            isProfit ? "text-emerald" : "text-red-600"
          }`}
        >
          {isProfit ? "+" : ""}
          {formatINR(net)}
        </span>
      </div>
    </div>
  );
}

/**
 * Water Parameter Optimal Range Gauge Bar.
 */
export function WaterParamBar({ label, value, unit, optMin, optMax, chartMin, chartMax, level }) {
  const num = Number(value);
  const span = chartMax - chartMin || 1;
  const optStartPct = Math.max(0, Math.min(100, ((optMin - chartMin) / span) * 100));
  const optEndPct = Math.max(optStartPct, Math.min(100, ((optMax - chartMin) / span) * 100));
  const markerPct = Number.isFinite(num)
    ? Math.max(2, Math.min(98, ((num - chartMin) / span) * 100))
    : null;

  const badgeClass =
    level === "optimal"
      ? "bg-emerald/15 text-emerald"
      : level === "caution"
        ? "bg-amber/25 text-amber-900"
        : level === "critical"
          ? "bg-red-100 text-red-700"
          : "bg-ink/8 text-ink/50";

  const dotClass =
    level === "optimal"
      ? "bg-emerald border-white"
      : level === "caution"
        ? "bg-amber-500 border-white"
        : "bg-red-600 border-white";

  return (
    <div className="space-y-1.5 rounded-xl border border-ink/8 bg-white px-3 py-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-bold text-ink">{label}</span>
        <div className="flex items-center gap-2">
          <span className="font-extrabold text-ink">
            {value !== "" && value != null ? `${value}${unit ? ` ${unit}` : ""}` : "—"}
          </span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}>
            {level === "optimal"
              ? "Optimal"
              : level === "caution"
                ? "Monitor"
                : level === "critical"
                  ? "Alert"
                  : "N/A"}
          </span>
        </div>
      </div>
      <div className="relative h-2.5 w-full rounded-full bg-ink/8">
        <div
          className="absolute inset-y-0 rounded-full bg-emerald/35"
          style={{ left: `${optStartPct}%`, width: `${Math.max(4, optEndPct - optStartPct)}%` }}
        />
        {markerPct !== null && (
          <span
            className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-sm ${dotClass}`}
            style={{ left: `${markerPct}%` }}
          />
        )}
      </div>
      <div className="flex justify-between text-[10px] text-ink/45">
        <span>{chartMin}</span>
        <span className="font-semibold text-emerald/85">
          Ideal: {optMin}–{optMax}
          {unit ? ` ${unit}` : ""}
        </span>
        <span>{chartMax}</span>
      </div>
    </div>
  );
}
