import { useRef, useState } from "react";
import { ArrowUpRight, Check, Maximize2, Pause, Play, Volume2, VolumeX } from "lucide-react";
import Marquee from "../Marquee.jsx";
import { useUI } from "../../context/UIContext.jsx";
import { useLanguage } from "../../context/LanguageContext.jsx";

const TICKER = ["Since 2021", "Fish health", "Aquafarm", "Research", "Medicine initiatives", "Aquascience"];

export default function Hero() {
  const { openWorkspace, openChat } = useUI();
  const { t, language } = useLanguage();
  const isIndic = language === "bn" || language === "hi";
  const frameRef = useRef(null);
  const videoRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video || videoError) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

  const toggleFullscreen = () => {
    const el = frameRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  return (
    <section className="grain hero-section relative flex min-h-dvh flex-col justify-between overflow-hidden bg-ink pt-18 text-cream sm:pt-20 md:pt-20">
      <div className="grid-lines absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-mint/15 blur-[120px]"
        aria-hidden="true"
      />

      <div className="relative mx-auto my-auto grid w-full max-w-7xl grid-cols-1 gap-8 px-5 py-4 sm:gap-10 sm:py-5 md:px-8 lg:grid-cols-12 lg:items-center lg:gap-10 xl:gap-14">
        <div className="min-w-0 lg:col-span-6">
          <h1
            className={`max-w-xl font-bold text-balance ${
              isIndic
                ? "text-[clamp(2.1rem,8vw,3.35rem)] leading-[1.22] tracking-normal lg:text-[clamp(2.35rem,3.6vw,3.45rem)]"
                : "text-[clamp(2.35rem,9vw,4rem)] leading-[1.02] tracking-[-0.035em] lg:text-[clamp(2.55rem,4vw,3.95rem)]"
            }`}
          >
            <span className="pop-in block" style={{ animationDelay: "80ms" }}>
              {t("hero.title1")}
            </span>
            <span className="pop-in block text-mint" style={{ animationDelay: "180ms" }}>
              {t("hero.title2")}
            </span>
          </h1>

          <p
            className="pop-in mt-5 max-w-lg text-[15px] leading-relaxed text-pretty text-cream/68 sm:mt-6 sm:text-[17px]"
            style={{ animationDelay: "280ms" }}
          >
            {t("hero.body")}
          </p>

          <div
            className="pop-in mt-7 flex flex-col items-stretch gap-3 min-[390px]:flex-row min-[390px]:items-center min-[390px]:gap-5 sm:mt-8"
            style={{ animationDelay: "380ms" }}
          >
            <button
              type="button"
              onClick={openWorkspace}
              className="group inline-flex h-12.5 items-center justify-center gap-2.5 rounded-2xl bg-mint px-6 text-[15px] font-semibold text-ink shadow-[0_18px_45px_-16px_rgba(95,242,176,0.6)] transition-all hover:bg-mint-soft active:scale-[0.97]"
            >
              {t("hero.ctaPrimary")}
              <ArrowUpRight className="size-4.5 transition-transform duration-300 group-hover:rotate-45" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => openChat()}
              className="group inline-flex items-center justify-center gap-3 py-1 text-[15px] font-semibold text-cream min-[390px]:justify-start"
            >
              <span className="grid size-11 place-items-center rounded-full border border-cream/20 transition-colors group-hover:border-mint group-hover:bg-mint group-hover:text-ink">
                <Play className="size-4 fill-current" aria-hidden="true" />
              </span>
              {t("hero.ctaSecondary")}
            </button>
          </div>

          <ul
            className="pop-in mt-7 flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-cream/10 pt-5 text-[13px] text-cream/60 sm:mt-8"
            style={{ animationDelay: "460ms" }}
          >
            {[t("hero.check1"), t("hero.check2"), t("hero.check3")].map((s) => (
              <li key={s} className="flex items-center gap-2">
                <span className="grid size-4.5 shrink-0 place-items-center rounded-full bg-mint/15 text-mint">
                  <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />
                </span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="pop-in min-w-0 lg:col-span-6" style={{ animationDelay: "260ms" }}>
          <div className="relative mx-auto w-full max-w-2xl lg:max-w-none">
            <div
              className="pointer-events-none absolute -inset-3 rounded-[2.25rem] bg-mint/10 blur-2xl"
              aria-hidden="true"
            />
            <div className="relative rounded-[1.75rem] border border-cream/15 bg-ink-2/75 p-2 shadow-[0_32px_90px_-30px_rgba(0,0,0,0.92)] backdrop-blur-sm transition-colors hover:border-mint/30">
              <div
                ref={frameRef}
                className="group relative aspect-[16/10] overflow-hidden rounded-[1.25rem] bg-gradient-to-br from-ink-2 via-ink-3 to-ink"
              >
                {!videoError && (
                  <video
                    ref={videoRef}
                    src="/aquafarm-signals.mp4"
                    autoPlay
                    loop
                    muted={isMuted}
                    playsInline
                    preload="auto"
                    aria-label="Kanan Biotech aquafarm overview video"
                    className="block h-full w-full object-cover object-center"
                    onCanPlay={() => setVideoReady(true)}
                    onPlaying={() => {
                      setVideoReady(true);
                      setIsPlaying(true);
                    }}
                    onPause={() => setIsPlaying(false)}
                    onError={() => {
                      setVideoReady(false);
                      setVideoError(true);
                    }}
                  />
                )}

                {videoError && (
                  <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
                    <span className="grid size-14 place-items-center rounded-2xl border border-mint/25 bg-mint/10 text-mint">
                      <Play className="size-6" aria-hidden="true" />
                    </span>
                    <p className="mt-4 text-sm font-semibold text-cream">Video file not found</p>
                    <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-cream/55">
                      Add <span className="font-semibold text-mint">aquafarm-signals.mp4</span> inside{" "}
                      <span className="text-cream/80">Frontend/public/</span> and refresh this page.
                    </p>
                  </div>
                )}

                {videoReady && !videoError && (
                  <div className="absolute right-3 bottom-3 flex items-center gap-1 rounded-full border border-cream/25 bg-ink/75 p-1 shadow-lg backdrop-blur-md">
                    <button
                      type="button"
                      onClick={togglePlay}
                      aria-label={isPlaying ? "Pause video" : "Play video"}
                      className="grid size-8 place-items-center rounded-full text-cream transition-colors hover:bg-mint hover:text-ink"
                    >
                      {isPlaying ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5 fill-current" aria-hidden="true" />}
                    </button>
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={isMuted ? "Unmute video" : "Mute video"}
                      className="grid size-8 place-items-center rounded-full text-cream transition-colors hover:bg-mint hover:text-ink"
                    >
                      {isMuted ? <VolumeX className="size-3.5" aria-hidden="true" /> : <Volume2 className="size-3.5" aria-hidden="true" />}
                    </button>
                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      aria-label="Toggle fullscreen"
                      className="grid size-8 place-items-center rounded-full text-cream transition-colors hover:bg-mint hover:text-ink"
                    >
                      <Maximize2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <Marquee
        items={TICKER}
        className="relative shrink-0 border-t border-cream/10 py-3.5 text-[11px] font-medium tracking-[0.22em] text-cream/50 uppercase"
      />
    </section>
  );
}
