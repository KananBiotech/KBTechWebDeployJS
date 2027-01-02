import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Globe,
  Heart,
  Image as ImageIcon,
  Loader2,
  LocateFixed,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useLanguage } from "../../context/LanguageContext.jsx";
import { compressImageFile } from "../../services/community.js";
import {
  fetchUserProfile,
  reverseGeocode,
  updateUserProfile,
} from "../../services/dashboard.js";

const ACCOUNT_TYPES = [
  "Farmer",
  "Buyer",
  "Fish Doctor",
  "Hatchery",
  "Feed & Medicine Dealer",
  "Other",
];

const GENDER_OPTIONS = ["Male", "Female", "Other", "Prefer not to say"];

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
];

const SECTION_TABS = [
  { id: "personal", label: "Personal", icon: User },
  { id: "address", label: "Address", icon: MapPin },
  { id: "farm", label: "Farm & Bio", icon: Sparkles },
  { id: "settings", label: "Settings", icon: Settings },
];

function splitName(fullName = "") {
  const clean = String(fullName || "").trim();
  if (!clean) return { first: "", last: "" };
  const idx = clean.indexOf(" ");
  if (idx === -1) return { first: clean, last: "" };
  return { first: clean.slice(0, idx), last: clean.slice(idx + 1).trim() };
}

function buildFormFromUser(user) {
  const parts = splitName(user?.name || "");
  const addr = user?.address || {};
  const loc = user?.location || {};
  return {
    first_name: user?.first_name || parts.first,
    last_name: user?.last_name || parts.last,
    phone: user?.phone || "",
    alt_phone: user?.alt_phone || "",
    gender: user?.gender || "",
    dob: user?.dob || "",
    farm_type: user?.farm_type || "Farmer",
    farm_name: user?.farm_name || "",
    bio: user?.bio || "",
    avatar: user?.avatar || "",
    address: {
      street: addr.street || "",
      landmark: addr.landmark || "",
      area: addr.area || loc.area || "",
      city: addr.city || loc.city || "",
      district: addr.district || loc.district || "",
      state: addr.state || loc.state || "",
      pincode: addr.pincode || loc.pincode || "",
      country: addr.country || loc.country || "India",
    },
  };
}

