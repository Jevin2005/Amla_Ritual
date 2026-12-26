"use client";

import { MediaImage as Image } from "@/shared/ui/media-image";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { formatCurrency, getDefaultVariant, getHomepageHeroProducts, type HomepageHeroProduct, type Product } from "@/domain/catalog/products";
import { getBotanicalProfile } from "@/domain/catalog/botanical-uses";
import { nextHeroIndex, type HeroSettings } from "@/domain/catalog/hero";
import { getHeroPresentation } from "./hero-presentation";
import { ProductModel } from "@/features/catalog/product-model";
import { SheryBackground } from "@/features/background/shery-background";
import { backgroundTextureSize, paintBackground } from "@/features/background/background-fit";
import { SheryPoster } from "@/features/poster/shery-poster";
import { defaultSheryBackgroundConfig, heroPosterGooeyConfig } from "@/domain/shery-config";
import { useStore } from "@/features/store/store-provider";
import { useCompactViewport, useFinePointer, usePageVisible, useReducedMotion } from "@/shared/hooks/use-motion-preferences";
import { useWebGL } from "@/shared/hooks/use-webgl";
import { useDeferredMedia } from "@/shared/hooks/use-deferred-media";
import { shopifyImageLoader } from "@/shared/media/image-delivery";
import { HeroPurchase } from "./hero-purchase";
import styles from "./previous-product-hero.module.css";

const phoneStampOrder = ["amla", "reetha", "shikakai", "indigo", "hibiscus", "bhringraj"] as const;
const phoneDisplayQuery = "(max-width: 599px) and (max-device-width: 599px) and (pointer: coarse) and (hover: none)";

function botanicalName(product: Product) {
  return product.name.replace(/^NatureMist\s+/i, "");
}

function phonePosterUrl(product: HomepageHeroProduct) {
  const profile = getBotanicalProfile(product);
  return profile ? `/images/hero/naturemist-${profile.image}-200g-v2.png` : product.heroPoster.url;
}

function resolveHeroModel(product: HomepageHeroProduct, botanical = getBotanicalProfile(product)) {
  if (!botanical) return product.heroModel;
  return {
    ...product.heroModel,
    url: `/models/rounded-labels/naturemist-${botanical.image}-floating-rounded.glb`,
  };
}

function ModelSvgLoader({
  name,
  botanicalImage,
  animated,
}: {
  name: string;
  botanicalImage?: string;
  animated: boolean;
}) {
  const gradId = `nm-jar-glass-${useId().replace(/:/g, "")}`;
  return (
    <div className={styles.modelSvgLoader} data-animated={animated ? "true" : "false"} aria-hidden="true">
      <div className={styles.modelSvgHalo} />
      <div className={styles.modelSvgCrest}>
        <svg className={styles.modelSvgFrame} viewBox="0 0 240 240" fill="none">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.06" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {/* Outer hairline ring */}
          <circle className={styles.modelSvgOuterRing} cx="120" cy="120" r="108" />
          {/* Live orbital loading progress ring synced via --model-progress-ratio */}
          <circle className={styles.modelSvgArc} cx="120" cy="120" r="108" pathLength="100" transform="rotate(-90 120 120)" />
          {/* Slow rotating dashed meridian ring + cardinal ticks */}
          <g className={styles.modelSvgOrbit}>
            <circle cx="120" cy="120" r="98" stroke="var(--hero-accent, currentColor)" strokeOpacity="0.34" strokeWidth="0.9" strokeDasharray="2 7" />
            <circle cx="120" cy="22" r="1.8" fill="var(--hero-accent, currentColor)" fillOpacity="0.58" />
            <circle cx="218" cy="120" r="1.6" fill="var(--hero-accent, currentColor)" fillOpacity="0.4" />
            <circle cx="120" cy="218" r="1.8" fill="var(--hero-accent, currentColor)" fillOpacity="0.58" />
            <circle cx="22" cy="120" r="1.6" fill="var(--hero-accent, currentColor)" fillOpacity="0.4" />
          </g>
          {/* Delicate architectural silhouette of the wide-cap NatureMist jar */}
          <g className={styles.modelSvgJar}>
            <rect x="68" y="60" width="104" height="36" rx="8" fill={`url(#${gradId})`} />
            <path d="M72 96 L74 159 Q74 170 85 170 H155 Q166 170 166 159 L168 96" fill={`url(#${gradId})`} />
            <line x1="68" y1="96" x2="172" y2="96" strokeOpacity="0.45" />
            {/* Tiny 3-leaf crown mark on the lid */}
            <path d="M120 82 C117 77 117 72 120 69 C123 72 123 77 120 82 Z" fill="var(--hero-accent, currentColor)" fillOpacity="0.45" stroke="none" />
            <path d="M118 82 C113 80 110 76 111 72 C115 73 118 77 118 82 Z" fill="var(--hero-accent, currentColor)" fillOpacity="0.32" stroke="none" />
            <path d="M122 82 C127 80 130 76 129 72 C125 73 122 77 122 82 Z" fill="var(--hero-accent, currentColor)" fillOpacity="0.32" stroke="none" />
            {/* Fine wrap-label frame lines */}
            <line x1="80" y1="108" x2="160" y2="108" stroke="var(--hero-accent, currentColor)" strokeOpacity="0.32" strokeWidth="0.75" />
            <line x1="80" y1="158" x2="160" y2="158" stroke="var(--hero-accent, currentColor)" strokeOpacity="0.32" strokeWidth="0.75" />
          </g>
        </svg>
        <div className={styles.modelSvgBotanical}>
          {botanicalImage ? (
            <Image
              src={`/images/specimen-collection/phone-${botanicalImage}-engraving.svg`}
              alt=""
              fill
              sizes="140px"
              loading="eager"
              loadingPlaceholder="none"
              className={styles.modelSvgEngraving}
            />
          ) : (
            <svg viewBox="0 0 64 64" width="52" height="52" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M32 52 C18 40 16 22 32 10 C48 22 46 40 32 52 Z" />
              <path d="M32 52 V14" />
              <path d="M32 34 L22 26M32 28 L42 21" />
            </svg>
          )}
        </div>
        <span className={styles.modelSvgCaption}>{name}</span>
      </div>
    </div>
  );
}

