import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Info, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { FARM_ROUTES, readBatches, saveBatches } from "./farmShared.js";

export default function FishManagementPage({ userId }) {
  const [batches, setBatches] = useState(() => readBatches(userId));
  const [pondName, setPondName] = useState("");
  const [species, setSpecies] = useState("Rohu");
  const [batchCount, setBatchCount] = useState("");
  const [batchAvgG, setBatchAvgG] = useState("");
  const [batchStatus, setBatchStatus] = useState("Growing");

  useEffect(() => {
    setBatches(readBatches(userId));
  }, [userId]);

  useEffect(() => {
    saveBatches(userId, batches);
  }, [batches, userId]);

  const summary = useMemo(() => {
    const totalFish = batches.reduce((sum, b) => sum + (Number(b.count) || 0), 0);
    const totalBiomassKg = batches.reduce(
      (sum, b) => sum + ((Number(b.count) || 0) * (Number(b.avgWeightG) || 0)) / 1000,
      0,
    );
    const readyCount = batches.filter((b) => b.status === "Ready to Harvest").length;
    return { totalFish, totalBiomassKg, readyCount };
  }, [batches]);

  const handleAddBatch = (e) => {
    e.preventDefault();
    const cleanPond = pondName.trim();
    const cleanSpecies = species.trim();
    const countNum = Number(batchCount);
    const weightNum = Number(batchAvgG);
    if (!cleanPond || !cleanSpecies || !Number.isFinite(countNum) || countNum <= 0) return;

    const newBatch = {
      id: `b-${Date.now()}`,
      pondName: cleanPond,
      species: cleanSpecies,
      count: Math.round(countNum),
      avgWeightG: Number.isFinite(weightNum) && weightNum > 0 ? Math.round(weightNum) : 0,
      status: batchStatus,
      createdAt: new Date().toISOString(),
    };
    setBatches((prev) => [newBatch, ...prev]);
    setPondName("");
    setBatchCount("");
    setBatchAvgG("");
  };

  const handleBatchStatusChange = (id, status) => {
    setBatches((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
  };

  const handleRemoveBatch = (id) => {
    setBatches((prev) => prev.filter((b) => b.id !== id));
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          to={FARM_ROUTES.overview}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to Farm Management
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl border border-ink/10 bg-white p-1.5 shadow-xs">
            <img
              src="/fish-management-logo.png"
              alt="Fish Management"
              className="size-full object-contain"
            />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Fish Management
            </h1>
            <p className="text-sm text-ink/60">
              Keep a live record of your stocked ponds, fish counts, average weights, and harvest readiness.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="space-y-5 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)] sm:p-7 lg:col-span-8">
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            <div className="rounded-2xl border border-ink/10 bg-cream/60 p-4">
              <p className="text-[11px] font-medium text-ink/55">Batches</p>
              <p className="mt-1 text-2xl font-bold text-ink">{batches.length}</p>
            </div>
            <div className="rounded-2xl border border-emerald/25 bg-sage/60 p-4">
              <p className="text-[11px] font-medium text-emerald">Total Fish</p>
              <p className="mt-1 text-2xl font-bold text-emerald">
                {summary.totalFish.toLocaleString("en-IN")}
              </p>
            </div>
            <div className="rounded-2xl border border-ink/10 bg-cream/60 p-4">
              <p className="text-[11px] font-medium text-ink/55">Ready to Harvest</p>
              <p className="mt-1 text-2xl font-bold text-ink">{summary.readyCount}</p>
            </div>
            <div className="rounded-2xl border border-ink/10 bg-ink p-4 text-cream">
              <p className="text-[11px] font-medium text-cream/65">Est. Biomass</p>
              <p className="mt-1 text-2xl font-bold text-mint">
                {summary.totalBiomassKg.toFixed(0)} kg
              </p>
            </div>
          </div>

          <form
            onSubmit={handleAddBatch}
            className="grid gap-2.5 rounded-2xl border border-ink/10 bg-cream/45 p-4 sm:grid-cols-12"
          >
            <input
              type="text"
              placeholder="Pond name (e.g. Pond A)"
              value={pondName}
              onChange={(e) => setPondName(e.target.value)}
              className="h-10 rounded-xl border border-ink/15 bg-white px-3 text-xs outline-none focus:border-emerald sm:col-span-3"
            />
            <input
              type="text"
              placeholder="Species (e.g. Rohu)"
              value={species}
              onChange={(e) => setSpecies(e.target.value)}
              className="h-10 rounded-xl border border-ink/15 bg-white px-3 text-xs outline-none focus:border-emerald sm:col-span-2"
            />
            <input
              type="number"
              min="1"
              placeholder="Fish qty"
              value={batchCount}
              onChange={(e) => setBatchCount(e.target.value)}
              className="h-10 rounded-xl border border-ink/15 bg-white px-3 text-xs outline-none focus:border-emerald sm:col-span-2"
            />
            <input
              type="number"
              min="0"
              placeholder="Avg g"
              value={batchAvgG}
              onChange={(e) => setBatchAvgG(e.target.value)}
              className="h-10 rounded-xl border border-ink/15 bg-white px-3 text-xs outline-none focus:border-emerald sm:col-span-2"
            />
            <select
              aria-label="Initial batch status"
              value={batchStatus}
              onChange={(e) => setBatchStatus(e.target.value)}
              className="h-10 rounded-xl border border-ink/15 bg-white px-2.5 text-xs outline-none focus:border-emerald sm:col-span-3"
            >
              <option value="Growing">Growing</option>
              <option value="Ready to Harvest">Ready to Harvest</option>
              <option value="Harvested">Harvested</option>
            </select>
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-bold text-mint transition-colors hover:bg-emerald hover:text-cream sm:col-span-12"
            >
              <Plus className="size-4" aria-hidden="true" />
              Add Fish Batch
            </button>
          </form>

          {batches.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-ink/15 px-4 py-12 text-center text-xs text-ink/50">
              No fish batches added yet. Use the form above to track your pond stock (saved locally in this browser).
            </p>
          ) : (
            <div className="space-y-2.5">
              {batches.map((batch) => (
                <div
                  key={batch.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-cream/35 px-4 py-3.5 text-xs"
                >
                  <div>
                    <p className="text-sm font-bold text-ink">
                      {batch.pondName} · <span className="text-emerald">{batch.species}</span>
                    </p>
                    <p className="mt-0.5 text-ink/60">
                      {Number(batch.count).toLocaleString("en-IN")} fish
                      {batch.avgWeightG ? ` · Avg ${batch.avgWeightG} g` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Status for ${batch.pondName}`}
                      value={batch.status}
                      onChange={(e) => handleBatchStatusChange(batch.id, e.target.value)}
                      className="h-9 rounded-xl border border-ink/15 bg-white px-3 text-xs font-semibold outline-none focus:border-emerald"
                    >
                      <option value="Growing">Growing</option>
                      <option value="Ready to Harvest">Ready to Harvest</option>
                      <option value="Harvested">Harvested</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleRemoveBatch(batch.id)}
                      aria-label={`Remove ${batch.pondName}`}
                      className="grid size-9 place-items-center rounded-xl border border-red-200 bg-red-50 text-red-600 transition-colors hover:bg-red-600 hover:text-white"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-3 rounded-[26px] border border-ink/10 bg-sage/45 p-5 sm:p-6 lg:col-span-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-ink">
            <Info className="size-4 text-emerald" aria-hidden="true" />
            Stocking Notes
          </h2>
          <div className="rounded-2xl border border-ink/8 bg-paper p-3.5 text-xs">
            <p className="font-bold text-ink">Sample weight every 15 days</p>
            <p className="mt-1 leading-relaxed text-ink/60">
              Weigh 20–30 fish per pond fortnightly to keep feed ration calculations accurate.
            </p>
          </div>
          <div className="rounded-2xl border border-ink/8 bg-paper p-3.5 text-xs">
            <p className="font-bold text-ink">Local browser storage</p>
            <p className="mt-1 leading-relaxed text-ink/60">
              Your pond batch records are saved automatically on this device for quick access.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
