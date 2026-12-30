import { useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, Info, Stethoscope } from "lucide-react";
import { Link } from "react-router-dom";
import { FARM_ROUTES, STATUS_STYLES } from "./farmShared.js";

const SYMPTOMS = [
  {
    id: "gasping",
    label: "Surface gasping / gulping air",
    severity: 2,
    note: "Often indicates low dissolved oxygen or high ammonia stress.",
  },
  {
    id: "white_spots",
    label: "White spots on body or fins",
    severity: 2,
    note: "Possible fungal or parasitic (Ich) infection. Isolate affected fish if possible.",
  },
  {
    id: "red_fins",
    label: "Red streaks, ulcers, or fin rot",
    severity: 3,
    note: "Likely bacterial infection triggered by poor water quality or handling injury.",
  },
  {
    id: "erratic",
    label: "Erratic swimming or flashing",
    severity: 2,
    note: "Could signal gill parasites, pH shock, or ammonia toxicity.",
  },
  {
    id: "no_appetite",
    label: "Reduced feeding / loss of appetite",
    severity: 1,
    note: "Monitor water temperature, dissolved oxygen, and feed freshness.",
  },
  {
    id: "cloudy_eyes",
    label: "Cloudy or bulging eyes",
    severity: 2,
    note: "Associated with bacterial stress or elevated dissolved gases.",
  },
  {
    id: "swollen_belly",
    label: "Swollen belly / raised scales",
    severity: 3,
    note: "Possible dropsy or internal infection. Pause heavy feeding and consult Fish Doctor.",
  },
];

export default function FishHealthPage({ onOpenVoice }) {
  const [selectedSymptoms, setSelectedSymptoms] = useState([]);

  const analysis = useMemo(() => {
    const picked = SYMPTOMS.filter((s) => selectedSymptoms.includes(s.id));
    const score = picked.reduce((sum, s) => sum + s.severity, 0);
    if (picked.length === 0) {
      return {
        level: "optimal",
        title: "No symptoms reported",
        summary: "Select any abnormal behavior or visual signs observed in your pond to evaluate risk.",
        picked,
      };
    }
    if (score >= 5 || picked.some((s) => s.severity === 3)) {
      return {
        level: "critical",
        title: "High Health Risk",
        summary:
          "Pause feeding temporarily, increase aeration, check DO & ammonia, and consult Fish Doctor immediately.",
        picked,
      };
    }
    return {
      level: "caution",
      title: "Moderate Stress / Risk",
      summary:
        "Observe affected fish closely over the next 24 hours, test pond water, and reduce ration by 20–30%.",
      picked,
    };
  }, [selectedSymptoms]);

  const toggleSymptom = (id) => {
    setSelectedSymptoms((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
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
                src="/fish-health-logo.png"
                alt="Fish Health Analysis"
                className="size-full object-contain"
              />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                Fish Health Analysis
              </h1>
              <p className="text-sm text-ink/60">
                Select any observed fish symptoms to assess risk and get immediate care guidance.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenVoice}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-xs font-bold text-mint transition-colors hover:bg-emerald hover:text-cream"
        >
          <Stethoscope className="size-4" aria-hidden="true" />
          Ask Fish Doctor
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="space-y-5 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)] sm:p-7 lg:col-span-8">
          <div>
            <p className="mb-3 text-xs font-bold tracking-wider text-ink/55 uppercase">
              Select Observed Symptoms
            </p>
            <div className="flex flex-wrap gap-2.5">
              {SYMPTOMS.map((sym) => {
                const active = selectedSymptoms.includes(sym.id);
                return (
                  <button
                    key={sym.id}
                    type="button"
                    onClick={() => toggleSymptom(sym.id)}
                    className={`rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? "border-ink bg-ink text-mint"
                        : "border-ink/12 bg-cream/55 text-ink/75 hover:border-emerald hover:text-emerald"
                    }`}
                  >
                    {sym.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`rounded-2xl border p-5 ${STATUS_STYLES[analysis.level]}`}>
            <div className="flex items-start gap-3">
              {analysis.level === "optimal" ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              )}
              <div>
                <p className="text-base font-bold">{analysis.title}</p>
                <p className="mt-1 text-xs leading-relaxed opacity-90">{analysis.summary}</p>
              </div>
            </div>

            {analysis.picked.length > 0 && (
              <ul className="mt-4 space-y-2 border-t border-current/15 pt-4 text-xs">
                {analysis.picked.map((sym) => (
                  <li key={sym.id}>
                    <strong>{sym.label}:</strong> {sym.note}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <aside className="space-y-3 rounded-[26px] border border-ink/10 bg-sage/45 p-5 sm:p-6 lg:col-span-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-ink">
            <Info className="size-4 text-emerald" aria-hidden="true" />
            Health Checks
          </h2>
          <div className="rounded-2xl border border-ink/8 bg-paper p-3.5 text-xs">
            <p className="font-bold text-ink">Watch gills after heavy rain</p>
            <p className="mt-1 leading-relaxed text-ink/60">
              Runoff can drop pH quickly and stress fish. Inspect feeding response after storms.
            </p>
          </div>
          <div className="rounded-2xl border border-ink/8 bg-paper p-3.5 text-xs">
            <p className="font-bold text-ink">Quarantine new seed stock</p>
            <p className="mt-1 leading-relaxed text-ink/60">
              Always acclimatize and inspect fingerlings before releasing them into main grow-out ponds.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
