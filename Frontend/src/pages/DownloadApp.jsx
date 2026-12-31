import { useRef } from "react";
import {
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Download,
  Laptop,
  MessageCircle,
  Share,
  ShoppingBag,
  Smartphone,
  Sprout,
  Store,
  Truck,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useUI } from "../context/UIContext.jsx";

const FEATURES = [
  {
    icon: ShoppingBag,
    title: "E-Commerce Fish Marketplace",
    body: "Browse nearby fresh fish, fingerlings, feed, and aquaculture supplies with smart location-based pricing.",
  },
  {
    icon: Store,
    title: "Sell Your Harvest",
    body: "Upload photos, set farm-gate prices, and manage stock directly from your phone or laptop.",
  },
  {
    icon: MessageCircle,
    title: "WhatsApp, SMS & Call",
    body: "Every order generates an instant first WhatsApp message with order details and company name.",
  },
  {
    icon: Truck,
    title: "Live Order Tracking",
    body: "Follow every stage from Order Placed and Packed to Ready for Pickup or Out for Delivery.",
  },
  {
    icon: Bell,
    title: "Instant App Notifications",
    body: "Get Android alerts when someone buys, when order status changes, and whenever an app update is ready.",
  },
  {
    icon: Sprout,
    title: "Farm Management Hub",
    body: "Weather & tasks, feed calculation, fish stock, pond health, fish health, and AI Fish Doctor in one app.",
  },
];