export default function MyAccountPage({
  user,
  onUpdateUser,
  onUpdateBuyerLoc,
  wishlistCount = 0,
  onOpenOrders,
  onOpenWishlist,
  onSignOut,
  onRedirectSignIn,
  onBack,
  onNotify,
  returnPath = "/app",
  notificationPermission,
  notificationsEnabled,
  backgroundPushActive,
  toggleAppNotifications,
  sendTestNotification,
  updateAvailable,
  applyAppUpdate,
  checkForAppUpdate,
}) {
  const { language, setLanguage, languages } = useLanguage();
  const [activeTab, setActiveTab] = useState("personal");
  const [form, setForm] = useState(() => buildFormFromUser(user));
  const [saving, setSaving] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [photoSheetOpen, setPhotoSheetOpen] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ type: "", text: "" });
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  useEffect(() => {
    setForm(buildFormFromUser(user));
  }, [user]);

  // Fetch latest account profile from backend when signed in
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    setLoadingProfile(true);
    fetchUserProfile()
      .then((res) => {
        if (cancelled) return;
        const fresh = res?.user;
        if (fresh && fresh.id) {
          onUpdateUser?.(fresh);
          setForm(buildFormFromUser(fresh));
        }
      })
      .catch(() => {
        // Ignore offline errors; cached user stays usable
      })
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });
    return () => {
      cancelled = true;
    };
    // Only fetch fresh profile when active user ID changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const completionPct = useMemo(() => {
    const checks = [
      Boolean(form.first_name.trim()),
      Boolean(form.avatar),
      Boolean(form.phone.trim()),
      Boolean(form.address.street.trim() || form.address.area.trim()),
      Boolean(form.address.city.trim() || form.address.district.trim()),
      Boolean(form.address.state.trim()),
      Boolean(form.address.pincode.trim()),
      Boolean(form.farm_type.trim()),
      Boolean(form.farm_name.trim()),
      Boolean(form.bio.trim()),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [form]);

  const displayName =
    `${form.first_name} ${form.last_name}`.trim() || user?.name || "KBTech User";
  const initials = (displayName || user?.email || "U").slice(0, 1).toUpperCase();

  const handlePhotoFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoBusy(true);
    setStatusMsg({ type: "", text: "" });
    try {
      const dataUrl = await compressImageFile(file, { maxDim: 400, quality: 0.82 });
      setForm((prev) => ({ ...prev, avatar: dataUrl }));
      setPhotoSheetOpen(false);
      onNotify?.("Photo selected — tap Save Changes to update your profile.", {
        title: "Profile Photo Ready",
        type: "info",
      });
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err?.message || "Could not process selected image.",
      });
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = () => {
    setForm((prev) => ({ ...prev, avatar: "" }));
    setPhotoSheetOpen(false);
    onNotify?.("Photo removed — tap Save Changes to confirm.", {
      title: "Profile Photo",
      type: "info",
    });
  };

  const handleUseGpsForAddress = () => {
    if (!navigator.geolocation) {
      onNotify?.("GPS is not supported on this device.", { title: "Location", type: "info" });
      return;
    }
    setGpsLoading(true);
    setStatusMsg({ type: "", text: "" });
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const data = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
          const loc = data?.location || data;
          setForm((prev) => ({
            ...prev,
            address: {
              ...prev.address,
              area: loc?.area || prev.address.area,
              city: loc?.city || prev.address.city,
              district: loc?.district || prev.address.district,
              state: loc?.state || prev.address.state,
              pincode: loc?.pincode || prev.address.pincode,
              country: loc?.country || "India",
            },
          }));
          onNotify?.("Address fields filled from GPS. Review and tap Save Changes.", {
            title: "GPS Location Detected",
          });
        } catch (err) {
          setStatusMsg({
            type: "error",
            text: err?.message || "Could not detect address from GPS.",
          });
        } finally {
          setGpsLoading(false);
        }
      },
      () => {
        setGpsLoading(false);
        setStatusMsg({
          type: "error",
          text: "Location permission denied. Please enter your address manually.",
        });
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleSave = async (e) => {
    e?.preventDefault?.();
    if (!form.first_name.trim()) {
      setActiveTab("personal");
      setStatusMsg({ type: "error", text: "First name is required." });
      return;
    }
    const phoneDigits = form.phone.replace(/\D/g, "");
    if (form.phone.trim() && (phoneDigits.length < 7 || phoneDigits.length > 15)) {
      setActiveTab("personal");
      setStatusMsg({ type: "error", text: "Please enter a valid mobile number." });
      return;
    }
    const altDigits = form.alt_phone.replace(/\D/g, "");
    if (form.alt_phone.trim() && (altDigits.length < 7 || altDigits.length > 15)) {
      setActiveTab("personal");
      setStatusMsg({
        type: "error",
        text: "Please enter a valid WhatsApp / alternate number.",
      });
      return;
    }

    setSaving(true);
    setStatusMsg({ type: "", text: "" });

    const payload = {
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      phone: form.phone.trim(),
      alt_phone: form.alt_phone.trim(),
      gender: form.gender,
      dob: form.dob,
      farm_type: form.farm_type,
      farm_name: form.farm_name.trim(),
      bio: form.bio.trim(),
      avatar: form.avatar,
      language,
      address: {
        street: form.address.street.trim(),
        landmark: form.address.landmark.trim(),
        area: form.address.area.trim(),
        city: form.address.city.trim(),
        district: form.address.district.trim(),
        state: form.address.state.trim(),
        pincode: form.address.pincode.trim(),
        country: form.address.country.trim() || "India",
      },
    };

    try {
      const res = await updateUserProfile(payload);
      const updatedUser = res?.user;
      if (updatedUser) {
        onUpdateUser?.(updatedUser);
        if (updatedUser.location) {
          onUpdateBuyerLoc?.({
            lat: updatedUser.location.lat ?? null,
            lon: updatedUser.location.lon ?? null,
            area: updatedUser.location.area || "",
            city: updatedUser.location.city || "",
            district: updatedUser.location.district || "",
            state: updatedUser.location.state || "",
            label:
              updatedUser.location.display_name ||
              [
                updatedUser.location.area || updatedUser.location.city,
                updatedUser.location.district,
                updatedUser.location.state,
              ]
                .filter(Boolean)
                .join(", ") ||
              "Saved location",
          });
        }
      }
      setStatusMsg({ type: "success", text: "Account details saved successfully." });
      onNotify?.("Your profile photo & account information have been saved.", {
        title: "Account Updated",
      });
    } catch (err) {
      // Save locally so edits aren't lost on transient network errors
      const localFallback = {
        ...user,
        ...payload,
        name: `${payload.first_name} ${payload.last_name}`.trim(),
      };
      onUpdateUser?.(localFallback);
      const msg = err?.message || "Could not sync to server right now.";
      setStatusMsg({ type: "error", text: `${msg} (Saved locally on this device.)` });
      onNotify?.("Saved on this device; will sync when server is available.", {
        title: "Saved Locally",
        type: "info",
      });
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <section className="mx-auto max-w-lg space-y-4">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/12 bg-paper px-3 text-xs font-bold text-ink/75 hover:border-emerald hover:text-emerald"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Back
            </button>
          )}
          <h1 className="text-2xl font-bold tracking-tight text-ink">My Account</h1>
        </div>
        <div className="rounded-[26px] border border-ink/10 bg-paper p-6 text-center shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)]">
          <img
            src="/kbtech-icon-192.png"
            alt="KBTech"
            className="mx-auto size-16 rounded-2xl border border-ink/10 bg-white object-cover"
          />
          <h2 className="mt-4 text-xl font-bold text-ink">Welcome to KBTech</h2>
          <p className="mt-1 text-xs text-ink/60">
            Sign in or create an account to set your profile photo, delivery address, orders, and
            saved farm settings.
          </p>
          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              onClick={onRedirectSignIn}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
            >
              <LogIn className="size-4" />
              Sign In
            </button>
            <Link
              to="/register"
              state={{ from: returnPath }}
              className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-ink/15 bg-cream text-xs font-bold text-ink hover:border-emerald hover:text-emerald"
            >
              Create New Account
            </Link>
            <button
              type="button"
              onClick={toggleAppNotifications}
              className="inline-flex h-10 w-full items-center justify-between rounded-xl border border-ink/12 bg-cream/60 px-3.5 text-xs font-semibold text-ink hover:border-emerald"
            >
              <span className="inline-flex items-center gap-2">
                {notificationsEnabled ? (
                  <Bell className="size-3.5 text-emerald" />
                ) : (
                  <BellOff className="size-3.5 text-ink/45" />
                )}
                App Notifications
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  notificationsEnabled
                    ? "bg-emerald/15 text-emerald"
                    : notificationPermission === "denied"
                      ? "bg-red-50 text-red-600"
                      : "bg-ink/10 text-ink/60"
                }`}
              >
                {notificationsEnabled
                  ? "ON"
                  : notificationPermission === "denied"
                    ? "Blocked"
                    : notificationPermission === "unsupported"
                      ? "N/A"
                      : "Turn On"}
              </span>
            </button>
            <button
              type="button"
              onClick={updateAvailable ? applyAppUpdate : checkForAppUpdate}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-emerald/25 bg-sage/50 text-xs font-semibold text-emerald hover:bg-sage"
            >
              <RefreshCw className="size-3.5" />
              {updateAvailable ? "Update Available — Update Now" : "Check for App Updates"}
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-2xl space-y-4">
      {/* Top heading row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/12 bg-paper px-3 text-xs font-bold text-ink/75 hover:border-emerald hover:text-emerald"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Back
            </button>
          )}
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
              My Account
            </h1>
            <p className="text-[11px] text-ink/55">
              Profile photo, address &amp; account settings
            </p>
          </div>
        </div>
        {loadingProfile && (
          <Loader2 className="size-4 animate-spin text-emerald" aria-label="Refreshing profile" />
        )}
      </div>

      {/* Mobile-first Profile Hero Card */}
      <div className="rounded-[26px] border border-ink/10 bg-paper p-5 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)] sm:p-6">
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          {/* Avatar + Camera Trigger */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setPhotoSheetOpen(true)}
              aria-label="Change profile photo"
              className="group relative grid size-24 place-items-center overflow-hidden rounded-full border-[3.5px] border-emerald/80 bg-ink text-3xl font-extrabold text-mint shadow-md transition-transform active:scale-95"
            >
              {form.avatar ? (
                <img
                  src={form.avatar}
                  alt={displayName}
                  className="size-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
              <span className="absolute inset-0 grid place-items-center bg-black/0 transition-colors group-hover:bg-black/25">
                {photoBusy && <Loader2 className="size-6 animate-spin text-white" />}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPhotoSheetOpen(true)}
              aria-label="Upload or take profile photo"
              className="absolute right-0 bottom-0 grid size-8 place-items-center rounded-full border-2 border-paper bg-emerald text-white shadow-sm transition-transform hover:scale-105 active:scale-95"
            >
              <Camera className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h2 className="truncate text-lg font-extrabold text-ink">{displayName}</h2>
              {form.farm_type && (
                <span className="rounded-full bg-sage px-2.5 py-0.5 text-[10px] font-bold text-emerald">
                  {form.farm_type}
                </span>
              )}
            </div>
            <p className="flex items-center justify-center gap-1.5 truncate text-xs text-ink/60 sm:justify-start">
              <Mail className="size-3.5 shrink-0 text-emerald" aria-hidden="true" />
              <span className="truncate">{user.email}</span>
            </p>
            {(form.phone || form.address.city || form.address.district) && (
              <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-ink/55 sm:justify-start">
                {form.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="size-3 text-emerald" aria-hidden="true" />
                    {form.phone}
                  </span>
                )}
                {(form.address.city || form.address.district || form.address.state) && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3 text-emerald" aria-hidden="true" />
                    {[form.address.city || form.address.district, form.address.state]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                )}
              </p>
            )}

            {/* Profile Completion Meter */}
            <div className="pt-1">
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-ink/55">
                <span>Profile completeness</span>
                <span className="text-emerald">{completionPct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/8">
                <div
                  className="h-full rounded-full bg-emerald transition-all duration-300"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Hidden file inputs for Camera & Gallery (Android / iOS native picker support) */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="user"
          onChange={handlePhotoFile}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          onChange={handlePhotoFile}
          className="hidden"
        />
      </div>

      {/* Android / iOS friendly Segmented Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {SECTION_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-bold transition-colors ${
                active
                  ? "bg-ink text-mint shadow-xs"
                  : "border border-ink/12 bg-paper text-ink/75 hover:border-emerald hover:text-emerald"
              }`}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {statusMsg.text && (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            statusMsg.type === "success"
              ? "border-emerald/25 bg-sage/70 text-emerald"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {statusMsg.type === "success" ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          ) : (
            <X className="mt-0.5 size-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Editable Form Sections */}
      {activeTab !== "settings" ? (
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)] sm:p-6"
        >
          {activeTab === "personal" && (
            <div className="space-y-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-ink">Personal Information</h3>
                <p className="text-[11px] text-ink/55">
                  Update your name, contact numbers, and personal details.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">First Name *</span>
                  <input
                    required
                    type="text"
                    placeholder="First name"
                    value={form.first_name}
                    onChange={(e) => setForm((p) => ({ ...p, first_name: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3.5 text-sm outline-none focus:border-emerald focus:bg-white"
                  />
                </label>
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">Last Name</span>
                  <input
                    type="text"
                    placeholder="Last name"
                    value={form.last_name}
                    onChange={(e) => setForm((p) => ({ ...p, last_name: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3.5 text-sm outline-none focus:border-emerald focus:bg-white"
                  />
                </label>
              </div>

              <label className="block text-xs">
                <span className="mb-1 flex items-center justify-between font-semibold text-ink/70">
                  <span>Email Address</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald">
                    <ShieldCheck className="size-3" /> Verified
                  </span>
                </span>
                <input
                  type="email"
                  disabled
                  value={user.email || ""}
                  className="h-11 w-full cursor-not-allowed rounded-xl border border-ink/10 bg-ink/5 px-3.5 text-sm text-ink/60 outline-none"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">Mobile Number</span>
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="+91 98765 43210"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3.5 text-sm outline-none focus:border-emerald focus:bg-white"
                  />
                </label>
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">
                    WhatsApp / Alt Number
                  </span>
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="Optional WhatsApp number"
                    value={form.alt_phone}
                    onChange={(e) => setForm((p) => ({ ...p, alt_phone: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3.5 text-sm outline-none focus:border-emerald focus:bg-white"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">Gender</span>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3 text-sm outline-none focus:border-emerald focus:bg-white"
                  >
                    <option value="">Select gender</option>
                    {GENDER_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">Date of Birth</span>
                  <input
                    type="date"
                    value={form.dob}
                    onChange={(e) => setForm((p) => ({ ...p, dob: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3 text-sm outline-none focus:border-emerald focus:bg-white"
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === "address" && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-ink">Delivery &amp; Farm Address</h3>
                  <p className="text-[11px] text-ink/55">
                    Used for nearby farms, delivery, and order coordination.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleUseGpsForAddress}
                  disabled={gpsLoading}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald/30 bg-sage px-3 text-[11px] font-bold text-emerald hover:bg-emerald hover:text-white disabled:opacity-60"
                >
                  {gpsLoading ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <LocateFixed className="size-3.5" />
                  )}
                  Use GPS
                </button>
              </div>

              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-ink/70">
                  House / Flat / Street Address
                </span>
                <input
                  type="text"
                  placeholder="House no., road, para or farm gate"
                  value={form.address.street}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      address: { ...p.address, street: e.target.value },
                    }))
                  }
                  className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3.5 text-sm outline-none focus:border-emerald focus:bg-white"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">Landmark</span>
                  <input
                    type="text"
                    placeholder="Near school, temple, bazar..."
                    value={form.address.landmark}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        address: { ...p.address, landmark: e.target.value },
                      }))
                    }
                    className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3.5 text-sm outline-none focus:border-emerald focus:bg-white"
                  />
                </label>
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">Area / Village</span>
                  <input
                    type="text"
                    placeholder="Village or locality"
                    value={form.address.area}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        address: { ...p.address, area: e.target.value },
                      }))
                    }
                    className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3.5 text-sm outline-none focus:border-emerald focus:bg-white"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">City / Town</span>
                  <input
                    type="text"
                    placeholder="City or town"
                    value={form.address.city}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        address: { ...p.address, city: e.target.value },
                      }))
                    }
                    className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3.5 text-sm outline-none focus:border-emerald focus:bg-white"
                  />
                </label>
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-ink/70">District</span>
                  <input
                    type="text"
                    placeholder="District"
                    value={form.address.district}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        address: { ...p.address, district: e.target.value },
                      }))
                    }
                    className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3.5 text-sm outline-none focus:border-emerald focus:bg-white"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block text-xs sm:col-span-1">
                  <span className="mb-1 block font-semibold text-ink/70">Pincode</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="e.g. 721126"
                    value={form.address.pincode}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        address: {
                          ...p.address,
                          pincode: e.target.value.replace(/\D/g, "").slice(0, 6),
                        },
                      }))
                    }
                    className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3.5 text-sm outline-none focus:border-emerald focus:bg-white"
                  />
                </label>
                <label className="block text-xs sm:col-span-1">
                  <span className="mb-1 block font-semibold text-ink/70">State</span>
                  <select
                    value={form.address.state}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        address: { ...p.address, state: e.target.value },
                      }))
                    }
                    className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3 text-sm outline-none focus:border-emerald focus:bg-white"
                  >
                    <option value="">Select state</option>
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs sm:col-span-1">
                  <span className="mb-1 block font-semibold text-ink/70">Country</span>
                  <input
                    type="text"
                    value={form.address.country}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        address: { ...p.address, country: e.target.value },
                      }))
                    }
                    className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3.5 text-sm outline-none focus:border-emerald focus:bg-white"
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === "farm" && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-extrabold text-ink">Farm / Account Type &amp; Bio</h3>
                <p className="text-[11px] text-ink/55">
                  Tell KBTech whether you are a farmer, buyer, fish doctor, or dealer.
                </p>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-ink/70">Account Type</span>
                <div className="flex flex-wrap gap-2">
                  {ACCOUNT_TYPES.map((type) => {
                    const active = form.farm_type === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, farm_type: type }))}
                        className={`inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-bold transition-colors ${
                          active
                            ? "bg-ink text-mint shadow-xs"
                            : "border border-ink/12 bg-cream text-ink/75 hover:border-emerald"
                        }`}
                      >
                        {active && <Check className="size-3" />}
                        {type}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-ink/70">Farm / Business Name</span>
                <input
                  type="text"
                  placeholder="e.g. Green Pond Aqua Farm"
                  value={form.farm_name}
                  onChange={(e) => setForm((p) => ({ ...p, farm_name: e.target.value }))}
                  className="h-11 w-full rounded-xl border border-ink/15 bg-cream/45 px-3.5 text-sm outline-none focus:border-emerald focus:bg-white"
                />
              </label>

              <label className="block text-xs">
                <span className="mb-1 flex items-center justify-between font-semibold text-ink/70">
                  <span>About / Bio</span>
                  <span className="text-[10px] text-ink/45">{form.bio.length}/500</span>
                </span>
                <textarea
                  rows={3}
                  maxLength={500}
                  placeholder="Fish species you farm, pond count, experience, or buying preferences..."
                  value={form.bio}
                  onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
                  className="w-full rounded-xl border border-ink/15 bg-cream/45 px-3.5 py-2.5 text-sm outline-none focus:border-emerald focus:bg-white"
                />
              </label>

              <div className="space-y-1.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-ink/70">
                  <Globe className="size-3.5 text-emerald" />
                  Preferred Language
                </span>
                <div className="flex flex-wrap gap-2">
                  {(languages || [
                    { code: "en", label: "English" },
                    { code: "bn", label: "বাংলা" },
                    { code: "hi", label: "हिन्दी" },
                  ]).map((lang) => {
                    const active = language === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => setLanguage?.(lang.code)}
                        className={`h-9 rounded-full px-4 text-xs font-bold transition-colors ${
                          active
                            ? "border border-emerald bg-emerald text-white"
                            : "border border-ink/12 bg-cream text-ink/75 hover:border-emerald"
                        }`}
                      >
                        {lang.native || lang.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ink text-sm font-bold text-mint shadow-sm transition-colors hover:bg-emerald hover:text-cream disabled:opacity-60"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            {saving ? "Saving Changes..." : "Save Changes"}
          </button>
        </form>
      ) : (
        <div className="space-y-2.5 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)] text-xs sm:p-6">
          <h3 className="mb-1 text-sm font-extrabold text-ink">App &amp; Account Settings</h3>

          <button
            type="button"
            onClick={onOpenOrders}
            className="flex w-full items-center justify-between rounded-2xl border border-ink/10 bg-cream/55 px-4 py-3.5 font-semibold text-ink hover:border-emerald"
          >
            <span className="inline-flex items-center gap-2.5">
              <Package className="size-4 text-emerald" />
              My Orders
            </span>
            <ChevronRight className="size-4 text-ink/35" />
          </button>

          <button
            type="button"
            onClick={onOpenWishlist}
            className="flex w-full items-center justify-between rounded-2xl border border-ink/10 bg-cream/55 px-4 py-3.5 font-semibold text-ink hover:border-emerald"
          >
            <span className="inline-flex items-center gap-2.5">
              <Heart className="size-4 text-emerald" />
              Saved Items ({wishlistCount})
            </span>
            <ChevronRight className="size-4 text-ink/35" />
          </button>

          <Link
            to="/setup-location"
            className="flex w-full items-center justify-between rounded-2xl border border-ink/10 bg-cream/55 px-4 py-3.5 font-semibold text-ink hover:border-emerald"
          >
            <span className="inline-flex items-center gap-2.5">
              <MapPin className="size-4 text-emerald" />
              Quick Delivery Location Setup
            </span>
            <ChevronRight className="size-4 text-ink/35" />
          </Link>

          <div className="flex items-center justify-between gap-2 rounded-2xl border border-ink/10 bg-cream/55 px-4 py-3.5">
            <button
              type="button"
              onClick={toggleAppNotifications}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left font-semibold text-ink hover:text-emerald"
            >
              {notificationsEnabled ? (
                <Bell className="size-4 shrink-0 text-emerald" />
              ) : (
                <BellOff className="size-4 shrink-0 text-ink/45" />
              )}
              <span className="truncate">
                App Notifications{" "}
                <span
                  className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    notificationsEnabled
                      ? backgroundPushActive
                        ? "bg-emerald/15 text-emerald"
                        : "bg-amber/20 text-amber-900"
                      : notificationPermission === "denied"
                        ? "bg-red-50 text-red-600"
                        : "bg-ink/10 text-ink/60"
                  }`}
                >
                  {notificationsEnabled
                    ? backgroundPushActive
                      ? "ON · Background"
                      : "ON · App Open"
                    : notificationPermission === "denied"
                      ? "Blocked"
                      : notificationPermission === "unsupported"
                        ? "N/A"
                        : "OFF"}
                </span>
              </span>
            </button>
            {notificationPermission !== "unsupported" && (
              <button
                type="button"
                onClick={sendTestNotification}
                className="shrink-0 rounded-full border border-emerald/30 bg-white px-2.5 py-1 text-[10px] font-bold text-emerald hover:bg-emerald hover:text-cream"
              >
                Test
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={updateAvailable ? applyAppUpdate : checkForAppUpdate}
            className="flex w-full items-center justify-between rounded-2xl border border-ink/10 bg-cream/55 px-4 py-3.5 font-semibold text-ink hover:border-emerald"
          >
            <span className="inline-flex items-center gap-2.5">
              <RefreshCw className="size-4 text-emerald" />
              {updateAvailable ? "Update Available — Tap to Update" : "Check for App Updates"}
            </span>
            <ChevronRight className="size-4 text-ink/35" />
          </button>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                onSignOut?.();
                onNotify?.("Signed out successfully.", { title: "Account", type: "info" });
              }}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 text-xs font-bold text-red-600 hover:bg-red-600 hover:text-white"
            >
              <LogOut className="size-4" />
              Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Android / iOS Native-style Profile Photo Action Sheet */}
      {photoSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-3 backdrop-blur-xs sm:items-center"
          onClick={() => setPhotoSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Profile Photo Options"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-2 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-ink">Update Profile Photo</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setPhotoSheetOpen(false)}
                className="grid size-8 place-items-center rounded-full bg-ink/6 text-ink/70 hover:bg-ink/12"
              >
                <X className="size-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex h-12 w-full items-center gap-3 rounded-2xl border border-emerald/25 bg-sage/60 px-4 text-xs font-bold text-emerald hover:bg-emerald hover:text-white"
            >
              <Camera className="size-4" />
              Take Photo (Camera)
            </button>

            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="flex h-12 w-full items-center gap-3 rounded-2xl border border-ink/12 bg-cream/60 px-4 text-xs font-bold text-ink hover:border-emerald"
            >
              <ImageIcon className="size-4 text-emerald" />
              Choose from Gallery
            </button>

            {form.avatar && (
              <button
                type="button"
                onClick={handleRemovePhoto}
                className="flex h-12 w-full items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 text-xs font-bold text-red-600 hover:bg-red-600 hover:text-white"
              >
                <Trash2 className="size-4" />
                Remove Current Photo
              </button>
            )}

            <button
              type="button"
              onClick={() => setPhotoSheetOpen(false)}
              className="mt-1 flex h-11 w-full items-center justify-center rounded-2xl border border-ink/12 text-xs font-bold text-ink/65 hover:bg-cream"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
