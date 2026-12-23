"use client";

import { useEffect } from "react";
import { useStore } from "@/features/store/store-provider";

const revealSelector =
  "main > section:not(:first-child), main > article, main .grid > article:not([data-reveal-ignore]), main [data-motion-reveal], main nav[aria-label='Botanical care categories'] > a, main #faq details";

// Shared across effect re-runs, without adding attributes to React-owned HTML.
const revealedElements = new WeakSet<HTMLElement>();

function collectRevealElements(root: ParentNode) {
  const elements = new Set<HTMLElement>();
  if (root instanceof HTMLElement && root.matches(revealSelector)) elements.add(root);
  for (const element of root.querySelectorAll<HTMLElement>(revealSelector)) elements.add(element);
  // Reveal the individual cards/images rather than transforming their section too.
  return [...elements].filter((element) => !element.hasAttribute("data-reveal-ignore") && !element.querySelector(revealSelector));
}

export function MotionObserver() {
  const { content: { motionSettings } } = useStore();
  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compactScreen = window.matchMedia("(max-width: 680px)");
    const pending = new Set<HTMLElement>();
    const visibilityAnimations = new Map<HTMLElement, Animation>();
    const animations = new Map<HTMLElement, Animation>();
    const queuedRoots = new Set<ParentNode>();
    let observer: IntersectionObserver | null = null;
    let frame = 0;
    let disposed = false;

    const reveal = (element: HTMLElement, animate = false) => {
      pending.delete(element);
      observer?.unobserve(element);
      visibilityAnimations.get(element)?.cancel();
      visibilityAnimations.delete(element);
      revealedElements.add(element);
      if (!animate || !motionSettings.enabled || reducedMotion.matches || document.hidden || !element.animate) return;

      const siblings = element.parentElement ? Array.from(element.parentElement.children) : [];
      const siblingIndex = Math.max(0, siblings.indexOf(element));
      const pace = element.closest('[data-home-motion="calm"]') ? 1.25 : 1;
      const delay = Math.min(siblingIndex, 4) * (compactScreen.matches ? 35 : 70);
      const image = element.dataset.motionReveal === "image";
      const isCard = element.tagName === "ARTICLE";
      const isHeading = /^H[1-3]$/.test(element.tagName);
      const inFaq = Boolean(element.closest("#faq"));
      const driftX = isCard && !compactScreen.matches ? (siblingIndex % 2 === 0 ? -10 : 10) : 0;
      const tilt = isCard && !compactScreen.matches ? (siblingIndex % 2 === 0 ? -0.65 : 0.65) : 0;

      let keyframes: Keyframe[];
      let duration = compactScreen.matches ? 480 : 780;
      let easing = "cubic-bezier(0.22, 1, 0.36, 1)";

      if (image && !compactScreen.matches) {
        keyframes = [
          { opacity: 0.35, clipPath: "inset(9% 0 9% 0)", transform: "scale(1.05)" },
          { opacity: 1, clipPath: "inset(0% 0 0% 0)", transform: "scale(1)" },
        ];
        duration = 960;
        easing = "cubic-bezier(0.16, 1, 0.3, 1)";
      } else if (isHeading && !compactScreen.matches) {
        keyframes = [
          { opacity: 0, clipPath: "inset(0 0 100% 0)", transform: "translate3d(0, 18px, 0)" },
          { opacity: 1, clipPath: "inset(0 0 0% 0)", transform: "none" },
        ];
        duration = 820;
        easing = "cubic-bezier(0.16, 1, 0.3, 1)";
      } else if (inFaq) {
        keyframes = [
          { opacity: 0, transform: `translate3d(${compactScreen.matches ? -6 : -14}px, ${compactScreen.matches ? 8 : 12}px, 0)` },
          { opacity: 1, transform: "none" },
        ];
      } else if (isCard && !compactScreen.matches) {
        keyframes = [
          { opacity: 0, transform: `translate3d(${driftX}px, 26px, 0) rotate(${tilt}deg) scale(0.968)` },
          { opacity: 1, transform: "none" },
        ];
        duration = 840;
      } else {
        keyframes = [
          { opacity: 0, transform: `translate3d(0, ${compactScreen.matches ? 12 : 24}px, 0) scale(${compactScreen.matches ? 1 : 0.988})` },
          { opacity: 1, transform: "none" },
        ];
      }

      const animation = element.animate(keyframes, {
        duration: duration * motionSettings.duration * pace,
        delay: delay * motionSettings.duration,
        easing,
        fill: "backwards",
      });
      animations.set(element, animation);
      const clear = () => {
        if (animations.get(element) === animation) animations.delete(element);
      };
      animation.onfinish = clear;
      animation.oncancel = clear;

      // Hand-drawn botanical stroke reveal for line-art SVG illustrations inside cards (e.g. Scoop / Mix / Apply).
      if (isCard && typeof element.querySelectorAll === "function") {
        const strokes = element.querySelectorAll<SVGGeometryElement>("svg[aria-hidden='true'] path, svg[aria-hidden='true'] ellipse, svg[aria-hidden='true'] line");
        strokes.forEach((shape, shapeIndex) => {
          if (typeof shape.getTotalLength !== "function" || typeof shape.animate !== "function") return;
          const length = shape.getTotalLength();
          if (!Number.isFinite(length) || length <= 0 || length > 600) return;
          const strokeAnimation = shape.animate([
            { strokeDasharray: `${length} ${length}`, strokeDashoffset: length, opacity: 0.25 },
            { strokeDasharray: `${length} ${length}`, strokeDashoffset: 0, opacity: 1 },
          ], {
            duration: (compactScreen.matches ? 620 : 920) * motionSettings.duration * pace,
            delay: (delay + 120 + shapeIndex * 90) * motionSettings.duration,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "backwards",
          });
          animations.set(shape as unknown as HTMLElement, strokeAnimation);
          const clearStroke = () => {
            if (animations.get(shape as unknown as HTMLElement) === strokeAnimation) animations.delete(shape as unknown as HTMLElement);
          };
          strokeAnimation.onfinish = clearStroke;
          strokeAnimation.oncancel = clearStroke;
        });
      }

      for (const [index, line] of element.querySelectorAll<HTMLElement>(".line-reveal-text").entries()) {
        const lineAnimation = line.animate([
          { opacity: 0, transform: "translate3d(0, 100%, 0)" },
          { opacity: 1, transform: "translate3d(0, 0, 0)" },
        ], {
          duration: 680 * motionSettings.duration * pace,
          delay: index * 120 * motionSettings.duration,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "backwards",
        });
        animations.set(line, lineAnimation);
        const clearLine = () => {
          if (animations.get(line) === lineAnimation) animations.delete(line);
        };
        lineAnimation.onfinish = clearLine;
        lineAnimation.oncancel = clearLine;
      }
    };

    const revealAll = () => {
      for (const element of [...pending]) reveal(element);
      for (const animation of animations.values()) animation.cancel();
      animations.clear();
    };

    const register = (root: ParentNode) => {
      for (const element of collectRevealElements(root)) {
        if (!element.isConnected || revealedElements.has(element) || pending.has(element)) continue;
        for (const ancestor of [...pending]) {
          if (ancestor.contains(element)) reveal(ancestor);
        }
        for (const [ancestor, animation] of animations) {
          if (ancestor.contains(element)) animation.cancel();
        }
        const bounds = element.getBoundingClientRect();
        // Content in or above the viewport stays visible, including during hydration.
        if (!motionSettings.enabled || reducedMotion.matches || document.hidden || !observer || !element.animate || bounds.top < window.innerHeight || element.contains(document.activeElement)) {
          reveal(element);
          continue;
        }
        // Web Animations affect presentation without mutating attributes/styles
        // that a later React Suspense boundary still needs to hydrate.
        const hidden = element.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: "both" });
        hidden.pause();
        visibilityAnimations.set(element, hidden);
        pending.add(element);
        observer.observe(element);
      }
    };

    const scheduleRegister = (root: ParentNode) => {
      queuedRoots.add(root);
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (disposed) return;
        // Unobserve detached content after route changes or catalog filtering.
        for (const element of pending) {
          if (!element.isConnected) {
            observer?.unobserve(element);
            visibilityAnimations.get(element)?.cancel();
            visibilityAnimations.delete(element);
            pending.delete(element);
          }
        }
        for (const [element, animation] of animations) {
          if (!element.isConnected) {
            animation.cancel();
            animations.delete(element);
          }
        }
        for (const queuedRoot of queuedRoots) register(queuedRoot);
        queuedRoots.clear();
      });
    };

    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) reveal(entry.target as HTMLElement, true);
        }
      }, { threshold: 0, rootMargin: "0px 0px -24px 0px" });
    }

    // Streamed boundaries can hydrate after any timer; keep their HTML untouched.
    scheduleRegister(document);
    const mutations = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof HTMLElement) scheduleRegister(node);
        }
        if (record.removedNodes.length) scheduleRegister(record.target as ParentNode);
      }
    });
    mutations.observe(document.body, { childList: true, subtree: true });

    const onFocus = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLElement)) return;
      for (const element of [...pending]) {
        if (element.contains(event.target)) reveal(element);
      }
      for (const [element, animation] of animations) {
        if (element.contains(event.target)) animation.cancel();
      }
    };
    const onPreferenceChange = () => {
      if (reducedMotion.matches) revealAll();
      else scheduleRegister(document);
    };
    const onVisibilityChange = () => {
      if (document.hidden) revealAll();
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    reducedMotion.addEventListener("change", onPreferenceChange);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      mutations.disconnect();
      revealAll();
      observer?.disconnect();
      queuedRoots.clear();
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reducedMotion.removeEventListener("change", onPreferenceChange);
    };
  }, [motionSettings.enabled, motionSettings.duration]);

  return null;
}
