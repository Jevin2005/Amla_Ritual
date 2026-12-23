"use client";

import { useEffect, useRef, useState } from "react";
import { formatCurrency, getDefaultVariant, calculateDiscountPercent, calculateSavingsPaise } from "@/domain/catalog/products";
import { useStore } from "@/features/store/store-provider";
import { MagneticLink } from "@/shared/ui/magnetic-link";
import styles from "./hero-purchase.module.css";

type HeroPurchaseProps = {
  slug: string;
  name: string;
  pricePaise?: number | null;
  compareAtPricePaise?: number | null;
  size?: string;
  currencyCode?: string;
  cursorMotion?: boolean;
  presentation?: "standard" | "responsive";
};

export function HeroPurchase({
  slug,
  name,
  pricePaise,
  compareAtPricePaise,
  size,
  currencyCode: suppliedCurrencyCode,
  cursorMotion = true,
  presentation = "standard",
}: HeroPurchaseProps) {
  const {
    products,
    cart,
    cartError,
    addToCart,
    isWishlisted,
    toggleWishlist,
    isCartBusy,
  } = useStore();
  const [added, setAdded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState("");
  const resetTimer = useRef<number | null>(null);
  const addingRef = useRef(false);
  const wished = isWishlisted(slug);
  const product = products.find((item) => item.slug === slug);
  const variant = product ? getDefaultVariant(product) : null;
  const currentPricePaise =
    variant?.pricePaise ?? product?.pricePaise ?? pricePaise;
  const currentCompareAtPaise =
    variant?.compareAtPricePaise ?? product?.compareAtPricePaise ?? compareAtPricePaise ?? null;
  const hasPrice = typeof currentPricePaise === "number" &&
    Number.isFinite(currentPricePaise) && currentPricePaise >= 0;
  const discountPercent = calculateDiscountPercent(currentPricePaise, currentCompareAtPaise);
  const savingsPaise = calculateSavingsPaise(currentPricePaise, currentCompareAtPaise);
  const productSize = product?.size?.trim() || size?.trim();
  const currencyCode = variant?.currencyCode || product?.currencyCode || suppliedCurrencyCode || "INR";
  const available =
    variant?.availableForSale ?? product?.availableForSale ?? true;
  const busy = submitting || isCartBusy;

  useEffect(() => {
    return () => {
      if (resetTimer.current) window.clearTimeout(resetTimer.current);
    };
  }, []);

  const add = async () => {
    if (addingRef.current || busy || !available) return;
    addingRef.current = true;
    setAdded(false);
    setLocalError("");
    setSubmitting(true);
    try {
      const currentQuantity = cart
        .filter((item) => variant?.id ? item.variantId === variant.id : item.slug === slug && !item.variantId)
        .reduce((quantity, item) => quantity + item.quantity, 0);
      const nextCart = await addToCart(slug, 1, true, variant?.id, product);
      if (!nextCart) {
        setLocalError(cartError || "Could not add this item to your bag. Please try again.");
        return;
      }
      const confirmedQuantity = nextCart.items
        .filter((item) => variant?.id ? item.variantId === variant.id : item.slug === slug && !item.variantId)
        .reduce((quantity, item) => quantity + item.quantity, 0);
      if (confirmedQuantity <= currentQuantity) {
        setLocalError(cartError || "Could not confirm item in your bag. Please check your bag.");
        return;
      }
      setAdded(true);
      if (resetTimer.current) window.clearTimeout(resetTimer.current);
      resetTimer.current = window.setTimeout(() => setAdded(false), 1800);
    } finally {
      addingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className={`${styles.purchase} ${presentation === "responsive" ? styles.responsivePurchase : ""}`}>
      <div className={styles.priceRow}>
        <div className="flex flex-wrap items-baseline gap-2">
          <span className={hasPrice ? styles.price : styles.weight}>
            {hasPrice
              ? formatCurrency(currentPricePaise, currencyCode)
              : productSize || "See product details"}
          </span>
          {hasPrice && currentCompareAtPaise && currentCompareAtPaise > currentPricePaise ? (
            <>
              <span className={styles.comparePrice}>
                {formatCurrency(currentCompareAtPaise, currencyCode)}
              </span>
              <span className={styles.discount}>
                {discountPercent}% OFF
              </span>
            </>
          ) : null}
        </div>
        {hasPrice && (
          <div className="flex items-center gap-2 w-full text-[0.74rem]">
            {savingsPaise > 0 && (
              <span className={styles.savings}>
                Save {formatCurrency(savingsPaise, currencyCode)}
              </span>
            )}
            {productSize && (
              <small className={styles.tax}>
                {savingsPaise > 0 ? "· " : ""}{productSize}
              </small>
            )}
          </div>
        )}
      </div>
      <div className={styles.actions}>
        <button
          className={styles.add}
          type="button"
          onClick={() => void add()}
          disabled={!available || busy}
          aria-busy={busy}
        >
          {presentation === "responsive" && (
            <svg className={styles.bagIcon} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={added ? "2.1" : "1.55"} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {added
                ? <path d="M5 12.5 9.8 17.3 19.2 7.5" />
                : <path d="M4 7.5h16l1.3 14H2.7l1.3-14Z M8 9V6a4 4 0 0 1 8 0v3" />}
            </svg>
          )}
          {presentation === "responsive" ? <>
            <span className={styles.standardLabel}>{busy ? "Updating…" : !available ? "Sold out" : added ? "Added" : "Add to bag"}<span aria-hidden="true">{added ? "✓" : "→"}</span></span>
            <span className={styles.ticketLabel}>{busy ? "Adding…" : !available ? "Sold out" : added ? "Added" : "Add to bag"}</span>
            <span className={styles.ticketPrice}>{hasPrice ? formatCurrency(currentPricePaise, currencyCode) : "View details"}</span>
          </> : <>{busy ? "Updating…" : !available ? "Sold out" : added ? "Added" : "Add to bag"}<span aria-hidden="true">{added ? "✓" : "→"}</span></>}
        </button>
        <button
          className={styles.wishlist}
          data-saved={wished}
          type="button"
          aria-label={
            wished ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`
          }
          aria-pressed={wished}
          onClick={() => toggleWishlist(slug)}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
          </svg>
        </button>
      </div>
      {localError && (
        <p className={styles.error} role="alert">
          {localError}
        </p>
      )}
      <MagneticLink
        className={styles.explore}
        href="#featured-ritual"
        motionEnabled={cursorMotion}
      >
        Explore the ritual{" "}
        <span
          aria-hidden="true"
        >
          ↗
        </span>
      </MagneticLink>
    </div>
  );
}
