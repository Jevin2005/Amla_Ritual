"use client";

import { useEffect } from "react";
import { useStore } from "@/features/store/store-provider";

const PARALLAX_RULES: Array<{ selector: string; amplitude: number; alternate?: boolean }> = [
  { selector: "main nav[aria-label='Botanical care categories'] > a > span[aria-hidden='true']", amplitude: 14, alternate: true },
  { selector: "main section[aria-labelledby='prepare-title'] article svg", amplitude: 10, alternate: true },
  { selector: "main #faq h2", amplitude: 10 },
];

export function HomeScrollParallax() {
  const { content: { motionSettings } } = useStore();

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compactScreen = window.matchMedia("(max-width: 680px)");
    const elements = new Map<HTMLElement, { amplitude: number; index: number }>();
    const visible = new Set<HTMLElement>();
    let observer: IntersectionObserver | null = null;
    let frame = 0;
    let disposed = false;

    const resetElement = (el: HTMLElement) => {
      el.style.removeProperty("translate");
    };

    const update = () => {
      frame = 0;
      if (disposed || !motionSettings.enabled || reducedMotion.matches || document.hidden) return;
      const vh = window.innerHeight || 1;
      const scale = compactScreen.matches ? 0.55 : 1;
      const intensity = Math.max(0, Math.min(1.5, motionSettings.intensity));

      for (const el of visible) {
        if (!el.isConnected) {
          visible.delete(el);
          elements.delete(el);
          continue;
        }
        const meta = elements.get(el);
        if (!meta) continue;
        const rect = el.getBoundingClientRect();
        const progress = ((rect.top + rect.height * 0.5) / vh - 0.5) * 2;
        const clamped = Math.max(-1.2, Math.min(1.2, progress));
        const shift = clamped * meta.amplitude * scale * intensity * (meta.index % 2 === 0 ? 1 : -1);
        // Use individual `translate` so existing hover/entrance `transform` animations compose cleanly.
        el.style.translate = `0 ${shift.toFixed(2)}px`;
      }
    };

    const schedule = () => {
      if (!frame && visible.size && !disposed) frame = requestAnimationFrame(update);
    };

    const collect = () => {
      if (!motionSettings.enabled || reducedMotion.matches) {
        for (const el of elements.keys()) resetElement(el);
        visible.clear();
        return;
      }
      for (const rule of PARALLAX_RULES) {
        const nodes = document.querySelectorAll<HTMLElement>(rule.selector);
        nodes.forEach((node, index) => {
          if (elements.has(node)) return;
          elements.set(node, { amplitude: rule.amplitude, index: rule.alternate ? index : 0 });
          if (observer) observer.observe(node);
          else visible.add(node);
        });
      }
      schedule();
    };

    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) visible.add(el);
          else visible.delete(el);
        }
        schedule();
      }, { rootMargin: "120px 0px" });
    }

    collect();
    const mutations = new MutationObserver(() => collect());
    mutations.observe(document.body, { childList: true, subtree: true });

    const onPreferenceChange = () => {
      if (reducedMotion.matches) {
        for (const el of elements.keys()) resetElement(el);
        visible.clear();
      } else {
        collect();
      }
    };

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    reducedMotion.addEventListener("change", onPreferenceChange);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      mutations.disconnect();
      observer?.disconnect();
      for (const el of elements.keys()) resetElement(el);
      elements.clear();
      visible.clear();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reducedMotion.removeEventListener("change", onPreferenceChange);
    };
  }, [motionSettings.enabled, motionSettings.intensity]);

  return null;
}

