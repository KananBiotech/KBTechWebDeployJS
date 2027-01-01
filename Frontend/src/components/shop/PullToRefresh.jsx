import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";

const PULL_THRESHOLD = 58;
const MAX_PULL = 96;

/**
 * Native Android/iOS-style pull-to-refresh indicator that slides smoothly
 * out from underneath the sticky KBTech app header.
 */
export default function PullToRefresh({ disabled = false, onRefresh }) {
  const [pullDist, setPullDist] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const startYRef = useRef(0);
  const pullingRef = useRef(false);
  const pullDistRef = useRef(0);
  const refreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    refreshingRef.current = refreshing;
  }, [refreshing]);

  useEffect(() => {
    if (disabled || typeof window === "undefined") return;

    const handleTouchStart = (e) => {
      if (refreshingRef.current) return;
      if (window.scrollY > 2) return;
      // Don't intercept touches inside dialogs, drawers, inputs, or horizontal carousels
      const target = e.target;
      if (
        target?.closest?.('[role="dialog"]') ||
        target?.closest?.("input, textarea, select")
      ) {
        return;
      }
      startYRef.current = e.touches?.[0]?.clientY ?? 0;
      pullingRef.current = true;
      pullDistRef.current = 0;
    };

    const handleTouchMove = (e) => {
      if (!pullingRef.current || refreshingRef.current) return;
      if (window.scrollY > 2) {
        pullingRef.current = false;
        if (pullDistRef.current !== 0) {
          pullDistRef.current = 0;
          setPullDist(0);
        }
        return;
      }
      const currentY = e.touches?.[0]?.clientY ?? 0;
      const delta = currentY - startYRef.current;
      if (delta <= 6) {
        if (pullDistRef.current !== 0) {
          pullDistRef.current = 0;
          setPullDist(0);
        }
        return;
      }

      // Rubber-band curve so pull feels crisp & native like Instagram / Flipkart
      const resisted = Math.min(MAX_PULL, (delta - 6) * 0.52);
      pullDistRef.current = resisted;
      setPullDist(resisted);
      if (e.cancelable) e.preventDefault();
    };

    const handleTouchEnd = async () => {
      if (!pullingRef.current) return;
      pullingRef.current = false;
      const finalDist = pullDistRef.current;

      if (finalDist >= PULL_THRESHOLD && !refreshingRef.current) {
        setRefreshing(true);
        setPullDist(54);
        pullDistRef.current = 54;
        const started = Date.now();
        try {
          await onRefreshRef.current?.();
        } catch {
          // ignore transient network errors
        } finally {
          const elapsed = Date.now() - started;
          const remaining = Math.max(0, 520 - elapsed);
          window.setTimeout(() => {
            setRefreshing(false);
            setPullDist(0);
            pullDistRef.current = 0;
          }, remaining);
        }
      } else {
        pullDistRef.current = 0;
        setPullDist(0);
      }
    };

    document.addEventListener("touchstart", handleTouchStart, { passive: true });
    document.addEventListener("touchmove", handleTouchMove, { passive: false });
    document.addEventListener("touchend", handleTouchEnd, { passive: true });
    document.addEventListener("touchcancel", handleTouchEnd, { passive: true });

    return () => {
      document.removeEventListener("touchstart", handleTouchStart);
      document.removeEventListener("touchmove", handleTouchMove);
      document.removeEventListener("touchend", handleTouchEnd);
      document.removeEventListener("touchcancel", handleTouchEnd);
    };
  }, [disabled]);

  const visible = refreshing || pullDist > 4;
  const progress = Math.min(1, pullDist / PULL_THRESHOLD);
  const rotation = refreshing ? 0 : Math.round(progress * 320);

  return (
    <div
      aria-hidden={!visible}
      className="pointer-events-none fixed inset-x-0 top-14 z-50 flex justify-center sm:top-16"
      style={{
        transform: `translate3d(0, ${visible ? Math.max(10, pullDist - 12) : -56}px, 0)`,
        opacity: visible ? Math.min(1, Math.max(0.2, progress * 1.15)) : 0,
        transition:
          pullingRef.current && !refreshing
            ? "none"
            : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease",
      }}
    >
      <div className="grid size-10.5 place-items-center rounded-full border border-emerald/25 bg-white text-emerald shadow-[0_12px_28px_-8px_rgba(7,17,14,0.32)] ring-1 ring-ink/5">
        <RefreshCw
          className={`size-5 ${refreshing ? "animate-spin" : ""}`}
          strokeWidth={2.5}
          style={
            refreshing
              ? undefined
              : {
                  transform: `rotate(${rotation}deg)`,
                  color: progress >= 1 ? "#0b7a53" : "#07110e",
                  opacity: Math.max(0.45, progress),
                }
          }
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
