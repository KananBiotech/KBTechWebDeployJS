import { useState } from "react";
import { ArrowRight, Loader2, LocateFixed, MapPin } from "lucide-react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import AuthShell from "../components/auth/AuthShell.jsx";
import Field from "../components/auth/Field.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useUI } from "../context/UIContext.jsx";
import { reverseGeocode, saveUserLocation } from "../services/dashboard.js";

export default function LocationSetup() {
  const { user, updateUser } = useAuth();
  const { showToast, isAppMode } = useUI();
  const navigate = useNavigate();

  const saved = user?.location || {};
  const [form, setForm] = useState({
    area: saved.area || "",
    city: saved.city || "",
    district: saved.district || "",
    state: saved.state || "",
    country: saved.country || "India",
    pincode: saved.pincode || "",
    lat: saved.lat ?? null,
    lon: saved.lon ?? null,
    display_name: saved.display_name || "",
    source: saved.source || "manual",
  });
  const [gpsLoading, setGpsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  if (!user) return <Navigate to="/login" replace />;

  const set = (key) => (e) => {
    setError("");
    setForm((f) => ({ ...f, [key]: e.target.value, source: "manual" }));
  };

  const detectWithGPS = () => {
    if (!navigator.geolocation) {
      setError("GPS location is not supported on this device/browser. Please enter your area manually.");
      return;
    }
    setError("");
    setMessage("");
    setGpsLoading(true);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const geo = await reverseGeocode(lat, lon);
          setForm({
            area: geo.area || "",
            city: geo.city || "",
            district: geo.district || "",
            state: geo.state || "",
            country: geo.country || "India",
            pincode: geo.pincode || "",
            lat: geo.lat ?? lat,
            lon: geo.lon ?? lon,
            display_name: geo.display_name || "",
            source: "gps",
          });
          setMessage("Location detected from GPS and filled into the form below.");
        } catch (err) {
          setError(err.message || "Could not look up address from GPS coordinates.");
        } finally {
          setGpsLoading(false);
        }
      },
      (geoErr) => {
        setGpsLoading(false);
        if (geoErr.code === 1) {
          setError("Location permission was denied. Turn on location access or type your area manually.");
        } else if (geoErr.code === 2) {
          setError("Could not determine your GPS position. Make sure device location is turned on.");
        } else {
          setError("GPS request timed out. Please try again or enter your location manually.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const hasText = form.area.trim() || form.city.trim() || form.district.trim() || form.state.trim();
    if (!hasText && form.lat == null) {
      setError("Please enter your area/district or use Auto-detect with GPS.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const res = await saveUserLocation({
        area: form.area.trim(),
        city: form.city.trim(),
        district: form.district.trim(),
        state: form.state.trim(),
        country: form.country.trim() || "India",
        pincode: form.pincode.trim(),
        lat: form.lat,
        lon: form.lon,
        display_name: form.display_name.trim(),
        source: form.source,
      });
      if (res.user) updateUser(res.user);
      showToast("Your default farm location has been saved.", { title: "Location saved" });
      navigate(isAppMode ? "/app" : "/dashboard", { replace: true });
    } catch (err) {
      setError(err.message || "Could not save your location. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthShell mode="register">
      <p className="font-mono text-[11px] tracking-[0.22em] text-emerald uppercase">
        Step 2 of 2 · Farm Location
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-[-0.03em] text-ink">
        Set your location.
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-ink/60">
        We use this as your default location for live weather reports and pond care notes whenever GPS is turned off.
      </p>

      {/* Auto-detect GPS Button */}
      <button
        type="button"
        onClick={detectWithGPS}
        disabled={gpsLoading}
        className="mt-6 flex h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-emerald/30 bg-sage/60 text-sm font-semibold text-emerald transition-colors hover:bg-emerald hover:text-cream disabled:opacity-60"
      >
        {gpsLoading ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Fetching your GPS location...
          </>
        ) : (
          <>
            <LocateFixed className="size-4" aria-hidden="true" />
            Auto-fill using GPS
          </>
        )}
      </button>

      {message && (
        <p className="mt-3 flex items-center gap-2 rounded-xl border border-emerald/25 bg-sage/50 px-3.5 py-2.5 text-xs font-medium text-emerald">
          <MapPin className="size-3.5 shrink-0" />
          {message}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field
            label="Area / Village / Town"
            placeholder="e.g. Contai / Salt Lake"
            value={form.area}
            onChange={set("area")}
          />
          <Field
            label="City / Municipality"
            placeholder="e.g. Kolkata"
            value={form.city}
            onChange={set("city")}
          />
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field
            label="District"
            placeholder="e.g. Purba Medinipur"
            value={form.district}
            onChange={set("district")}
          />
          <Field
            label="State"
            placeholder="e.g. West Bengal"
            value={form.state}
            onChange={set("state")}
          />
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field
            label="PIN / Postal Code"
            placeholder="e.g. 721401"
            inputMode="numeric"
            value={form.pincode}
            onChange={set("pincode")}
          />
          <Field
            label="Country"
            placeholder="India"
            value={form.country}
            onChange={set("country")}
          />
        </div>

        {form.lat != null && form.lon != null && (
          <p className="font-mono text-[11px] text-ink/50">
            GPS coordinates captured: {Number(form.lat).toFixed(4)}, {Number(form.lon).toFixed(4)}
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="group mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink font-semibold text-cream transition-colors hover:bg-emerald disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <>
              {isAppMode ? "Save & start shopping" : "Save & open dashboard"}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </>
          )}
        </button>

        <div className="pt-1 text-center">
          <Link
            to={isAppMode ? "/app" : "/dashboard"}
            className="text-xs font-medium text-ink/55 transition-colors hover:text-ink"
          >
            Skip for now
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