export function PreviousProductHero({ products, settings }: { products: Product[]; settings: HeroSettings }) {
  const { content: { motionSettings }, track } = useStore();
  const slides = useMemo(() => getHomepageHeroProducts(products), [products]);
  const phoneSlides = useMemo(() => phoneStampOrder.flatMap((image) =>
    slides.filter((slide) => getBotanicalProfile(slide)?.image === image).slice(0, 1),
  ), [slides]);
  const [selected, setSelected] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [inView, setInView] = useState(false);
  const [nearHero, setNearHero] = useState(false);
  const [visited, setVisited] = useState(false);
  const [revision, setRevision] = useState(0);
  const [modelInteracting, setModelInteracting] = useState(false);
  const [modelHovered, setModelHovered] = useState(false);
  const [phoneMode, setPhoneMode] = useState(false);
  const [phoneDirection, setPhoneDirection] = useState<1 | -1>(1);
  const revealedSteps = useRef(new Set<string>());
  const [readyImages, setReadyImages] = useState<string[]>([]);
  const [requested, setRequested] = useState<number | null>(null);
  const [loadingModels, setLoadingModels] = useState<string[]>([]);
  const [mediaTransition, setMediaTransition] = useState<{
    outgoing: HomepageHeroProduct; incomingId: string; token: number; posterReady: boolean; backgroundReady: boolean;
  } | null>(null);
  const root = useRef<HTMLElement>(null);
  const backgroundImages = useRef(new Map<string, HTMLImageElement>());
  const posterImages = useRef(new Map<string, HTMLImageElement>());
  const mobileBackgrounds = useRef(new Map<string, HTMLCanvasElement>());
  const modelContainerRef = useRef<HTMLDivElement>(null);
  const stampsTrackRef = useRef<HTMLDivElement>(null);
  const swipeOrigin = useRef<{ x: number; y: number } | null>(null);
  const interactingRef = useRef(false);
  const finePointer = useFinePointer();
  const compactViewport = useCompactViewport();
  const reducedMotion = useReducedMotion();
  const pageVisible = usePageVisible();
  const desktopIndex = nextHeroIndex(selected, slides.length, 0);
  const desktopProduct = slides[desktopIndex];
  const activePhoneIndex = phoneSlides.findIndex((slide) => slide.heroEntryId === desktopProduct?.heroEntryId);
  const phoneIndex = activePhoneIndex >= 0 ? activePhoneIndex : 0;
  const index = phoneMode && phoneSlides.length
    ? slides.findIndex((slide) => slide.heroEntryId === phoneSlides[phoneIndex].heroEntryId)
    : desktopIndex;
  const product = slides[index];
  const botanical = product ? getBotanicalProfile(product) : undefined;
  const heroModel = product ? resolveHeroModel(product, botanical) : undefined;
  const modelLoading = Boolean(heroModel && loadingModels.includes(heroModel.url));
  const posterReady = Boolean(product && readyImages.includes(product.heroPoster.url));
  const mediaReady = Boolean(posterReady && product && readyImages.includes(product.heroBackground.url));
  const markReady = useCallback((url: string) => {
    setReadyImages((ready) => ready.includes(url) ? ready : [...ready, url]);
  }, []);
  const effectsReady = useDeferredMedia(mediaReady && !modelLoading && finePointer && !compactViewport && inView && pageVisible);
  const webgl = useWebGL(effectsReady && finePointer && !compactViewport);
  const hasProduct = Boolean(product);
  const duration = (product?.heroDurationSeconds ?? settings.intervalSeconds) * 1.2;
  const moving = motionSettings.enabled && !reducedMotion;
  const transitioning = moving && settings.transition !== "none";
  const animateMedia = compactViewport && !phoneMode && transitioning && inView && pageVisible;
  const activeTransition = animateMedia && mediaTransition?.incomingId === product?.heroEntryId ? mediaTransition : null;
  const transitionReady = Boolean(activeTransition?.posterReady && activeTransition.backgroundReady);
  // Give each product change a readable reveal on both CSS and WebGL paths.
  const mediaDuration = Math.max(1400, Math.min(4200, 2800 * motionSettings.duration));
  const mediaLayers = activeTransition && product ? [activeTransition.outgoing, product] : product ? [product] : [];
  const departingProduct = mediaTransition?.outgoing;
  const mediaToken = mediaTransition?.token;
  const playing = !phoneMode && mediaReady && !modelLoading && !activeTransition && requested === null && slides.length > 1 && settings.autoplay && !paused && !focused && !modelInteracting && !modelHovered && moving && pageVisible && inView;
  const showProgress = !phoneMode && mediaReady && slides.length > 1 && settings.autoplay && moving && pageVisible && inView;
  const heroBackgrounds = useMemo(() => slides.map((slide) => ({ ...slide.heroBackground, url: shopifyImageLoader({ src: slide.heroBackground.url, width: 1600 }) })), [slides]);
  const heroPosters = useMemo(() => slides.map((slide) => ({ ...slide.heroPoster, url: shopifyImageLoader({ src: slide.heroPoster.url, width: 960 }) })), [slides]);
  const posterCursor = finePointer && settings.cursorMotion && motionSettings.cursor && motionSettings.intensity > 0;
  const handleModelLoading = useCallback((url: string, loading: boolean) => {
    // A previous viewer may finish after a manual slide change. Track each URL
    // independently so its callback cannot replace the current loading state.
    setLoadingModels((current) => loading
      ? current.includes(url) ? current : [...current, url]
      : current.includes(url) ? current.filter((pending) => pending !== url) : current);
  }, []);
  const markLayerReady = useCallback((id: string, token: number, part: "posterReady" | "backgroundReady") => {
    setMediaTransition((current) => current?.incomingId === id && current.token === token && !current[part]
      ? { ...current, [part]: true } : current);
  }, []);
  const remainingTimeRef = useRef<number>(duration * 1000);
  const startTimeRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(phoneDisplayQuery);
    const update = () => {
      const screenWidth = window.screen?.width || window.innerWidth;
      const screenHeight = window.screen?.height || window.innerHeight;
      setPhoneMode(query.matches && Math.min(screenWidth, screenHeight) < 600);
    };
    update();
    query.addEventListener("change", update);
    window.addEventListener("resize", update, { passive: true });
    return () => {
      query.removeEventListener("change", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  useEffect(() => {
    if (!phoneMode || !product) return;
    const stampsTrack = stampsTrackRef.current;
    const selectedStamp = Array.from(stampsTrack?.querySelectorAll<HTMLButtonElement>("[data-stamp-id]") ?? [])
      .find((stamp) => stamp.dataset.stampId === product.heroEntryId);
    if (!selectedStamp) return;
    const stamp = selectedStamp.getBoundingClientRect();
    const track = stampsTrack?.getBoundingClientRect();
    if (!track) return;
    if (stamp.left < track.left || stamp.right > track.right) {
      selectedStamp.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reducedMotion ? "auto" : "smooth" });
    }
  }, [phoneMode, product, reducedMotion]);
  useEffect(() => {
    remainingTimeRef.current = duration * 1000;
    startTimeRef.current = 0;
  }, [index, revision, duration]);

  const start3DInteraction = useCallback(() => {
    if (interactingRef.current) return;
    interactingRef.current = true;
    setModelInteracting(true);

    const onRelease = () => {
      if (!interactingRef.current) return;
      interactingRef.current = false;
      setModelInteracting(false);
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("pointerup", onRelease, true);
        window.removeEventListener("pointercancel", onRelease, true);
        window.removeEventListener("mouseup", onRelease, true);
        window.removeEventListener("touchend", onRelease, true);
        window.removeEventListener("touchcancel", onRelease, true);
        window.removeEventListener("blur", onRelease);
      }
    };

    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("pointerup", onRelease, { capture: true, passive: true });
      window.addEventListener("pointercancel", onRelease, { capture: true, passive: true });
      window.addEventListener("mouseup", onRelease, { capture: true, passive: true });
      window.addEventListener("touchend", onRelease, { capture: true, passive: true });
      window.addEventListener("touchcancel", onRelease, { capture: true, passive: true });
      window.addEventListener("blur", onRelease);
    }
  }, []);

  useEffect(() => {
    const el = modelContainerRef.current;
    if (!el) return;

    const handleStart = () => start3DInteraction();
    const onCameraChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ source?: string }>;
      if (customEvent.detail?.source === "user-interaction") {
        start3DInteraction();
      }
    };

    el.addEventListener("pointerdown", handleStart, { capture: true, passive: true });
    el.addEventListener("mousedown", handleStart, { capture: true });
    el.addEventListener("touchstart", handleStart, { capture: true, passive: true });
    el.addEventListener("camera-change", onCameraChange as EventListener, { capture: true });

    return () => {
      el.removeEventListener("pointerdown", handleStart, { capture: true });
      el.removeEventListener("mousedown", handleStart, { capture: true });
      el.removeEventListener("touchstart", handleStart, { capture: true });
      el.removeEventListener("camera-change", onCameraChange as EventListener, { capture: true });
    };
  }, [start3DInteraction, compactViewport, product?.heroEntryId]);

  useEffect(() => {
    const section = root.current;
    if (!section || typeof section.querySelectorAll !== "function") return;
    backgroundImages.current.clear();
    posterImages.current.clear();
    for (const image of Array.from(section.querySelectorAll<HTMLImageElement>("img[data-background-image]"))) {
      const id = image.dataset.backgroundImage;
      if (id) backgroundImages.current.set(id, image);
    }
    for (const image of Array.from(section.querySelectorAll<HTMLImageElement>("img[data-poster-id]"))) {
      const id = image.dataset.posterId;
      if (id) posterImages.current.set(id, image);
    }
  }, [phoneMode, readyImages, product?.heroEntryId, requested]);

  useEffect(() => {
    if (!compactViewport || phoneMode) {
      if (phoneMode) {
        backgroundImages.current.clear();
        mobileBackgrounds.current.clear();
      }
      return;
    }
    const layers = [departingProduct, product].filter((slide): slide is HomepageHeroProduct => Boolean(slide));
    const validIds = new Set(layers.map((slide) => slide.heroEntryId));
    const currentSection = root.current;
    const sectionCanvases = typeof currentSection?.querySelectorAll === "function"
      ? Array.from(currentSection.querySelectorAll<HTMLCanvasElement>("canvas[data-background-id]"))
      : [];
    mobileBackgrounds.current.forEach((canvas, id) => { if (!validIds.has(id)) mobileBackgrounds.current.delete(id); });
    for (const canvas of sectionCanvases) {
      const id = canvas.dataset.backgroundId;
      if (id && validIds.has(id)) mobileBackgrounds.current.set(id, canvas);
    }
    let frame = 0;
    let disposed = false;
    const draw = () => {
      if (disposed) return;
      for (const slide of layers) {
        const image = backgroundImages.current.get(slide.heroEntryId);
        const canvas = mobileBackgrounds.current.get(slide.heroEntryId);
        if (!image?.complete || !image.naturalWidth || !image.naturalHeight || !canvas) continue;
        const bounds = canvas.getBoundingClientRect();
        if (!bounds.width || !bounds.height) continue;
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const size = backgroundTextureSize(bounds.width * pixelRatio, bounds.height * pixelRatio);
        const context = canvas.getContext("2d");
        if (context) {
          canvas.width = size.width;
          canvas.height = size.height;
          // Use the original texture throughout, with the same proportional
          // cover crop as the image fallback, instead of a sampled-color fill.
          paintBackground(context, image, size.width, size.height, "cover");
          canvas.dataset.ready = "true";
        }
        // If canvas is unavailable, the decoded image remains a complete fallback.
        if (mediaToken !== undefined) markLayerReady(slide.heroEntryId, mediaToken, "backgroundReady");
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    };
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    const images = layers.flatMap((slide) => {
      const image = backgroundImages.current.get(slide.heroEntryId);
      const canvas = mobileBackgrounds.current.get(slide.heroEntryId);
      if (canvas) observer?.observe(canvas);
      if (image) image.addEventListener("load", schedule);
      return image ? [image] : [];
    });
    window.addEventListener("resize", schedule, { passive: true });
    schedule();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      images.forEach((image) => image.removeEventListener("load", schedule));
      window.removeEventListener("resize", schedule);
    };
  }, [compactViewport, phoneMode, product, departingProduct, mediaToken, markLayerReady]);

  useEffect(() => {
    if (!mediaTransition || (animateMedia && !transitionReady)) return;
    const token = mediaTransition.token;
    const timeout = window.setTimeout(() => {
      setMediaTransition((current) => current?.token === token ? null : current);
    }, animateMedia ? mediaDuration + 80 : 0);
    return () => window.clearTimeout(timeout);
  }, [mediaTransition, animateMedia, transitionReady, mediaDuration]);

  useEffect(() => {
    const section = root.current;
    if (!section) return;
    const observer = "IntersectionObserver" in window
      ? new IntersectionObserver(([entry]) => setNearHero(entry.isIntersecting), { rootMargin: "100% 0px", threshold: 0 })
      : null;
    observer?.observe(section);
    const frame = observer ? 0 : requestAnimationFrame(() => setNearHero(true));
    return () => { observer?.disconnect(); cancelAnimationFrame(frame); };
  }, [hasProduct]);

  useEffect(() => {
    const section = root.current;
    if (!section) return;
    const previous = section.previousElementSibling;
    const outgoing = previous?.hasAttribute("data-ritual-hero") ? previous as HTMLElement : null;
    let intersects = false;
    const updateVisibility = () => {
      const covered = outgoing?.dataset.handoff === "true" && outgoing.dataset.reducedMotion !== "true" && outgoing.dataset.revealing !== "true";
      const visible = intersects && !covered;
      setInView(visible);
      if (visible) setVisited(true);
    };
    // Intersection alone cannot tell that the opening hero still covers this section.
    const handoffObserver = outgoing && typeof MutationObserver === "function"
      ? new MutationObserver(updateVisibility) : null;
    handoffObserver?.observe(outgoing!, { attributes: true, attributeFilter: ["data-revealing", "data-reduced-motion", "data-handoff"] });
    if (!("IntersectionObserver" in window)) {
      const frame = requestAnimationFrame(() => {
        intersects = true;
        updateVisibility();
      });
      return () => { cancelAnimationFrame(frame); handoffObserver?.disconnect(); };
    }
    const observer = new IntersectionObserver(([entry]) => {
      intersects = entry.isIntersecting;
      updateVisibility();
    }, { threshold: 0.15 });
    observer.observe(section);
    return () => { observer.disconnect(); handoffObserver?.disconnect(); };
  }, [hasProduct]);

  // The opening scene overlaps the ticket. Only start the sequence after its
  // handoff, then stagger the rows that actually share a screen. On shorter
  // phones later rows get their own immediate entrance as the user scrolls.
  useEffect(() => {
    const section = root.current;
    if (!section || !phoneMode || !transitioning || !("IntersectionObserver" in window)) return;
    const steps = Array.from(section.querySelectorAll<HTMLElement>("[data-phone-step]"))
      .filter((step) => !revealedSteps.current.has(step.dataset.phoneStep!));
    if (!steps.length) return;

    const threshold = 0.2;
    const observer = new IntersectionObserver((entries) => {
      let delay = 0;
      // The purchase controls come earlier in DOM order than in the phone grid.
      for (const entry of entries.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)) {
        if (!entry.isIntersecting || entry.intersectionRatio < threshold) continue;
        const step = entry.target as HTMLElement;
        const name = step.dataset.phoneStep!;
        observer.unobserve(step);
        revealedSteps.current.add(name);
        step.style.setProperty("--step-delay", `${delay}ms`);
        step.dataset.entrance = "playing";
        delay += name === "stamps" ? 215 : 90;
      }
    }, { threshold });
    // Prepare behind the opening hero to avoid flashing the finished layout
    // for a frame before the first intersection callback.
    for (const step of steps) {
      step.dataset.entrance = "waiting";
      if (visited) observer.observe(step);
    }
    return () => {
      observer.disconnect();
      for (const step of steps) {
        delete step.dataset.entrance;
        step.style.removeProperty("--step-delay");
      }
    };
  }, [phoneMode, transitioning, visited, product?.heroEntryId]);

  const goTo = useCallback((next: number) => {
    if (!Number.isInteger(next)) return;
    const target = nextHeroIndex(next, slides.length, 0);
    setRequested(target === index ? null : target);
  }, [index, slides.length]);
  const goToPhoneStamp = useCallback((stampIndex: number, direction: 1 | -1 = stampIndex < phoneIndex ? -1 : 1) => {
    const target = phoneSlides[stampIndex];
    if (!target) return;
    const slideIndex = slides.findIndex((slide) => slide.heroEntryId === target.heroEntryId);
    if (slideIndex >= 0) {
      setPhoneDirection(direction);
      goTo(slideIndex);
    }
  }, [goTo, phoneIndex, phoneSlides, slides]);

  // A phone selection only needs the local jar poster while the GLB starts.
  // The wider layout also waits for the full background and photo to decode.
  const upcomingIndex = requested ?? (phoneMode ? index : nextHeroIndex(index, slides.length));
  const upcoming = slides[upcomingIndex];
  const upcomingPoster = phoneMode && upcoming ? phonePosterUrl(upcoming) : upcoming?.heroPoster.url;
  useEffect(() => {
    if (requested === null || !upcoming || !upcomingPoster || !readyImages.includes(upcomingPoster)
      || (!phoneMode && !readyImages.includes(upcoming.heroBackground.url))) return;
    if (phoneMode) {
      const timer = window.setTimeout(() => {
        setSelected(upcomingIndex);
        setRequested(null);
        setRevision((rev) => rev + 1);
      }, transitioning ? 180 : 0);
      return () => window.clearTimeout(timer);
    }
    const frame = requestAnimationFrame(() => {
      const retainedPoster = posterImages.current.get(upcoming.heroEntryId);
      setMediaTransition(animateMedia && product ? {
        outgoing: product, incomingId: upcoming.heroEntryId, token: revision + 1,
        // A quick return may reuse the still-mounted outgoing decoded image,
        // which will not dispatch another load event.
        posterReady: Boolean(retainedPoster?.complete && retainedPoster.naturalWidth), backgroundReady: false,
      } : null);
      setSelected(upcomingIndex);
      setRequested(null);
      setRevision((rev) => rev + 1);
    });
    return () => cancelAnimationFrame(frame);
  }, [requested, upcoming, upcomingIndex, upcomingPoster, readyImages, animateMedia, product, revision, phoneMode, transitioning]);

  const handlePosterClick = () => {
    if (slides.length > 1) {
      goTo(nextHeroIndex(index, slides.length));
    }
  };

  useEffect(() => {
    if (!playing) {
      if (startTimeRef.current > 0) {
        const elapsed = Date.now() - startTimeRef.current;
        remainingTimeRef.current = Math.max(0, remainingTimeRef.current - elapsed);
        startTimeRef.current = 0;
      }
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    const remaining = remainingTimeRef.current > 0 ? remainingTimeRef.current : duration * 1000;
    remainingTimeRef.current = remaining;
    startTimeRef.current = Date.now();

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      startTimeRef.current = 0;
      remainingTimeRef.current = 0;
      goTo(nextHeroIndex(index, slides.length));
    }, remaining) as unknown as number;

    return () => {
      if (startTimeRef.current > 0) {
        const elapsed = Date.now() - startTimeRef.current;
        remainingTimeRef.current = Math.max(0, remainingTimeRef.current - elapsed);
        startTimeRef.current = 0;
      }
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [playing, duration, slides.length, index, revision, goTo]);

  if (!product || !heroModel) return null;

  const { theme, firstLine, productLine, tagline, description } = getHeroPresentation(product);
  const defaultVariant = getDefaultVariant(product);
  const ticketPrice = defaultVariant?.pricePaise ?? product.pricePaise;
  const ticketCurrency = defaultVariant?.currencyCode || product.currencyCode || "INR";
  const ticketName = botanicalName(product);
  const animation = phoneMode || !mediaReady || !visited || !moving ? "none" : settings.transition;
  const phoneChanging = phoneMode && requested !== null && Boolean(upcomingPoster && readyImages.includes(upcomingPoster));
  const heroTransitionDuration = mediaDuration;

  return (
    // The scroll handoff owns this scene's visibility. A generic section reveal
    // would move its sticky surface and fade out the background during arrival.
    <section id="previous-hero" data-previous-hero data-reveal-ignore ref={root} className={styles.hero} aria-label="Featured botanical rituals" aria-roledescription="carousel"
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={(event) => {
        setFocused(!compactViewport || event.target.matches(":focus-visible") || Boolean(event.target.closest("details")));
      }}
      onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
      data-theme={theme.key}
      data-botanical={botanical?.image}
      data-phone-motion={phoneMode ? transitioning ? "on" : "off" : undefined}
      data-phone-swap={(phoneMode && revision > 0) || undefined}
      data-phone-exit={phoneChanging || undefined}
      data-media-ready={mediaReady}
      data-media-transition={activeTransition ? transitionReady ? "running" : "preparing" : "idle"}
      data-transition={animation}
      data-hovered={hovered ? "true" : undefined}
      style={{
        "--phone-offset": phoneMode ? `${phoneDirection * 10}px` : undefined,
        "--hero-heading": theme.heading,
        "--hero-body": theme.body,
        "--hero-accent": theme.accent,
        "--hero-button-bg": theme.buttonBackground,
        "--hero-button-text": theme.buttonText,
        "--hero-surface": theme.surface,
        "--hero-soft": product.accentSoft,
        "--hero-media-duration": `${mediaDuration}ms`,
        "--hero-content-duration": `${Math.max(650, Math.min(2340, 1300 * motionSettings.duration))}ms`,
      } as CSSProperties}>
      <div className={styles.landing} data-hero-landing>
      <div className={styles.background} data-transition={animation} aria-hidden="true">
        {!phoneMode && mediaLayers.map((slide) => <div key={slide.heroEntryId} className={styles.mediaLayer} style={{ backgroundColor: getHeroPresentation(slide).theme.surface }}
          data-layer={activeTransition ? slide.heroEntryId === product.heroEntryId ? "incoming" : "outgoing" : "current"}
          data-active={transitionReady} data-transition={animation}>
          <Image data-background-image={slide.heroEntryId}
            src={slide.heroBackground.url} alt="" fill sizes="(max-width: 900px) 300vh, 100vw" loading="eager" className={styles.backgroundImage}
            onLoad={() => markReady(slide.heroBackground.url)} />
          <canvas data-background-id={slide.heroEntryId} className={styles.mobileBackground} />
        </div>)}
        {visited && mediaReady && effectsReady && !compactViewport && finePointer && slides.length > 1 && transitioning && webgl && (
          <SheryBackground
            images={heroBackgrounds}
            config={defaultSheryBackgroundConfig}
            selected={index}
            active={inView && pageVisible}
            duration={heroTransitionDuration}
            fit="cover"
            className={styles.heroSheryBackground}
          />
        )}
      </div>
      <div className={styles.layout} role="group" aria-roledescription="slide" aria-label={`${phoneMode ? phoneIndex + 1 : index + 1} of ${phoneMode ? phoneSlides.length : slides.length}: ${product.name}`}>
        <div className={styles.copy} data-transition={animation}>
          <Link
            href={`/shop/${product.slug}`}
            className={styles.ticket}
            data-ticket
            data-entered={visited}
            data-phone-step="ticket"
            aria-label={`View ${product.name}${product.size ? `, ${product.size}` : ""}, ${formatCurrency(ticketPrice, ticketCurrency)}`}
            onClick={(event) => {
              if (swipeOrigin.current) { event.preventDefault(); return; }
              if (product.id) track("select_item", { item_id: product.id });
            }}
            onTouchStart={({ touches }) => {
              swipeOrigin.current = touches.length === 1 && phoneSlides.length > 1
                ? { x: touches[0].clientX, y: touches[0].clientY } : null;
            }}
            onTouchCancel={() => { swipeOrigin.current = null; }}
            onTouchEnd={(event) => {
              const start = swipeOrigin.current;
              swipeOrigin.current = null;
              if (!start || !event.changedTouches.length) return;
              const dx = event.changedTouches[0].clientX - start.x;
              const dy = event.changedTouches[0].clientY - start.y;
              if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                event.preventDefault();
                const direction = dx < 0 ? 1 : -1;
                goToPhoneStamp(nextHeroIndex(phoneIndex, phoneSlides.length, direction), direction);
              }
            }}
          >
            <div className={styles.ticketCopy} key={`name-${product.heroEntryId}`}>
              <h2 className={styles.ticketTitle} data-length={ticketName.length > 13 ? "long" : ticketName.length > 11 ? "medium" : "short"}>{ticketName}</h2>
              <p className={styles.ticketWeight}>{product.size || "Size not listed"}</p>
            </div>
            <span className={styles.ticketDivider} aria-hidden="true" />
            <strong className={styles.ticketPriceLabel} key={`price-${product.heroEntryId}`}>{formatCurrency(ticketPrice, ticketCurrency)}</strong>
            <div className={styles.ticketArtwork} key={`art-${product.heroEntryId}`}>
              {botanical && <Image src={`/images/specimen-collection/phone-${botanical.image}-engraving.svg`}
                alt="" fill sizes="(max-width: 599px) 20vw, 0px"
                loading="lazy" loadingPlaceholder="none" className={styles.ticketBotanical} />}
            </div>
          </Link>
          <div className={styles.classicCopy} key={`copy-${product.heroEntryId}`}>
          <p className={styles.introEyebrow}>{product.hero?.eyebrow || "NATUREMIST · AYURVEDIC BOTANICALS"}</p>
          <h2 id="previous-hero-title">
            <span className={styles.headlineLine}><span className={styles.headlineText}>{firstLine}</span></span>
            <span className={`${styles.headlineLine} ${styles.productHeadline}`} data-long-name={productLine.length > 8}>
              <span className={styles.headlineText}>{productLine}</span>
            </span>
          </h2>
          <p className={styles.tagline}><em className={styles.headlineText}>{tagline}</em></p>
          {description && <p className={styles.description}>{description}</p>}
          </div>
        </div>
        <div className={styles.scene} data-transition={animation}>
          <div className={styles.orbit} aria-hidden="true" />
          <div
            className={styles.poster}
            role={slides.length > 1 ? "button" : undefined}
            tabIndex={slides.length > 1 ? 0 : undefined}
            aria-label={slides.length > 1 ? `Next botanical ritual: ${slides[nextHeroIndex(index, slides.length)].name}` : undefined}
            onClick={handlePosterClick}
            onKeyDown={(event) => {
              if (slides.length > 1 && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                handlePosterClick();
              }
            }}
          >
            <div className={styles.posterMotion}>
              {!phoneMode && mediaLayers.map((slide) => <div key={slide.heroEntryId} className={styles.mediaLayer}
                data-layer={activeTransition ? slide.heroEntryId === product.heroEntryId ? "incoming" : "outgoing" : "current"}
                data-active={transitionReady} data-transition={animation} aria-hidden={slide.heroEntryId !== product.heroEntryId ? true : undefined}>
                <Image data-poster-id={slide.heroEntryId}
                src={slide.heroPoster.url} alt={slide.heroEntryId === product.heroEntryId ? slide.heroPoster.altText || `${slide.name} botanical ritual` : ""} fill
                sizes="(max-width: 900px) 46vw, (max-width: 1100px) 34vw, 38vw"
                preload={index === 0 && revision === 0}
                loading={index === 0 && revision === 0 ? undefined : "eager"}
                fetchPriority={index === 0 && revision === 0 ? undefined : "high"} className={styles.posterImage}
                fallbackSrc={slide.featuredImage?.url} onLoad={() => {
                  markReady(slide.heroPoster.url);
                  if (activeTransition) markLayerReady(slide.heroEntryId, activeTransition.token, "posterReady");
                }} />
              </div>)}
              {visited && mediaReady && effectsReady && !compactViewport && slides.length > 1 && transitioning && posterCursor && webgl && (
                <SheryPoster
                  key={heroPosters.map((image) => image.url).join("|")}
                  images={heroPosters}
                  config={heroPosterGooeyConfig}
                  selected={index}
                  active={inView && pageVisible}
                  cursor={posterCursor}
                  duration={heroTransitionDuration}
                  className={styles.heroPosterEffect}
                  onSelect={goTo}
                />
              )}
            </div>

            {slides.length > 1 && (
              <span className={styles.posterBadge} aria-hidden="true">
                <span>Next ritual</span>
                <span className={styles.posterBadgeArrow}>→</span>
              </span>
            )}
          </div>
          <div className={styles.sceneFooter}>
            <Link
              key={`caption-${product.heroEntryId}`}
              href={`/shop/${product.slug}`}
              onClick={() => { if (product.id) track("select_item", { item_id: product.id }); }}
              className={styles.caption}
              data-transition={animation}
            >
              <span className={styles.captionCopy}>
                <strong>{product.hero?.badgeText || product.name}</strong>
                <span>{product.hero?.badgeSubtitle || product.subtitle}</span>
              </span>
              <span className={styles.captionArrow} aria-hidden="true">↗</span>
            </Link>
            <a className={styles.scrollLink} href="#featured-ritual" aria-label={`Explore ${product.name}`}><span aria-hidden="true">↓</span></a>
          </div>
        </div>
        <div className={styles.purchase} key={`purchase-${product.heroEntryId}`} data-transition={animation} data-phone-step="bag">
          <HeroPurchase slug={product.slug} name={product.name} pricePaise={product.pricePaise}
            compareAtPricePaise={product.compareAtPricePaise} size={product.size}
            currencyCode={product.currencyCode} cursorMotion={posterCursor && moving} presentation="responsive" />
        </div>
        <aside className={styles.featured} id="featured-ritual" aria-labelledby="featured-ritual-heading">
          <div className={styles.featuredHeader} aria-label="Hero slideshow controls">
            <button type="button" className={styles.arrow} disabled={slides.length < 2} onClick={() => goTo(nextHeroIndex(index, slides.length, -1))} aria-label="Previous featured product">←</button>
            <p id="featured-ritual-heading">Featured botanical ritual</p>
            <button type="button" className={styles.arrow} disabled={slides.length < 2} onClick={() => goTo(nextHeroIndex(index, slides.length))} aria-label="Next featured product">→</button>
          </div>
          <div
            ref={modelContainerRef}
            className={styles.model}
            data-phone-step="jar"
            data-phone-mode={phoneMode}
            data-requesting={phoneMode && requested !== null}
            data-product={product.heroEntryId}
            data-transition={animation}
            onPointerEnter={(event) => { if (event.pointerType === "mouse") setModelHovered(true); }}
            onPointerLeave={() => setModelHovered(false)}
            onPointerDown={start3DInteraction}
            onMouseDown={start3DInteraction}
            onTouchStart={start3DInteraction}
          >
            <ProductModel model={{ ...heroModel, altText: heroModel.altText || `${product.name} in 3D` }}
              settings={settings} presentation="showcase" paused={paused || !inView}
              cameraDistancePercent={phoneMode ? 80 : 95} shadowIntensity={phoneMode ? 0 : undefined} eager
              // On phones the short opening story puts this model near the
              // viewport immediately. Wait for the reveal before decoding its
              // large textures so jar swiping keeps the main thread available.
              enabled={!compactViewport || (inView && pageVisible)}
              preload={(compactViewport ? inView : nearHero) && pageVisible}
              poster={phoneMode && botanical ? {
                ...product.heroPoster,
                url: phonePosterUrl(product),
                altText: `${ticketName} product jar with its original label`,
              } : phoneMode ? product.heroPoster : product.featuredImage || product.heroPoster}
              loadingPlaceholder={!compactViewport && !phoneMode ? (
                <ModelSvgLoader
                  name={ticketName}
                  botanicalImage={botanical?.image}
                  animated={moving}
                />
              ) : undefined}
              onLoadingChange={handleModelLoading} />
          </div>
          <div className={styles.productDetails} key={`details-${product.heroEntryId}`} data-transition={animation}>
            <p className={styles.eyebrow}>{product.hero?.eyebrow || "Botanical care"}</p>
            <h3 className={styles.productName}><Link href={`/shop/${product.slug}`} onClick={() => { if (product.id) track("select_item", { item_id: product.id }); }}>{product.name}</Link></h3>
            <div className={styles.disclosures}>
              {(description || product.benefits.length > 0) && <details name="hero-product-details" data-phone-step="benefits">
                <summary>
                  <svg className={styles.detailIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5.4 18.4C.5 3.4 17.9 6 22 1.7c-.9 6.6-1.6 20.1-16.6 16.7ZM1.5 22.4C7 15 12 12 17 8.2M8.3 15l-.2-3.3M10.6 13.4l3.1.2"/>
                  </svg>
                  <span className={styles.detailTitle}>Why you’ll love it</span>
                  <span className={styles.accordionIcon} aria-hidden="true" />
                </summary>
                <div className={styles.disclosureBody}>
                  {description && <p>{description}</p>}
                  {product.benefits.length > 0 && <ul>{product.benefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>}
                </div>
              </details>}
              {product.howTo.length > 0 && <details name="hero-product-details" data-phone-step="preparation">
                <summary>
                  <svg className={styles.detailIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M1.5 10.5h21c-.5 4.7-2.9 7.4-6.2 8.8l1.7 2.5H6l1.7-2.5C4 17.8 2 15 1.5 10.5ZM2 10.5C2 9 8 9 13 9m6-.1c1.8.1 3 .5 3.4 1.2M12 10.5 19.4 2a1.8 1.8 0 0 1 2.7 2.4l-6.6 6.1M4.7 14.5l1.2 1.8"/>
                  </svg>
                  <span className={styles.detailTitle}>How to prepare</span>
                  <span className={styles.accordionIcon} aria-hidden="true" />
                </summary>
                <div className={styles.disclosureBody}>
                  <ol>{product.howTo.map((step) => <li key={step}>{step}</li>)}</ol>
                </div>
              </details>}
              {(product.ingredient || product.formulation) && <details name="hero-product-details" data-phone-step="ingredients" open={!compactViewport}>
                <summary>
                  <svg className={styles.detailIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 23C9 13 14 9 19 4M15 8c.3-4.9 4-6 8-7-1.4 4.8-4.4 6.6-8 7ZM11 12C6.7 9 9 5 10.1 3.2c2.1 3 2.7 5.2.9 8.8Zm-5 6.2C1 16 .8 13 1.6 10c3.1 2.1 4.6 3.1 4.4 8.2Zm1.8-.2c4.6-2.1 7.5.2 9.7 2.2-4.6 1.2-7.4.8-9.7-2.2Zm5-5.5c2-3.8 6.4-3.2 9.5-2.6-2.8 3-6 4-9.5 2.6Z"/>
                  </svg>
                  <span className={styles.detailTitle}>Ingredient clarity</span>
                  <span className={styles.accordionIcon} aria-hidden="true" />
                </summary>
                <div className={styles.disclosureBody}>
                  {product.ingredient && <p>{product.ingredient}</p>}
                  {product.formulation && <p className={styles.formulation}><span>Formulation: </span>{product.formulation}</p>}
                </div>
              </details>}
            </div>
          </div>
          {slides.length > 1 && (
            <div className={styles.navigation} data-phone-step="stamps" aria-label="Choose or pause a featured product">
              <div
                className={styles.stampSelector}
                aria-label="Choose a botanical ritual"
                onKeyDown={(event) => {
                  if (phoneSlides.length < 2) return;
                  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                    event.preventDefault();
                    const direction = event.key === "ArrowRight" ? 1 : -1;
                    goToPhoneStamp(nextHeroIndex(phoneIndex, phoneSlides.length, direction), direction);
                  }
                }}
              >
                <button type="button" className={styles.stampArrow} disabled={phoneSlides.length < 2}
                  onClick={() => goToPhoneStamp(nextHeroIndex(phoneIndex, phoneSlides.length, -1), -1)}
                  aria-label="Previous botanical">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15.5 4-8 8 8 8" /></svg>
                </button>
                <div ref={stampsTrackRef} className={styles.stampsTrack} role="group" aria-label="Botanical product stamps"
                  onTouchStart={({ currentTarget, touches }) => {
                    // Narrow phones use native scrolling to reach offscreen stamps.
                    swipeOrigin.current = touches.length === 1 && currentTarget.scrollWidth <= currentTarget.clientWidth
                      ? { x: touches[0].clientX, y: touches[0].clientY } : null;
                  }}
                  onTouchCancel={() => { swipeOrigin.current = null; }}
                  onTouchEnd={({ changedTouches }) => {
                    const start = swipeOrigin.current;
                    swipeOrigin.current = null;
                    if (!start) return;
                    const dx = changedTouches[0].clientX - start.x;
                    const dy = changedTouches[0].clientY - start.y;
                    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                      const direction = dx < 0 ? 1 : -1;
                      goToPhoneStamp(nextHeroIndex(phoneIndex, phoneSlides.length, direction), direction);
                    }
                  }}>
                  {phoneSlides.map((slide, stampIndex) => {
                    const profile = getBotanicalProfile(slide);
                    if (!profile) return null;
                    return <button key={slide.heroEntryId} type="button" className={styles.stampCard}
                      data-stamp-id={slide.heroEntryId} data-botanical={profile.image} aria-pressed={slide.heroEntryId === product.heroEntryId}
                      style={{ "--stamp-delay": `${stampIndex * 38}ms` } as CSSProperties}
                      aria-label={`Show ${botanicalName(slide)}`} onClick={() => goToPhoneStamp(stampIndex)}>
                      <span className={styles.stampSheen} aria-hidden="true" />
                      <span className={styles.stampArtwork}>
                        <Image src={`/images/specimen-collection/${profile.image}.webp`} alt="" fill
                          sizes="(max-width: 599px) 20vw, 0px" quality={84} loading="lazy"
                          loadingPlaceholder="none" className={styles.stampBotanical} />
                      </span>
                      <span className={styles.stampName}>{profile.name}</span>
                      <span className={styles.stampDot} aria-hidden="true" />
                    </button>;
                  })}
                </div>
                <button type="button" className={styles.stampArrow} disabled={phoneSlides.length < 2}
                  onClick={() => goToPhoneStamp(nextHeroIndex(phoneIndex, phoneSlides.length), 1)}
                  aria-label="Next botanical">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m8.5 4 8 8-8 8" /></svg>
                </button>
              </div>
              <p className={styles.stampCounter} aria-live="polite" aria-atomic="true">
                <span className={styles.stampCounterRule} aria-hidden="true" />
                <span className={styles.stampCounterValue} key={phoneIndex}>
                  {String(phoneIndex + 1).padStart(2, "0")} / {String(phoneSlides.length).padStart(2, "0")}
                </span>
                <span className={styles.stampCounterRule} aria-hidden="true" />
              </p>
              <div className={styles.dots} role="group" aria-label="Choose a featured product">
                {slides.map((slide, slideIndex) => (
                  <button key={slide.heroEntryId} type="button" aria-label={`Show ${slide.name}`} aria-pressed={index === slideIndex} onClick={() => goTo(slideIndex)}>
                    <span className={styles.dot} />
                  </button>
                ))}
              </div>
              {settings.autoplay && moving && <button className={styles.pause} type="button" onClick={() => setPaused((value) => !value)} aria-pressed={paused} aria-label={paused ? "Resume slideshow" : "Pause slideshow"} title={paused ? "Resume slideshow" : "Pause slideshow"}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  {paused ? <path d="M5 3.5 12 8l-7 4.5z" /> : <path d="M5 4h2v8H5zm4 0h2v8H9z" />}
                </svg>
              </button>}
              <span className={styles.count}>{String(index + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}</span>
            </div>
          )}
        </aside>
      </div>
      {upcoming && upcomingPoster && upcomingIndex !== index && (requested !== null || (posterReady && inView && pageVisible)) && (
        <div className={styles.preload} aria-hidden="true">
          <Image data-poster-id={upcoming.heroEntryId} src={upcomingPoster} fallbackSrc={upcoming.featuredImage?.url} alt="" fill
            sizes={phoneMode ? "94vw" : "(max-width: 900px) 46vw, (max-width: 1100px) 34vw, 38vw"} loading="eager" fetchPriority={phoneMode ? "high" : "low"}
            onLoad={() => markReady(upcomingPoster)} />
          {!phoneMode && <Image src={upcoming.heroBackground.url} alt="" fill sizes="(max-width: 900px) 300vh, 100vw" loading="eager" fetchPriority="low"
            onLoad={() => markReady(upcoming.heroBackground.url)} />}
          {!phoneMode && upcoming.featuredImage?.url && upcoming.featuredImage.url !== upcoming.heroPoster.url && (
            <Image src={upcoming.featuredImage.url} alt="" fill sizes="(max-width: 600px) 94vw, (max-width: 640px) 560px, (max-width: 800px) calc(55vw - 29px), (max-width: 900px) 412px, 32vw" loading="eager" fetchPriority="low" />
          )}
        </div>
      )}
      {showProgress && (
        <div
          key={`progress-${product.slug}-${revision}`}
          className={styles.progress}
          style={{
            animationDuration: `${duration}s`,
            animationPlayState: playing ? "running" : "paused",
          }}
          aria-hidden="true"
        />
      )}
      <span className="sr-only" aria-live={playing ? "off" : "polite"} aria-atomic="true">{product.name}, featured product {index + 1} of {slides.length}</span>
      </div>
    </section>
  );
}
