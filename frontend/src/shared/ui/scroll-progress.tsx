"use client";

import { useEffect, useRef } from "react";
import { useStore } from "@/features/store/store-provider";

export function ScrollProgress() {
  const { content: { motionSettings } } = useStore();
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    const update = () => {
      frame = 0;
      if (!motionSettings.enabled || reducedMotion.matches) {
        bar.style.opacity = "0";
        return;
      }
      const doc = document.documentElement;
      const scrollable = Math.max(0, doc.scrollHeight - window.innerHeight);
      const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      bar.style.transform = `scaleX(${progress.toFixed(4)})`;
      bar.style.opacity = progress > 0.008 ? "1" : "0";
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    reducedMotion.addEventListener("change", schedule);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reducedMotion.removeEventListener("change", schedule);
    };
  }, [motionSettings.enabled]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[110] h-[2px]"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left opacity-0 [background:linear-gradient(90deg,#173f2a_0%,#3f7d3a_58%,#a7c943_100%)] [box-shadow:0_0_8px_rgba(167,201,67,0.45)] [transition:opacity_280ms_ease] [will-change:transform]"
        style={{ transform: "scaleX(0)" }}
      />
    </div>
  );
}

