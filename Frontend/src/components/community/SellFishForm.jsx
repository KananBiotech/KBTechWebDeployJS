import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  LocateFixed,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  X,
} from "lucide-react";
import {
  analyzeSellFishPhoto,
  COMMUNITY_CATEGORIES,
  compressImageFile,
  createCommunityListing,
  DELIVERY_OPTIONS,
  FARMING_TYPES,
  LISTING_UNITS,
  POPULAR_FISH,
} from "../../services/community.js";
import { reverseGeocode } from "../../services/dashboard.js";
import FishCard from "./FishCard.jsx";

export default function SellFishForm({ user, onCreated }) {
  const cameraInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const savedLoc = user?.location || {};

  const [form, setForm] = useState({
    fish_name: "",
    category: "Fresh Fish",
    price: "",
    unit: "kg",
    quantity: "",
    min_order: "1",
    avg_weight: "",
    freshness: "Fresh Harvest",
    harvest_date: new Date().toISOString().slice(0, 10),
    farming_type: "Earthen Pond",
    delivery_option: "Both",
    description: "",
    image_url: "",
    farm_name: "",
    owner_name: user?.name || "",
    phone: "",
    whatsapp: "",
    farm_size: "",
    area: savedLoc.area || "",
    city: savedLoc.city || "",
    district: savedLoc.district || "",
    state: savedLoc.state || "",
    pincode: savedLoc.pincode || "",
    lat: savedLoc.lat ?? null,
    lon: savedLoc.lon ?? null,
  });

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [facingMode, setFacingMode] = useState("environment");
  const [cameraError, setCameraError] = useState("");
  const [capturedAt, setCapturedAt] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState(null);
  const [rejectedMsg, setRejectedMsg] = useState("");
  const [compressing, setCompressing] = useState(false);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const stopCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
    setCameraLoading(false);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraOpen]);

  const startLiveCamera = async (nextFacing = facingMode) => {
    setError("");
    setCameraError("");
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      // Fallback strictly to device camera (capture="environment") on older WebViews / HTTP LAN
      cameraInputRef.current?.click();
      return;
    }

    setCameraLoading(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: nextFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setFacingMode(nextFacing);
      setCameraOpen(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      const denied = err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
      if (denied) {
        setCameraError(
          "Camera permission was denied. Allow camera access in your browser/app settings to capture a live fish photo.",
        );
      } else {
        setCameraError(
          "Live camera preview isn't available here. Trying device camera instead...",
        );
        cameraInputRef.current?.click();
      }
    } finally {
      setCameraLoading(false);
    }
  };

  const switchCamera = () => {
    const next = facingMode === "environment" ? "user" : "environment";
    startLiveCamera(next);
  };

  const verifyCapturedPhoto = useCallback(async (dataUrl) => {
    setVerifying(true);
    setRejectedMsg("");
    setVerification(null);
    setError("");
    try {
      const res = await analyzeSellFishPhoto(dataUrl);
      if (!res?.valid || res?.is_real_fish === false) {
        setForm((prev) => ({ ...prev, image_url: "" }));
        setCapturedAt("");
        setVerification(null);
        setRejectedMsg(
          res?.reason ||
            "This is not a real fish photo. Please capture again with a real fish in front of your camera.",
        );
        return;
      }

      setForm((prev) => {
        const next = { ...prev, image_url: dataUrl };
        if (res.fish_name) {
          next.fish_name = res.fish_name;
        }
        if (res.category && COMMUNITY_CATEGORIES.includes(res.category)) {
          next.category = res.category;
        }
        return next;
      });
      setCapturedAt(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      );
      setVerification(res);
    } catch (err) {
      // Clear unverified photo on server/API failure so unverified uploads don't slip through
      setForm((prev) => ({ ...prev, image_url: "" }));
      setCapturedAt("");
      setVerification(null);
      setRejectedMsg(
        err?.message ||
          "Could not verify the photo with KBTech AI right now. Please try capturing again.",
      );
    } finally {
      setVerifying(false);
    }
  }, []);

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError("Camera is still warming up. Please tap Capture again.");
      return;
    }
    const maxDim = 960;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    setForm((prev) => ({ ...prev, image_url: dataUrl }));
    stopCamera();
    verifyCapturedPhoto(dataUrl);
  };

  const handleImageFile = async (file) => {
    if (!file) return;
    setError("");
    setCameraError("");
    setRejectedMsg("");
    setCompressing(true);
    try {
      const dataUrl = await compressImageFile(file);
      setForm((prev) => ({ ...prev, image_url: dataUrl }));
      setCompressing(false);
      await verifyCapturedPhoto(dataUrl);
    } catch (err) {
      setError(err.message || "Could not process captured photo.");
      setCompressing(false);
    }
  };

  const useGpsLocation = () => {
    if (!navigator.geolocation) {
      setError("GPS geolocation is not supported on this device/browser.");
      return;
    }
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const addr = await reverseGeocode(lat, lon);
          setForm((prev) => ({
            ...prev,
            area: addr.area || prev.area,
            city: addr.city || prev.city,
            district: addr.district || prev.district,
            state: addr.state || prev.state,
            pincode: addr.pincode || prev.pincode,
            lat: addr.lat ?? lat,
            lon: addr.lon ?? lon,
          }));
        } catch (err) {
          setError(err.message || "Could not detect farm address from GPS.");
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setError("Location permission denied. Please enter your village/city and district manually.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess(false);

    if (verifying) {
      setError("Please wait for KBTech AI to finish verifying your fish photo.");
      return;
    }
    if (form.fish_name.trim().length < 2) {
      setError("Please enter the name of the fish or item you want to sell.");
      return;
    }
    if (!Number(form.price) || Number(form.price) <= 0) {
      setError("Please enter a valid selling price (₹).");
      return;
    }
    if (!Number(form.quantity) || Number(form.quantity) <= 0) {
      setError("Please enter the available stock quantity.");
      return;
    }
    if (form.farm_name.trim().length < 2) {
      setError("Please enter your farm or hatchery name.");
      return;
    }
    if (form.phone.replace(/\D/g, "").length < 7) {
      setError("Please enter a valid phone number so nearby buyers can call you.");
      return;
    }
    if (!form.area && !form.city && !form.district && !form.state && form.lat === null) {
      setError("Please add your farm location or tap 'Use My GPS'.");
      return;
    }

    setSubmitting(true);
    try {
      const displayName = [form.area, form.city, form.district, form.state]
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .join(", ");

      const created = await createCommunityListing({
        fish_name: form.fish_name.trim(),
        category: form.category,
        price: Number(form.price),
        unit: form.unit,
        quantity: Number(form.quantity),
        min_order: Number(form.min_order) || 1,
        avg_weight: form.avg_weight.trim(),
        freshness: form.freshness.trim(),
        harvest_date: form.harvest_date,
        farming_type: form.farming_type,
        delivery_option: form.delivery_option,
        description: form.description.trim(),
        image_url: form.image_url.trim(),
        farm: {
          name: form.farm_name.trim(),
          owner_name: form.owner_name.trim() || user?.name || "Farmer",
          phone: form.phone.trim(),
          whatsapp: (form.whatsapp || form.phone).trim(),
          farm_size: form.farm_size.trim(),
          location: {
            area: form.area.trim(),
            city: form.city.trim(),
            district: form.district.trim(),
            state: form.state.trim(),
            country: "India",
            pincode: form.pincode.trim(),
            display_name: displayName,
            lat: form.lat,
            lon: form.lon,
            source: form.lat !== null ? "gps" : "manual",
          },
        },
      });
      setSuccess(true);
      onCreated?.(created);
    } catch (err) {
      setError(err.message || "Could not publish listing. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const previewListing = {
    fish_name: form.fish_name || "Fresh Rohu Fish",
    category: form.category,
    price: Number(form.price) || 190,
    unit: form.unit,
    quantity: Number(form.quantity) || 100,
    avg_weight: form.avg_weight || "1.2 kg avg",
    farming_type: form.farming_type,
    delivery_option: form.delivery_option,
    description:
      form.description ||
      "Farm-fresh harvest fed on balanced floating pellets. Healthy, active stock ready for pickup.",
    image_url: form.image_url,
    status: "available",
    proximity_label: form.lat !== null ? "GPS Ready" : form.district || "",
    farm: {
      name: form.farm_name || "Your Aqua Farm",
      owner_name: form.owner_name || user?.name || "Farmer",
      location: {
        area: form.area,
        city: form.city,
        district: form.district || "Your District",
        state: form.state || "West Bengal",
      },
    },
  };

  return (
    <div className="grid w-full min-w-0 gap-5 sm:gap-6 lg:grid-cols-12 lg:gap-8">
      {/* Form */}
      <form onSubmit={handleSubmit} className="min-w-0 space-y-5 sm:space-y-6 lg:col-span-8">
        {/* Step 1: Real-Time Camera Capture Only (No Gallery / File Upload) */}
        <section className="min-w-0 overflow-hidden rounded-[26px] border border-ink/10 bg-paper p-4 sm:p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ink text-xs font-bold text-mint">
                01
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold leading-tight text-ink sm:text-lg">
                  Capture Live Fish Photo
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-ink/55">
                  Real-time phone camera capture only — gallery upload is disabled for buyer trust.
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sage px-2.5 py-1 text-[10px] font-bold text-emerald uppercase">
              <Camera className="size-3" aria-hidden="true" />
              Live Camera Only
            </span>
          </div>

          <div className="mt-5 relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald/25 bg-cream/55 p-4 text-center sm:p-6">
            {/* Hidden camera-only fallback (used strictly if browser blocks live WebRTC preview) */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                handleImageFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />

            {cameraOpen ? (
              <div className="w-full max-w-md space-y-3">
                <div className="relative overflow-hidden rounded-2xl border border-ink/15 bg-black">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-xs">
                    <span className="size-1.5 animate-pulse rounded-full bg-red-500" />
                    Live Preview
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={switchCamera}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-ink/15 bg-paper px-3.5 text-xs font-semibold text-ink hover:border-emerald"
                  >
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                    Flip Camera
                  </button>
                  <button
                    type="button"
                    onClick={captureFromVideo}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald px-5 text-xs font-bold text-white shadow-sm hover:bg-ink hover:text-mint"
                  >
                    <Camera className="size-4" aria-hidden="true" />
                    Capture Photo
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex h-10 items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3.5 text-xs font-semibold text-red-600 hover:bg-red-600 hover:text-white"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    Cancel
                  </button>
                </div>
              </div>
            ) : form.image_url ? (
              <div className="w-full max-w-md space-y-2.5">
                <div className="relative overflow-hidden rounded-2xl border border-ink/10">
                  <img
                    src={form.image_url}
                    alt="Captured live photo"
                    className={`aspect-[16/10] w-full object-cover ${verifying ? "opacity-70" : ""}`}
                  />
                  {verifying ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ink/55 px-4 text-center text-cream backdrop-blur-xs">
                      <Loader2 className="size-7 animate-spin text-mint" aria-hidden="true" />
                      <p className="text-xs font-bold">
                        Analyzing with KBTech AI...
                      </p>
                      <p className="max-w-[240px] text-[11px] leading-snug text-cream/80">
                        Checking if this is a real fish photo &amp; detecting species
                      </p>
                    </div>
                  ) : (
                    <>
                      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-emerald px-2.5 py-1 text-[10px] font-bold text-white shadow-sm">
                        <ShieldCheck className="size-3" aria-hidden="true" />
                        {verification?.fish_name
                          ? `Verified · ${verification.fish_name} (${verification.confidence || 0}%)`
                          : `Verified Real Fish${capturedAt ? ` · ${capturedAt}` : ""}`}
                      </span>
                      <div className="absolute right-2.5 bottom-2.5 flex gap-2">
                        <button
                          type="button"
                          onClick={() => startLiveCamera()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-ink/85 px-3 py-1.5 text-xs font-semibold text-cream backdrop-blur-md hover:bg-emerald"
                        >
                          <Camera className="size-3.5" aria-hidden="true" />
                          Retake
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setForm((p) => ({ ...p, image_url: "" }));
                            setCapturedAt("");
                            setVerification(null);
                            setRejectedMsg("");
                          }}
                          className="grid size-8 place-items-center rounded-xl bg-red-600 text-white hover:bg-red-700"
                          aria-label="Remove captured photo"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {!verifying && verification && (
                  <div className="rounded-xl border border-emerald/25 bg-sage/70 px-3.5 py-2.5 text-left text-[11px]">
                    <p className="flex items-center gap-1.5 font-bold text-emerald">
                      <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
                      {verification.fish_name
                        ? `KBTech AI detected "${verification.fish_name}" — auto-filled Fish / Item Name below!`
                        : "Real fish photo verified by KBTech AI."}
                    </p>
                    {verification.reason && (
                      <p className="mt-0.5 text-ink/65">{verification.reason}</p>
                    )}
                    {verification.drive_upload?.message && (
                      <p className="mt-1 font-semibold text-ink/75">
                        Drive: {verification.drive_upload.message}
                        {verification.drive_upload.folder_path && verification.drive_upload.uploaded
                          ? ""
                          : verification.drive_upload.folder_path
                            ? ` (${verification.drive_upload.folder_path})`
                            : ""}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="py-5">
                {rejectedMsg && (
                  <div className="mx-auto mb-4 max-w-md rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-left">
                    <p className="flex items-center gap-1.5 text-xs font-extrabold text-red-700">
                      <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                      Photo Not Accepted — Capture Again
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-red-700/85">
                      {rejectedMsg}
                    </p>
                  </div>
                )}
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage text-emerald">
                  {compressing || cameraLoading ? (
                    <Loader2 className="size-6 animate-spin" aria-hidden="true" />
                  ) : (
                    <Camera className="size-6" aria-hidden="true" />
                  )}
                </span>
                <p className="mt-3 text-sm font-semibold text-ink">
                  {compressing
                    ? "Optimizing captured photo..."
                    : cameraLoading
                      ? "Opening live camera..."
                      : "Take a real-time photo with your camera"}
                </p>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-ink/50">
                  KBTech AI checks if it&apos;s a real fish &amp; auto-fills the fish name. Stored in Drive under Sell Fish/&lt;Fish Name&gt;.
                </p>
                <button
                  type="button"
                  onClick={() => startLiveCamera()}
                  disabled={cameraLoading || compressing}
                  className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-5 text-xs font-bold text-mint transition-colors hover:bg-emerald hover:text-cream disabled:opacity-60"
                >
                  <Camera className="size-4" aria-hidden="true" />
                  {rejectedMsg ? "Recapture Real Fish Photo" : "Open Camera & Capture"}
                </button>
              </div>
            )}

            {cameraError && (
              <p className="mt-3 max-w-md rounded-xl border border-amber/40 bg-amber/15 px-3 py-2 text-[11px] font-medium text-amber-900">
                {cameraError}
              </p>
            )}
          </div>
        </section>

        {/* Step 2: Fish & Pricing Details */}
        <section className="min-w-0 overflow-hidden rounded-[26px] border border-ink/10 bg-paper p-4 sm:p-6 md:p-8">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ink text-xs font-bold text-mint">
              02
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-bold leading-tight text-ink sm:text-lg">
                Fish &amp; Pricing Details
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-ink/55">
                Pick a popular species or type anything you want to sell — fish, seed, feed, or equipment.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-1.5">
            {POPULAR_FISH.slice(0, 10).map((fish) => (
              <button
                key={fish}
                type="button"
                onClick={() => setForm((p) => ({ ...p, fish_name: fish }))}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  form.fish_name === fish
                    ? "border-ink bg-ink text-mint"
                    : "border-ink/12 bg-cream text-ink/70 hover:border-emerald"
                }`}
              >
                + {fish}
              </button>
            ))}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                Fish / Item Name *
              </label>
              <input
                type="text"
                placeholder="e.g. Fresh Live Rohu"
                value={form.fish_name}
                onChange={set("fish_name")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-4 text-sm outline-none focus:border-emerald"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">Category</label>
              <select
                value={form.category}
                onChange={set("category")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-3 text-sm outline-none focus:border-emerald"
              >
                {COMMUNITY_CATEGORIES.filter((c) => c !== "All").map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                Selling Price (₹) *
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="1"
                  step="any"
                  placeholder="190"
                  value={form.price}
                  onChange={set("price")}
                  className="h-11 flex-1 rounded-xl border border-ink/15 bg-white px-4 text-sm font-semibold outline-none focus:border-emerald"
                />
                <select
                  aria-label="Price unit"
                  value={form.unit}
                  onChange={set("unit")}
                  className="h-11 w-28 rounded-xl border border-ink/15 bg-white px-2.5 text-sm outline-none focus:border-emerald"
                >
                  {LISTING_UNITS.map((u) => (
                    <option key={u} value={u}>
                      / {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                  Available Qty *
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  placeholder="250"
                  value={form.quantity}
                  onChange={set("quantity")}
                  className="h-11 w-full rounded-xl border border-ink/15 bg-white px-3 text-sm outline-none focus:border-emerald"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                  Min Order ({form.unit})
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  placeholder="1"
                  value={form.min_order}
                  onChange={set("min_order")}
                  className="h-11 w-full rounded-xl border border-ink/15 bg-white px-3 text-sm outline-none focus:border-emerald"
                />
                <p className="mt-1 text-[10px] leading-tight text-ink/50">
                  Smallest qty a buyer can order (keep 1 to allow any qty).
                </p>
                {Number(form.quantity) > 1 &&
                  Number(form.min_order) >= Number(form.quantity) && (
                    <p className="mt-1 text-[10px] leading-tight font-semibold text-amber-700">
                      Note: Buyers must purchase all {form.quantity} {form.unit} at once.
                    </p>
                  )}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                Avg. Fish Weight / Size Grade
              </label>
              <input
                type="text"
                placeholder="e.g. 1.2 - 1.5 kg per piece"
                value={form.avg_weight}
                onChange={set("avg_weight")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-4 text-sm outline-none focus:border-emerald"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                Freshness / Condition
              </label>
              <input
                type="text"
                placeholder="Live, Fresh Harvest, Chilled..."
                value={form.freshness}
                onChange={set("freshness")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-4 text-sm outline-none focus:border-emerald"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                Harvest Date
              </label>
              <input
                type="date"
                value={form.harvest_date}
                onChange={set("harvest_date")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-4 text-sm outline-none focus:border-emerald"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                Farming / Culture Type
              </label>
              <select
                value={form.farming_type}
                onChange={set("farming_type")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-3 text-sm outline-none focus:border-emerald"
              >
                {FARMING_TYPES.map((ft) => (
                  <option key={ft} value={ft}>
                    {ft}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                Quality Notes & Description
              </label>
              <textarea
                rows={3}
                placeholder="Share water quality, feed type (floating pellets/organic), disease-free check, or bulk discount info..."
                value={form.description}
                onChange={set("description")}
                className="w-full resize-y rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm outline-none focus:border-emerald"
              />
            </div>
          </div>
        </section>

        {/* Step 3: Farm Details */}
        <section className="min-w-0 overflow-hidden rounded-[26px] border border-ink/10 bg-paper p-4 sm:p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ink text-xs font-bold text-mint">
                03
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold leading-tight text-ink sm:text-lg">
                  Farm Details &amp; Location
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-ink/55">
                  GPS location helps nearby buyers discover your farm 1st when searching!
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={useGpsLocation}
              disabled={locating}
              className="inline-flex items-center gap-2 rounded-full bg-sage px-4 py-2 text-xs font-bold text-emerald transition-colors hover:bg-emerald hover:text-cream disabled:opacity-60"
            >
              {locating ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <LocateFixed className="size-3.5" aria-hidden="true" />
              )}
              {locating ? "Detecting GPS..." : "Use My Farm GPS"}
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                Farm / Hatchery Name *
              </label>
              <input
                type="text"
                placeholder="e.g. Mondal Aqua Farm"
                value={form.farm_name}
                onChange={set("farm_name")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-4 text-sm outline-none focus:border-emerald"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                Farmer / Contact Person
              </label>
              <input
                type="text"
                placeholder="Your full name"
                value={form.owner_name}
                onChange={set("owner_name")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-4 text-sm outline-none focus:border-emerald"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                Contact Phone Number *
              </label>
              <input
                type="tel"
                placeholder="+91 98765 43210"
                value={form.phone}
                onChange={set("phone")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-4 text-sm outline-none focus:border-emerald"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                WhatsApp Number (optional)
              </label>
              <input
                type="tel"
                placeholder="Same as phone if blank"
                value={form.whatsapp}
                onChange={set("whatsapp")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-4 text-sm outline-none focus:border-emerald"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                Delivery / Pickup Option
              </label>
              <select
                value={form.delivery_option}
                onChange={set("delivery_option")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-3 text-sm outline-none focus:border-emerald"
              >
                {DELIVERY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                Pond / Farm Size (optional)
              </label>
              <input
                type="text"
                placeholder="e.g. 2.5 acres / 4 ponds"
                value={form.farm_size}
                onChange={set("farm_size")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-4 text-sm outline-none focus:border-emerald"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">
                Village / Area *
              </label>
              <input
                type="text"
                placeholder="e.g. Krishnanagar"
                value={form.area}
                onChange={set("area")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-4 text-sm outline-none focus:border-emerald"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">City / Town</label>
              <input
                type="text"
                placeholder="e.g. Nadia"
                value={form.city}
                onChange={set("city")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-4 text-sm outline-none focus:border-emerald"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">District *</label>
              <input
                type="text"
                placeholder="e.g. North 24 Parganas"
                value={form.district}
                onChange={set("district")}
                className="h-11 w-full rounded-xl border border-ink/15 bg-white px-4 text-sm outline-none focus:border-emerald"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink/75">State *</label>
                <input
                  type="text"
                  placeholder="West Bengal"
                  value={form.state}
                  onChange={set("state")}
                  className="h-11 w-full rounded-xl border border-ink/15 bg-white px-3 text-sm outline-none focus:border-emerald"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink/75">Pincode</label>
                <input
                  type="text"
                  placeholder="700001"
                  value={form.pincode}
                  onChange={set("pincode")}
                  className="h-11 w-full rounded-xl border border-ink/15 bg-white px-3 text-sm outline-none focus:border-emerald"
                />
              </div>
            </div>
          </div>

          {form.lat !== null && form.lon !== null && (
            <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-sage px-3 py-1 text-xs font-semibold text-emerald">
              <MapPin className="size-3.5" aria-hidden="true" />
              GPS Coordinates pinned ({Number(form.lat).toFixed(4)}, {Number(form.lon).toFixed(4)}) — Buyers near you will see this listing first!
            </p>
          )}
        </section>

        {error && (
          <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </p>
        )}

        {success && (
          <p role="status" className="flex items-center gap-2 rounded-2xl border border-emerald/25 bg-sage px-4 py-3 text-sm font-semibold text-emerald">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            Your fish listing is now live on the KBTech Farmer Community!
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-ink px-8 text-sm font-bold text-cream shadow-lg transition-colors hover:bg-emerald disabled:opacity-60 sm:w-auto"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Publishing listing...
            </>
          ) : (
            <>
              <Store className="size-4 text-mint" aria-hidden="true" />
              Publish Fish Listing
            </>
          )}
        </button>
      </form>

      {/* Sticky Live Buyer Preview */}
      <aside className="min-w-0 lg:col-span-4">
        <div className="lg:sticky lg:top-24 space-y-3">
          <p className="text-xs font-bold tracking-wider text-emerald uppercase">
            Live Buyer Preview
          </p>
          <FishCard listing={previewListing} preview highlight />
          <div className="rounded-2xl border border-ink/10 bg-sage/60 p-4 text-xs leading-relaxed text-ink/70">
            <p className="font-bold text-ink">How KBTech ranks your listing</p>
            <p className="mt-1">
              When a nearby buyer searches for <strong>{form.fish_name || "your fish"}</strong>, our
              smart matcher prioritizes farms closest to them first, then orders prices from{" "}
              <strong>low to high</strong>. Pinning your GPS and offering fair farm-gate rates puts
              you at the very top.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
