"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getPlayableVideoMedia,
  type CustomerReview,
  type VideoReview,
} from "@/domain/reviews/custom-reviews";
import { ReviewCard } from "@/features/reviews/review-card";
import { VideoReviewModal } from "@/features/reviews/video-review-modal";
import { useStore } from "@/features/store/store-provider";
import styles from "./video-reviews-section.module.css";

type ReelItem =
  | { kind: "video"; id: string; video: VideoReview }
  | {
      kind: "spotlight";
      id: string;
      slug: string;
      name: string;
      image: string;
      alt: string;
      tag: string;
    };

function selectBestHomeVideos(
  videos: readonly VideoReview[],
  limit = 12,
): VideoReview[] {
  const sorted = [...videos].sort((a, b) => {
    if (a.featuredOnHome && !b.featuredOnHome) return -1;
    if (!a.featuredOnHome && b.featuredOnHome) return 1;
    return 0;
  });

  return sorted.filter((v) => v.featuredOnHome !== false).slice(0, limit);
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function cardTransform(offset: number) {
  const abs = Math.abs(offset);
  const sign = offset === 0 ? 0 : offset > 0 ? 1 : -1;
  const clamped = Math.min(abs, 3);
  // Pure horizontal 3D perspective coverflow: cards stay level and flow left-to-right.
  const translateX = sign * (abs <= 1 ? abs * 62 : 62 + (clamped - 1) * 44);
  const translateZ = -clamped * 110;
  const rotateY = -sign * Math.min(34, abs * 22);
  const scale = Math.max(0.66, 1 - clamped * 0.15);
  const opacity = abs > 2.45 ? 0 : Math.max(0.28, 1 - clamped * 0.3);
  const blur = abs < 0.2 ? 0 : Math.min(2.6, (abs - 0.15) * 1.15);
  const zIndex = Math.round(40 - abs * 10);

  return {
    transform: `translate3d(${translateX.toFixed(2)}%, 0, ${translateZ.toFixed(1)}px) rotateY(${rotateY.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
    opacity: Number(opacity.toFixed(3)),
    filter: blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "none",
    zIndex,
    pointerEvents: (abs <= 1.85 ? "auto" : "none") as "auto" | "none",
  };
}

function useReviewCarousel(ref: React.RefObject<HTMLDivElement | null>, itemCount: number) {
  const [state, setState] = useState({
    hasOverflow: false,
    canPrevious: false,
    canNext: false,
  });

  const update = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    const maximum = Math.max(0, element.scrollWidth - element.clientWidth);
    const next = {
      hasOverflow: maximum > 4,
      canPrevious: element.scrollLeft > 4,
      canNext: element.scrollLeft < maximum - 4,
    };
    setState((prev) =>
      prev.hasOverflow === next.hasOverflow &&
      prev.canPrevious === next.canPrevious &&
      prev.canNext === next.canNext
        ? prev
        : next,
    );
  }, [ref]);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let frame = 0;
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; update(); });
    };
    schedule();
    element.addEventListener("scroll", schedule, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    observer?.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener("scroll", schedule);
      observer?.disconnect();
    };
  }, [itemCount, ref, update]);

  const move = useCallback((direction: 1 | -1) => {
    const element = ref.current;
    if (!element) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollBy({
      left: direction * Math.max(300, element.clientWidth * 0.8),
      behavior: reduced ? "instant" : "smooth",
    });
  }, [ref]);

  return { state, move };
}

function WingReviewCard({
  review,
  fallbackLabel,
}: {
  review: CustomerReview;
  fallbackLabel: string;
}) {
  const stars = "★".repeat(Math.max(1, Math.min(5, Math.round(review.rating || 5))));
  return (
    <article key={review.id} className={styles.sideReviewCard}>
      <div className={styles.sideReviewTop}>
        <span className={styles.sideStars} aria-label={`${review.rating || 5} out of 5 stars`}>
          {stars}
        </span>
        <span className={styles.sideBadge}>
          {review.verified ? "Verified" : "Customer"}
        </span>
      </div>
      <p className={styles.sideQuote}>&ldquo;{review.quote}&rdquo;</p>
      <div className={styles.sideAuthorRow}>
        <span className={styles.sideAuthor}>{review.author}</span>
        <span className={styles.sideProduct}>{review.productName || fallbackLabel}</span>
      </div>
    </article>
  );
}

export function VideoReviewsSection({ featuredReviews = [] }: { featuredReviews?: CustomerReview[] } = {}) {
  const stickyRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const reviewRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const targetRef = useRef(0);
  const animFrameRef = useRef(0);
  const dragRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    startProgress: number;
    dragging: boolean;
  } | null>(null);
  const suppressClickRef = useRef(0);
  const [activeVideo, setActiveVideo] = useState<VideoReview | null>(null);
  const [progress, setProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [reviewStep, setReviewStep] = useState<{ key: string; offset: number }>({ key: "", offset: 0 });
  const [mounted, setMounted] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const { content, products } = useStore();
  const [localAllReviews, setLocalAllReviews] = useState<CustomerReview[]>([]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setMounted(true);
      setReducedMotion(mq.matches);
    };
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = JSON.parse(localStorage.getItem("naturemist_all_reviews") || "[]");
      if (Array.isArray(saved) && saved.length > 0) {
        queueMicrotask(() => setLocalAllReviews(saved));
      }
    } catch {
      // ignore
    }
  }, []);

  const mergedReviews = useMemo(() => {
    const existingIds = new Set(content.customerReviews.map((r) => r.id));
    const uniqueLocal = localAllReviews.filter((r) => !existingIds.has(r.id));
    return [...uniqueLocal, ...content.customerReviews];
  }, [content.customerReviews, localAllReviews]);

  const customerVideos = useMemo(() => {
    const list: VideoReview[] = [...content.videoReviews];
    mergedReviews.forEach((review: CustomerReview) => {
      if (review.video) {
        list.push({
          id: `rev-video-${review.id}`,
          creator: review.author,
          title: review.video.title || `${review.productName || "Botanical"} Video Story`,
          duration: review.video.duration || "0:45",
          image: review.video.poster || review.photos?.[0] || "/images/product-placeholder.svg",
          videoUrl: review.video.url,
          productTag: (review.productName || "BOTANICAL").toUpperCase(),
          productSlug: review.productSlug,
          testimonial: review.quote,
          featuredOnHome: true,
        });
      }
    });
    return list;
  }, [content.videoReviews, mergedReviews]);

  const videos = useMemo(() => selectBestHomeVideos(customerVideos, 12), [customerVideos]);
  const reviews = useMemo(
    () => featuredReviews.filter((review) =>
      review.verified && review.verificationSource === "judgeme" && review.featuredOnHome === true,
    ).slice(0, 12),
    [featuredReviews],
  );

  // Build the ordered horizontal 3D reel: all real customer videos first,
  // paired honestly with published botanical product guides if fewer than 5 videos exist.
  const reelItems = useMemo<ReelItem[]>(() => {
    const items: ReelItem[] = videos.map((video) => ({
      kind: "video",
      id: video.id,
      video,
    }));
    if (items.length < 5) {
      const usedSlugs = new Set(videos.map((v) => v.productSlug).filter(Boolean));
      const fill = products
        .filter((p) => p.slug && !usedSlugs.has(p.slug))
        .slice(0, Math.max(0, 5 - items.length));
      for (const product of fill) {
        items.push({
          kind: "spotlight",
          id: `spotlight-${product.slug}`,
          slug: product.slug,
          name: product.name,
          image: product.featuredImage?.url || "/images/product-placeholder.svg",
          alt: product.featuredImage?.altText || product.name,
          tag: "Botanical guide",
        });
      }
    }
    return items;
  }, [videos, products]);

  const totalItems = reelItems.length;
  const activeIndex = totalItems > 0 ? clamp(Math.round(progress), 0, totalItems - 1) : 0;
  const activeItem = reelItems[activeIndex];
  const activeProductSlug = activeItem?.kind === "video" ? activeItem.video.productSlug : activeItem?.slug;
  const activeProductLabel = activeItem?.kind === "video" ? activeItem.video.productTag : activeItem?.name || "Botanical";

  // Match verified reviews strictly to the highlighted center product first,
  // falling back honestly to all verified reviews when that herb has none yet.
  const activeReviews = useMemo(() => {
    const exact = activeProductSlug
      ? reviews.filter((r) => r.productSlug === activeProductSlug)
      : [];
    return exact.length > 0 ? exact : reviews;
  }, [activeProductSlug, reviews]);

  const isExactMatch = Boolean(activeProductSlug && reviews.some((r) => r.productSlug === activeProductSlug));
  const currentKey = activeProductSlug || String(activeIndex);
  const safeOffset = reviewStep.key === currentKey && activeReviews.length > 0
    ? ((reviewStep.offset % activeReviews.length) + activeReviews.length) % activeReviews.length
    : 0;
  const leftReview = activeReviews[safeOffset];
  const rightReview = activeReviews.length > 1
    ? activeReviews[(safeOffset + 1) % activeReviews.length]
    : undefined;
  const shiftReview = useCallback((delta: number) => {
    if (activeReviews.length <= 1) return;
    setReviewStep((prev) => {
      const base = prev.key === currentKey ? prev.offset : 0;
      return { key: currentKey, offset: (base + delta + activeReviews.length) % activeReviews.length };
    });
  }, [activeReviews.length, currentKey]);

  const reviewCarousel = useReviewCarousel(reviewRef, reviews.length);
  const closeVideo = useCallback(() => setActiveVideo(null), []);

  // Cancel any pending coverflow glide frame on unmount.
  useEffect(() => () => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = 0;
    }
  }, []);

  const stopAnimation = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = 0;
    }
  }, []);

  // Independent coverflow progress: never reads or changes window vertical scroll.
  const setTrackProgress = useCallback((nextProgress: number) => {
    if (totalItems <= 1) return;
    stopAnimation();
    const target = clamp(nextProgress, 0, totalItems - 1);
    progressRef.current = target;
    targetRef.current = target;
    setProgress((prev) => (Math.abs(prev - target) < 0.002 ? prev : target));
  }, [stopAnimation, totalItems]);

  const scrollToIndex = useCallback((index: number) => {
    if (totalItems <= 1) return;
    stopAnimation();
    const target = clamp(Math.round(index), 0, totalItems - 1);
    targetRef.current = target;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || Math.abs(progressRef.current - target) < 0.004) {
      progressRef.current = target;
      setProgress(target);
      return;
    }
    const step = () => {
      const diff = targetRef.current - progressRef.current;
      if (Math.abs(diff) < 0.004) {
        progressRef.current = targetRef.current;
        setProgress(targetRef.current);
        animFrameRef.current = 0;
        return;
      }
      const next = progressRef.current + diff * 0.18;
      progressRef.current = next;
      setProgress(next);
      animFrameRef.current = requestAnimationFrame(step);
    };
    animFrameRef.current = requestAnimationFrame(step);
  }, [stopAnimation, totalItems]);

  // Allow two-finger horizontal trackpad scroll and Shift+wheel to browse the coverflow
  // independently, while normal up/down scrolling moves the page straight past this section.
  useEffect(() => {
    const sticky = stickyRef.current;
    if (!sticky || totalItems <= 1) return;

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      const isShiftScroll = event.shiftKey && event.deltaY !== 0;
      const isHorizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (!isHorizontal && !isShiftScroll) return;
      const rawDelta = isHorizontal ? event.deltaX : event.deltaY;
      const pixels = rawDelta * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerWidth : 1);
      if (pixels === 0) return;
      event.preventDefault();
      setTrackProgress(progressRef.current + pixels / 260);
    };

    sticky.addEventListener("wheel", onWheel, { passive: false });
    return () => sticky.removeEventListener("wheel", onWheel);
  }, [totalItems, setTrackProgress]);

  const handleStagePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (totalItems <= 1 || event.button !== 0 || !event.isPrimary) return;
    stopAnimation();
    dragRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastTime: event.timeStamp,
      velocityX: 0,
      startProgress: progressRef.current,
      dragging: false,
    };
  }, [stopAnimation, totalItems]);

  const handleStagePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.dragging) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        dragRef.current = null;
        return;
      }
      if (Math.abs(dx) <= 6 || Math.abs(dx) <= Math.abs(dy)) return;
      drag.dragging = true;
      setIsDragging(true);
      stageRef.current?.setPointerCapture?.(event.pointerId);
    }
    const dt = Math.max(8, event.timeStamp - drag.lastTime);
    drag.velocityX = (event.clientX - drag.lastX) / dt;
    drag.lastX = event.clientX;
    drag.lastTime = event.timeStamp;
    const stageWidth = stageRef.current?.clientWidth || 320;
    const stepPx = Math.max(165, Math.min(260, stageWidth * 0.6));
    setTrackProgress(drag.startProgress - dx / stepPx);
  }, [setTrackProgress]);

  const handleStagePointerEnd = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.dragging) {
      try {
        stageRef.current?.releasePointerCapture?.(event.pointerId);
      } catch {
        // ignore if capture was already released
      }
      suppressClickRef.current = event.timeStamp + 350;
      const current = progressRef.current;
      const startRounded = Math.round(drag.startProgress);
      let target = Math.round(current);
      if (event.type !== "pointercancel" && Math.abs(drag.velocityX) > 0.35) {
        target = drag.velocityX < 0 ? Math.ceil(current) : Math.floor(current);
      } else if (Math.abs(current - drag.startProgress) > 0.22 && target === startRounded) {
        target = current > drag.startProgress ? startRounded + 1 : startRounded - 1;
      }
      scrollToIndex(target);
      setIsDragging(false);
    }
    dragRef.current = null;
  }, [scrollToIndex]);

  const handleStageClickCapture = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (event.detail > 0 && event.timeStamp < suppressClickRef.current) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, []);

  const handleStageKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (totalItems <= 1) return;
    const current = Math.round(progressRef.current);
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      scrollToIndex(current - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      scrollToIndex(current + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      scrollToIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      scrollToIndex(totalItems - 1);
    }
  }, [scrollToIndex, totalItems]);

  if (totalItems === 0 && reviews.length === 0) return null;

  const progressRatio = totalItems > 1 ? clamp(progress / (totalItems - 1), 0, 1) : 1;

  return (
    <section
      className={styles.section}
      id="community-rituals"
      aria-labelledby="community-reviews-title"
    >
      {totalItems > 0 && (
        <div className={styles.reelScroll}>
          <div ref={stickyRef} className={styles.reelSticky}>
            <div className={styles.reelProgressTrack} aria-hidden="true">
              <div
                className={styles.reelProgressFill}
                style={{ transform: `scaleX(${progressRatio.toFixed(4)})` }}
              />
            </div>

            <header className={styles.sectionHeader}>
              <p className={styles.eyebrowRow}>
                <span className={styles.eyebrowLine} aria-hidden="true" />
                <span>A community in rhythm</span>
                <span className={styles.eyebrowLine} aria-hidden="true" />
              </p>
              <h2 id="community-reviews-title" className={styles.heading}>
                Customer rituals, <em>honestly shared.</em>
              </h2>
            </header>

            {/* Watermarked real NatureMist botanical engravings */}
            <div className={styles.bgEngravingLeft} aria-hidden="true">
              <Image
                src="/images/specimen-collection/phone-amla-engraving.svg"
                alt=""
                fill
                sizes="260px"
                className={styles.bgEngravingImg}
              />
            </div>
            <div className={styles.bgEngravingRight} aria-hidden="true">
              <Image
                src="/images/specimen-collection/phone-hibiscus-engraving.svg"
                alt=""
                fill
                sizes="260px"
                className={styles.bgEngravingImg}
              />
            </div>
            {/* Left Editorial Index Column */}
            <aside className={styles.leftRail} aria-live="polite">
              <div className={styles.leftTop}>
                <span className={styles.railRule} aria-hidden="true" />
                <ul className={styles.microList} aria-hidden="true">
                  <li>Real</li>
                  <li>Rituals</li>
                  <li>Stories</li>
                  <li>Shared</li>
                </ul>
              </div>

              <div className={styles.counterBlock}>
                <p className={styles.counterNumber}>
                  {String(activeIndex + 1).padStart(2, "0")}
                </p>
                <span className={styles.counterRule} aria-hidden="true" />
                <h3 className={styles.activeTitle}>
                  {activeItem?.kind === "video"
                    ? activeItem.video.title
                    : activeItem?.name}
                </h3>
                <p className={styles.activeMeta}>
                  {activeItem?.kind === "video"
                    ? activeItem.video.productTag
                    : "Botanical Guide"}
                </p>
                <p className={styles.activeSub}>
                  {activeItem?.kind === "video"
                    ? activeItem.video.creator
                    : "From the cabinet"}
                </p>
              </div>

              {leftReview && (
                <div className={styles.sideReviewWrap}>
                  <WingReviewCard review={leftReview} fallbackLabel={activeProductLabel} />
                  {activeReviews.length > 1 && (
                    <div className={styles.sideNavRow}>
                      <button
                        type="button"
                        className={styles.sideNavBtn}
                        onClick={() => shiftReview(-1)}
                        aria-label={`Previous ${isExactMatch ? activeProductLabel : "customer"} review`}
                      >
                        &#8592;
                      </button>
                      <span className={styles.sideNavCount}>
                        {safeOffset + 1} / {activeReviews.length}
                      </span>
                      <button
                        type="button"
                        className={styles.sideNavBtn}
                        onClick={() => shiftReview(1)}
                        aria-label={`Next ${isExactMatch ? activeProductLabel : "customer"} review`}
                      >
                        &#8594;
                      </button>
                    </div>
                  )}
                </div>
              )}

              {totalItems > 1 && (
                <div className={styles.reelControls} role="group" aria-label="Video story controls">
                  <button
                    type="button"
                    className={styles.reelBtn}
                    disabled={activeIndex <= 0}
                    onClick={() => scrollToIndex(activeIndex - 1)}
                    aria-label="Previous story"
                  >
                    &#8592;
                  </button>
                  <button
                    type="button"
                    className={styles.reelBtn}
                    disabled={activeIndex >= totalItems - 1}
                    onClick={() => scrollToIndex(activeIndex + 1)}
                    aria-label="Next story"
                  >
                    &#8594;
                  </button>
                </div>
              )}
            </aside>

            {/* Center 3D Horizontal Left-to-Right Coverflow */}
            <div
              id="home-video-stories"
              ref={stageRef}
              className={styles.stage}
              role="region"
              tabIndex={totalItems > 1 ? 0 : undefined}
              data-dragging={isDragging || undefined}
              aria-label="Scrollable 3D customer video stories. Drag, swipe, or use left and right arrow keys to browse."
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerEnd}
              onPointerCancel={handleStagePointerEnd}
              onClickCapture={handleStageClickCapture}
              onDragStart={(event) => event.preventDefault()}
              onKeyDown={handleStageKeyDown}
            >
              {reelItems.map((item, idx) => {
                const offset = idx - progress;
                const isActive = idx === activeIndex;
                const style = cardTransform(offset);

                if (item.kind === "video") {
                  const media = getPlayableVideoMedia(item.video);
                  const isDirectVideo = media?.kind === "video";
                  return (
                    <div
                      key={item.id}
                      className={styles.cardSlot}
                      data-active={isActive}
                      style={style}
                    >
                      <button
                        type="button"
                        className={styles.cardButton}
                        aria-label={`${isDirectVideo ? "Play" : "Open"} ${item.video.title} by ${item.video.creator}`}
                        onClick={() => {
                          if (isActive) setActiveVideo(item.video);
                          else scrollToIndex(idx);
                        }}
                      >
                        <Image
                          src={item.video.image}
                          alt=""
                          fill
                          sizes="(max-width: 900px) 68vw, 300px"
                          className={styles.cardImage}
                          draggable={false}
                        />
                        {mounted && isActive && isDirectVideo && media && !reducedMotion && !activeVideo && (
                          <video
                            className={styles.cardVideo}
                            src={media.url}
                            poster={item.video.image}
                            autoPlay
                            muted
                            loop
                            playsInline
                            preload="metadata"
                            aria-hidden="true"
                          />
                        )}
                        <span className={styles.cardScrim} aria-hidden="true" />
                        <span className={styles.cardTopBadges}>
                          <span className={styles.pill}>{item.video.productTag}</span>
                          <span className={`${styles.pill} ${styles.duration}`}>
                            {mounted && isActive && isDirectVideo && !reducedMotion && !activeVideo && (
                              <span className={styles.liveDot} aria-hidden="true" />
                            )}
                            {item.video.duration}
                          </span>
                        </span>
                        {isActive && !(mounted && isDirectVideo && !reducedMotion && !activeVideo) && (
                          <span className={styles.playWrap}>
                            <span className={styles.playCircle}>
                              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                <path d="M6.5 4.8 19.5 12l-13 7.2V4.8Z" />
                              </svg>
                            </span>
                          </span>
                        )}
                        <span className={styles.cardCaption}>
                          <span className={styles.cardCreator}>{item.video.creator}</span>
                          <strong className={styles.cardTitle}>{item.video.title}</strong>
                          <span className={styles.cardAction}>
                            {isDirectVideo ? "Watch story" : "Read story"} &#8594;
                          </span>
                        </span>
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={item.id}
                    className={styles.cardSlot}
                    data-active={isActive}
                    style={style}
                  >
                    {isActive ? (
                      <Link
                        href={`/shop/${item.slug}`}
                        className={styles.cardButton}
                        aria-label={`Explore ${item.name}`}
                        draggable={false}
                      >
                        <Image
                          src={item.image}
                          alt={item.alt}
                          fill
                          sizes="(max-width: 900px) 84vw, 420px"
                          className={styles.cardImage}
                          draggable={false}
                        />
                        <span className={styles.cardScrim} aria-hidden="true" />
                        <span className={styles.cardTopBadges}>
                          <span className={styles.pill}>{item.tag}</span>
                        </span>
                        <span className={styles.cardCaption}>
                          <span className={styles.cardCreator}>From the cabinet</span>
                          <strong className={styles.cardTitle}>{item.name}</strong>
                          <span className={styles.cardAction}>Explore ritual &#8594;</span>
                        </span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className={styles.cardButton}
                        aria-label={`Focus ${item.name}`}
                        onClick={() => scrollToIndex(idx)}
                      >
                        <Image
                          src={item.image}
                          alt={item.alt}
                          fill
                          sizes="(max-width: 900px) 84vw, 420px"
                          className={styles.cardImage}
                          draggable={false}
                        />
                        <span className={styles.cardScrim} aria-hidden="true" />
                        <span className={styles.cardTopBadges}>
                          <span className={styles.pill}>{item.tag}</span>
                        </span>
                        <span className={styles.cardCaption}>
                          <span className={styles.cardCreator}>From the cabinet</span>
                          <strong className={styles.cardTitle}>{item.name}</strong>
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right Minimal Rail + Second Flanking Review (Desktop) */}
            <aside className={styles.rightRail} aria-hidden={rightReview ? undefined : true}>
              <div className={styles.estBlock}>
                <span>Est.</span>
                <span>2026</span>
                <span className={styles.railRule} />
              </div>

              {rightReview ? (
                <div className={styles.sideReviewWrap} style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                  <WingReviewCard review={rightReview} fallbackLabel={activeProductLabel} />
                </div>
              ) : (
                <div className={styles.verticalNote}>
                  <span className={styles.verticalLine} />
                  <div className={styles.dots}>
                    {reelItems.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        tabIndex={-1}
                        className={styles.dotBtn}
                        aria-current={idx === activeIndex}
                        onClick={() => scrollToIndex(idx)}
                      />
                    ))}
                  </div>
                </div>
              )}

              <ul className={styles.microList} style={{ alignItems: "flex-end" }}>
                <li>Swipe</li>
                <li>Left</li>
                <li>Or</li>
                <li>Right</li>
              </ul>
            </aside>

            {/* Compact Progress Dots (Mobile) */}
            {totalItems > 1 && (
              <div className={styles.mobileDots} aria-label="Story progress">
                {reelItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.dotBtn}
                    aria-current={idx === activeIndex}
                    aria-label={`Go to story ${idx + 1}`}
                    onClick={() => scrollToIndex(idx)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Selected Verified Written Reviews below the reel */}
      {reviews.length > 0 && (
        <div className={styles.reviewsBand}>
          <div className={styles.reviewsHeader}>
            <div>
              <p className="mb-1 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[var(--botanical)]">
                In their words
              </p>
              <h3 className="m-0 [font-family:var(--font-display)] text-[1.6rem] font-normal text-[var(--forest)]">
                Verified customer reviews
              </h3>
            </div>
            <div className="flex items-center gap-2" role="group" aria-label="written reviews carousel controls">
              <button
                type="button"
                onClick={() => reviewCarousel.move(-1)}
                disabled={!reviewCarousel.state.canPrevious}
                className={styles.reelBtn}
                aria-label="Scroll written reviews left"
              >
                &#8592;
              </button>
              <button
                type="button"
                onClick={() => reviewCarousel.move(1)}
                disabled={!reviewCarousel.state.canNext}
                className={styles.reelBtn}
                aria-label="Scroll written reviews right"
              >
                &#8594;
              </button>
            </div>
          </div>

          <div
            id="home-written-reviews"
            ref={reviewRef}
            className="flex items-start gap-5 overflow-x-auto snap-x snap-proximity pb-4 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="region"
            aria-label="Written customer reviews carousel"
          >
            {reviews.map((review) => (
              <div
                key={review.id}
                className="w-[360px] min-w-[300px] shrink-0 snap-start max-[680px]:w-[84vw] max-[680px]:min-w-[260px]"
              >
                <ReviewCard review={review} showProductLink />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={styles.ctaWrap}>
        <Link
          href="/reviews"
          className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[var(--forest)] px-8 py-3.5 text-[0.72rem] font-bold uppercase tracking-[0.14em] text-[#fcfaf2] shadow-[0_8px_22px_rgba(21,59,45,0.18)] transition-[transform,background-color,box-shadow] hover:-translate-y-0.5 hover:bg-[var(--forest-dark)] hover:shadow-[0_12px_28px_rgba(21,59,45,0.24)]"
        >
          See all customer stories &#8594;
        </Link>
      </div>

      <VideoReviewModal video={activeVideo} onClose={closeVideo} />
    </section>
  );
}