export default function DownloadApp() {
  const {
    canInstallApp,
    isAppInstalled,
    isIos,
    promptInstallApp,
    showToast,
    notificationsEnabled,
    notificationPermission,
    enableAppNotifications,
    sendTestNotification,
  } = useUI();
  const guideRef = useRef(null);
  const isInsecureLan =
    typeof window !== "undefined" &&
    window.location.protocol === "http:" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1";

  const handleInstallClick = async () => {
    if (isAppInstalled) {
      showToast("KBTech is already installed on this device.", { title: "App Installed" });
      return;
    }
    if (canInstallApp) {
      const result = await promptInstallApp();
      if (result?.outcome === "accepted") {
        showToast("KBTech App has been added to your device!", {
          title: "Installation complete",
        });
      }
      return;
    }
    guideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    showToast(
      isIos
        ? "On iPhone/iPad, tap Share in Safari and select 'Add to Home Screen'."
        : "Use your browser's Install App menu icon (address bar) or download KBTech.exe below.",
      { title: "How to install KBTech", type: "info" },
    );
  };

  return (
    <div className="min-w-0 overflow-x-clip">
      {/* ── Hero ──────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-ink pt-28 pb-16 text-cream md:pt-36 md:pb-24">
        <div className="grid-lines absolute inset-0 opacity-45" aria-hidden="true" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[-140px] left-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full bg-mint/14 blur-[120px]"
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 md:px-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="flex items-center gap-3.5">
              <img
                src="/kbtech-icon-192.png"
                alt="KBTech App icon"
                className="size-14 rounded-2xl border border-cream/20 bg-white object-cover shadow-lg sm:size-16"
              />
              <div>
                <p className="font-mono text-[11px] font-bold tracking-[0.2em] text-mint uppercase">
                  Official App
                </p>
                <p className="text-xl font-bold tracking-tight text-cream sm:text-2xl">
                  KBTech
                </p>
              </div>
            </div>

            <h1 className="mt-6 text-[clamp(2.35rem,5.5vw,4.35rem)] leading-[0.96] font-bold tracking-[-0.04em] text-balance">
              Buy &amp; sell fresh fish{" "}
              <span className="text-mint">right from the app.</span>
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-cream/65 sm:text-lg">
              Install <strong className="text-cream">KBTech</strong> on your phone or laptop.
              Once installed, it opens like a real standalone app straight into the{" "}
              <strong className="text-cream">Buy &amp; Sell Fish E-Commerce Marketplace</strong> —
              complete with WhatsApp, SMS &amp; Call seller connect, order tracking, and farm tools.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              {isAppInstalled ? (
                <Link
                  to="/community"
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-mint px-6 text-sm font-bold text-ink transition-colors hover:bg-cream"
                >
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                  Open Installed App
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-mint px-6 text-sm font-bold text-ink shadow-[0_18px_45px_-16px_rgba(95,242,176,0.55)] transition-colors hover:bg-cream"
                >
                  <Download className="size-4" aria-hidden="true" />
                  {canInstallApp ? "Install KBTech App" : "Install on Phone / Laptop"}
                </button>
              )}

              <a
                href="/downloads/KBTech.exe"
                download="KBTech.exe"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-cream/20 bg-cream/5 px-6 text-sm font-semibold text-cream backdrop-blur-md transition-colors hover:border-mint hover:text-mint"
              >
                <Laptop className="size-4 text-mint" aria-hidden="true" />
                Download Windows (.exe)
              </a>

              <Link
                to="/community"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-cream/15 px-5 text-sm font-semibold text-cream/80 transition-colors hover:border-mint hover:text-mint"
              >
                Open Marketplace
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* App Window Preview Card */}
          <div className="lg:col-span-5">
            <div className="mx-auto max-w-sm rounded-[32px] border border-cream/15 bg-ink-2/90 p-5 shadow-[0_32px_90px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl">
              <div className="flex items-center gap-3 border-b border-cream/10 pb-4">
                <img
                  src="/kbtech-icon-192.png"
                  alt="KBTech"
                  className="size-12 rounded-2xl bg-white object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-cream">KBTech App</p>
                  <p className="truncate text-[11px] text-mint">
                    Standalone · Android · iOS · Windows
                  </p>
                </div>
                <span className="rounded-full bg-mint/15 px-2.5 py-1 text-[10px] font-bold text-mint">
                  Free
                </span>
              </div>

              <div className="mt-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between rounded-2xl bg-ink px-4 py-3">
                  <span className="text-cream/65">App Launch Page</span>
                  <span className="font-bold text-mint">Buy-Only Store</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl bg-ink px-4 py-3">
                  <span className="text-cream/65">Display Mode</span>
                  <span className="font-bold text-cream">Full-Screen App</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl bg-ink px-4 py-3">
                  <span className="text-cream/65">Windows Launcher</span>
                  <span className="font-mono font-bold text-mint">KBTech.exe</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl bg-ink px-4 py-3">
                  <span className="text-cream/65">Includes</span>
                  <span className="font-bold text-cream">Shop · Orders · Chat AI</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Platform Install Options ──────────────────────────── */}
      <section ref={guideRef} className="bg-cream py-14 text-ink md:py-20">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-wider text-emerald uppercase">
              Install on Any Device
            </p>
            <h2 className="mt-1 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              Phone &amp; Laptop Downloads
            </h2>
            <p className="mt-2 text-sm text-ink/60">
              Choose your device below to install KBTech and open the Buy &amp; Sell Fish marketplace directly as an app.
            </p>
          </div>

          {isInsecureLan && (
            <div className="mt-6 rounded-2xl border border-amber/45 bg-amber/15 p-4 text-xs leading-relaxed text-amber-950">
              <p className="font-bold">HTTPS required for one-click phone app install</p>
              <p className="mt-1">
                You are currently opening this page over plain HTTP (
                <code className="rounded bg-white/70 px-1">{window.location.origin}</code>). The web
                marketplace works now, but Android Chrome &amp; iPhone Safari require{" "}
                <strong>HTTPS</strong> (e.g. your deployed Vercel URL or an HTTPS tunnel) to
                install KBTech as a standalone app icon. Note: <strong>KBTech.exe</strong> is for
                Windows laptops only—phones cannot run <code>.exe</code> files.
              </p>
            </div>
          )}

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {/* Android */}
            <div className="flex flex-col justify-between rounded-[26px] border border-ink/10 bg-paper p-6 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)]">
              <div>
                <span className="grid size-12 place-items-center rounded-2xl bg-sage text-emerald">
                  <Smartphone className="size-6" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-xl font-bold text-ink">Android Phone</h3>
                <p className="mt-1 text-xs text-ink/60">
                  Real home-screen app icon powered by Chrome Web App install.
                </p>
                <ol className="mt-4 space-y-2 text-xs leading-relaxed text-ink/75">
                  <li>
                    <strong>1.</strong> Open this page in <strong>Google Chrome</strong> on your phone.
                  </li>
                  <li>
                    <strong>2.</strong> Tap <strong>Install KBTech App</strong> above (or Chrome menu <strong>⋮ → Install app</strong>).
                  </li>
                  <li>
                    <strong>3.</strong> Open the <strong>KBTech</strong> icon on your home screen to buy &amp; sell fish like a native app.
                  </li>
                </ol>
              </div>
              <div className="mt-6 space-y-2">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 text-xs font-bold text-mint transition-colors hover:bg-emerald hover:text-cream"
                >
                  <Download className="size-4" aria-hidden="true" />
                  {canInstallApp ? "Install on Android" : "Install via Browser"}
                </button>
                <button
                  type="button"
                  onClick={notificationsEnabled ? sendTestNotification : enableAppNotifications}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald/30 bg-sage/60 px-4 text-[11px] font-bold text-emerald transition-colors hover:bg-emerald hover:text-cream"
                >
                  <Bell className="size-3.5" aria-hidden="true" />
                  {notificationsEnabled
                    ? "Notifications On · Send Test"
                    : notificationPermission === "denied"
                      ? "Notifications Blocked (Enable in Settings)"
                      : "Enable Order & Update Notifications"}
                </button>
              </div>
            </div>

            {/* Windows .exe */}
            <div className="flex flex-col justify-between rounded-[26px] border border-emerald/35 bg-paper p-6 shadow-[0_18px_48px_-28px_rgba(11,122,83,0.3)] ring-1 ring-emerald/10">
              <div>
                <span className="grid size-12 place-items-center rounded-2xl bg-ink text-mint">
                  <Laptop className="size-6" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-xl font-bold text-ink">Windows Laptop (.exe)</h3>
                <p className="mt-1 text-xs text-ink/60">
                  Native Windows desktop launcher opening KBTech in its own standalone app window.
                </p>
                <ol className="mt-4 space-y-2 text-xs leading-relaxed text-ink/75">
                  <li>
                    <strong>1.</strong> Download <strong>KBTech.exe</strong> using the button below.
                  </li>
                  <li>
                    <strong>2.</strong> Double-click <strong>KBTech.exe</strong> to open the marketplace in app mode (Edge/Chrome).
                  </li>
                  <li>
                    <strong>3.</strong> Using a live server URL? Put it inside a{" "}
                    <code className="rounded bg-cream px-1.5 py-0.5 text-[11px]">KBTech.url.txt</code>{" "}
                    file next to <code className="rounded bg-cream px-1.5 py-0.5 text-[11px]">KBTech.exe</code>.
                  </li>
                </ol>
              </div>
              <a
                href="/downloads/KBTech.exe"
                download="KBTech.exe"
                className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald px-4 text-xs font-bold text-cream transition-colors hover:bg-ink hover:text-mint"
              >
                <Download className="size-4" aria-hidden="true" />
                Download KBTech.exe
              </a>
            </div>

            {/* iOS */}
            <div className="flex flex-col justify-between rounded-[26px] border border-ink/10 bg-paper p-6 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)]">
              <div>
                <span className="grid size-12 place-items-center rounded-2xl bg-sage text-emerald">
                  <Share className="size-6" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-xl font-bold text-ink">iPhone &amp; iPad (iOS)</h3>
                <p className="mt-1 text-xs text-ink/60">
                  Add KBTech to your iPhone Home Screen in three quick taps.
                </p>
                <ol className="mt-4 space-y-2 text-xs leading-relaxed text-ink/75">
                  <li>
                    <strong>1.</strong> Open this website in <strong>Safari</strong> on iPhone or iPad.
                  </li>
                  <li>
                    <strong>2.</strong> Tap the <strong>Share</strong> button at the bottom of Safari.
                  </li>
                  <li>
                    <strong>3.</strong> Choose <strong>Add to Home Screen</strong> → tap <strong>Add</strong> to install <strong>KBTech</strong>.
                  </li>
                </ol>
              </div>
              <Link
                to="/community"
                className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-ink/15 bg-cream px-4 text-xs font-bold text-ink transition-colors hover:border-emerald hover:text-emerald"
              >
                Open Fish Marketplace
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Features Inside KBTech App */}
          <div className="mt-14">
            <h2 className="text-2xl font-bold tracking-tight text-ink">
              Inside the KBTech App
            </h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-[22px] border border-ink/10 bg-paper p-5"
                  >
                    <span className="grid size-10 place-items-center rounded-xl bg-sage text-emerald">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <h3 className="mt-3.5 text-sm font-bold text-ink">{item.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-ink/60">{item.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
