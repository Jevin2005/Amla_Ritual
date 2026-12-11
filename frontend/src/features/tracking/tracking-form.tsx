"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { SupportContactLinks } from "@/shared/ui/support-contact-links";
import { normalizeTrackingReference } from "@/lib/shopify/order-reference";

type Milestone = {
  id: string;
  title: string;
  description: string;
  status: "completed" | "in_progress" | "pending";
  date: string;
};

type CourierTracking = {
  carrier: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
};

type TrackedShipment = {
  id: string;
  shipmentStatus: string | null;
  tracking: CourierTracking[];
};

type TrackedOrder = {
  orderName: string;
  placedAt: string;
  financialStatus: string;
  fulfillmentStatus: string;
  isCancelled: boolean;
  destination: string;
  pinCode: string;
  items: Array<{ name: string; quantity: number; price: string | null }>;
  totalPrice: string;
  currency: string;
  carrier: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  shipments?: TrackedShipment[];
  milestones: Milestone[];
};

function statusLabel(value = ""): string {
  const label = value.toLowerCase().replace(/_/g, " ").trim();
  return label ? `${label[0].toUpperCase()}${label.slice(1)}` : "Status unavailable";
}

type TrackingIconName = "check" | "clock" | "package" | "truck" | "home" | "close" | "mail" | "shield" | "arrow" | "copy" | "alert";

function TrackingIcon({ name, className = "size-5" }: { name: TrackingIconName; className?: string }) {
  const paths: Record<TrackingIconName, string> = {
    check: "m5 12 4 4L19 6",
    clock: "M12 8v4l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    package: "m3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4M12 11v10M7.5 5l9 4v4",
    truck: "M3 6h11v11H3V6Zm11 4h4l3 4v3h-7M8 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm12 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
    home: "m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7",
    close: "m6 6 12 12M6 18 18 6",
    mail: "M3 5h18v14H3V5Zm0 0 9 8 9-8",
    shield: "M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Zm-4 9 3 3 5-6",
    arrow: "M5 12h14m-6-6 6 6-6 6",
    copy: "M9 9h11v12H9V9ZM5 15H3V3h11v2",
    alert: "M12 8v5m0 3v.01M12 3 2 21h20L12 3Z",
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}><path d={paths[name]} /></svg>;
}

function fulfillmentNotice(order: TrackedOrder, hasTracking: boolean): { title: string; description: string; icon: TrackingIconName } {
  if (order.isCancelled) return {
    title: "Order cancelled", description: "Contact us for help.", icon: "close",
  };
  if (order.milestones.some(step => step.id === "delivered" && step.status === "completed")) return {
    title: "Delivered", description: "Your order has arrived.", icon: "check",
  };
  switch (order.fulfillmentStatus?.toLowerCase()) {
    case "fulfilled": return {
      title: "Order fulfilled", description: hasTracking ? "See courier details below." : "Tracking details pending.", icon: "package",
    };
    case "partially_fulfilled": return {
      title: "Partly fulfilled", description: "More items are being prepared.", icon: "package",
    };
    case "on_hold": return {
      title: "On hold", description: "Contact us for an update.", icon: "clock",
    };
    case "scheduled": return {
      title: "Shipment scheduled", description: "Tracking appears once available.", icon: "clock",
    };
    case "unfulfilled":
    case "in_progress":
    case "pending_fulfillment": return {
      title: "Awaiting shipment", description: "Tracking appears when added.", icon: "clock",
    };
    default: return {
      title: "Order updates", description: "Check back for updates.", icon: "package",
    };
  }
}

export function TrackingForm() {
  const searchParams = useSearchParams();
  const initialRef =
    searchParams.get("ref") ||
    searchParams.get("orderId") ||
    searchParams.get("reference") ||
    "";
  const verificationFailed = searchParams.get("authError") === "verification_failed";

  const [reference, setReference] = useState(initialRef);
  const [isLoading, setIsLoading] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authenticationRequired, setAuthenticationRequired] = useState(verificationFailed);
  const [canSwitchAccount, setCanSwitchAccount] = useState(false);
  const [errorMessage, setErrorMessage] = useState(verificationFailed
    ? "Email verification was not completed. Please try again using the email from your order."
    : "");
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null);
  const [copiedWaybill, setCopiedWaybill] = useState<string | null>(null);
  const [copyError, setCopyError] = useState("");
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestNumber = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);
  const signInPending = useRef(false);
  const cancelTracking = useCallback(() => {
    requestNumber.current++;
    activeRequest.current?.abort();
  }, []);

  const handleCopyWaybill = async (waybill: string, key: string) => {
    const currentRequest = requestNumber.current;
    if (copyTimer.current) clearTimeout(copyTimer.current);
    setCopiedWaybill(null);
    setCopyError("");
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(waybill);
      if (currentRequest !== requestNumber.current) return;
      setCopiedWaybill(key);
      copyTimer.current = setTimeout(() => setCopiedWaybill(null), 2500);
    } catch {
      if (currentRequest === requestNumber.current) setCopyError("Unable to copy automatically. Please copy the number.");
    }
  };

  const fetchTracking = useCallback(async (queryRef: string) => {
    const cleanRef = normalizeTrackingReference(queryRef);
    if (!cleanRef) {
      setErrorMessage("Enter a valid order number, such as #9999.");
      return;
    }
    const currentRequest = ++requestNumber.current;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;

    setIsLoading(true);
    setErrorMessage("");
    setTrackedOrder(null);
    setAuthenticationRequired(false);
    setCanSwitchAccount(false);
    setCopiedWaybill(null);
    setCopyError("");

    try {
      const res = await fetch("/api/track-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: cleanRef }),
        cache: "no-store",
        signal: controller.signal,
      });

      const data = await res.json();
      if (currentRequest !== requestNumber.current) return;

      if (res.status === 401 && data.authenticationRequired === true) {
        setAuthenticationRequired(true);
      } else if (!res.ok) {
        if (res.status === 404) setCanSwitchAccount(true);
        setErrorMessage(
          data.error || "Unable to retrieve tracking details at this time.",
        );
      } else if (!data.found) {
        setCanSwitchAccount(true);
        setErrorMessage(data.message || `No order found matching "${cleanRef}".`);
      } else if (data.order) {
        setTrackedOrder(data.order);
        if (typeof data.order.orderName === "string" && normalizeTrackingReference(data.order.orderName)) {
          setReference(data.order.orderName);
        }
      }
    } catch {
      if (controller.signal.aborted || currentRequest !== requestNumber.current) return;
      setErrorMessage(
        "Network error. Please check your connection and try again.",
      );
    } finally {
      if (currentRequest === requestNumber.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    queueMicrotask(() => {
      if (!isMounted) return;
      setReference(initialRef);
      if (verificationFailed) {
        setTrackedOrder(null);
        setAuthenticationRequired(true);
        setErrorMessage("Email verification was not completed. Please try again using the email from your order.");
      } else if (initialRef) {
        void fetchTracking(initialRef);
      }
    });

    return () => {
      isMounted = false;
      cancelTracking();
    };
  }, [initialRef, verificationFailed, fetchTracking, cancelTracking]);

  useEffect(() => {
    const restore = () => { signInPending.current = false; setIsSigningIn(false); };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current); }, []);

  const verifyEmail = async () => {
    if (signInPending.current) return;
    const orderReference = normalizeTrackingReference(reference);
    if (!orderReference) {
      setErrorMessage("Enter a valid order number, such as #9999.");
      return;
    }
    signInPending.current = true;
    setIsSigningIn(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/customer-account/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ returnTo: `/track-order?ref=${encodeURIComponent(orderReference)}` }),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok || typeof data.url !== "string") {
        throw new Error(data.error || "Email verification is temporarily unavailable. Please try again.");
      }
      const destination = new URL(data.url);
      if (destination.protocol !== "https:" || destination.username || destination.password) {
        throw new Error("Email verification is temporarily unavailable. Please try again.");
      }
      window.location.assign(destination.href);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to open email verification. Please try again.");
      signInPending.current = false;
      setIsSigningIn(false);
    }
  };

  const switchCustomerEmail = async () => {
    if (signInPending.current) return;
    signInPending.current = true;
    setIsSigningIn(true);
    setErrorMessage("");
    cancelTracking();
    setTrackedOrder(null);
    try {
      const response = await fetch("/api/customer-account/logout", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}), cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok || data.success !== true || typeof data.customerAccountUrl !== "string") {
        throw new Error(data.error || "Unable to open your Shopify account. Please try again.");
      }
      const destination = new URL(data.customerAccountUrl);
      if (destination.protocol !== "https:" || !destination.hostname.endsWith(".myshopify.com") || destination.username || destination.password || destination.port || destination.pathname !== "/account") {
        throw new Error("Unable to open your Shopify account. Please try again.");
      }
      setAuthenticationRequired(true);
      setCanSwitchAccount(false);
      window.location.assign(destination.href);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to open your Shopify account. Please try again.");
      signInPending.current = false;
      setIsSigningIn(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!reference.trim()) {
      setErrorMessage("Enter your order number, such as #9999.");
      return;
    }
    void fetchTracking(reference);
  };

  const shipments: TrackedShipment[] = trackedOrder?.shipments ?? (trackedOrder?.trackingNumber || trackedOrder?.trackingUrl ? [{
    id: "shipment", shipmentStatus: null,
    tracking: [{ carrier: trackedOrder.carrier, trackingNumber: trackedOrder.trackingNumber, trackingUrl: trackedOrder.trackingUrl }],
  }] : []);
  const hasCourierTracking = shipments.some(shipment => shipment.tracking.some(entry => entry.trackingNumber || entry.trackingUrl));
  const notice = trackedOrder ? fulfillmentNotice(trackedOrder, hasCourierTracking) : null;
  const currentStep = trackedOrder?.milestones.findIndex(step => step.status === "in_progress") ?? -1;

  return (
    <div className="w-full max-w-[560px] self-center flex flex-col gap-6">
      {/* Search Input Box */}
      <form
        className="w-full rounded-3xl bg-[var(--paper)] p-8 shadow-[var(--shadow-soft)] ring-1 ring-[var(--line)] max-[680px]:p-5"
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="flex items-center justify-between mb-2">
          <label
            className="block text-[0.66rem] font-bold uppercase tracking-[0.14em] text-[var(--forest)]"
            htmlFor="order-reference"
          >
            Order number
          </label>
          <span className="text-[0.64rem] font-medium text-[var(--muted)]">
            e.g. #9999
          </span>
        </div>

        <div className="flex gap-2 max-[500px]:flex-col">
          <input
            className="h-[52px] flex-1 rounded-2xl border border-[var(--line)] bg-[var(--ivory)] px-4 text-[0.84rem] text-[var(--forest)] outline-none transition-colors focus:border-[var(--botanical)] focus:ring-2 focus:ring-[var(--botanical)]/15 font-mono"
            id="order-reference"
            value={reference}
            onChange={(e) => {
              cancelTracking();
              setReference(e.target.value);
              setTrackedOrder(null);
              setAuthenticationRequired(false);
              setCanSwitchAccount(false);
              setErrorMessage("");
              setIsLoading(false);
            }}
            placeholder="e.g. #9999"
            disabled={isSigningIn}
            inputMode="text"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
          />
          <button
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-transparent bg-[var(--forest)] px-6 text-[0.74rem] font-bold uppercase tracking-[0.1em] text-[var(--paper)] shadow-md transition-all hover:bg-[var(--forest-dark)] hover:shadow-lg disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            type="submit"
            disabled={isLoading || isSigningIn}
          >
            {isLoading ? (
              <span className="flex items-center gap-2">
                <span className="size-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                <span>Checking…</span>
              </span>
            ) : (
                <><span>Track order</span><TrackingIcon name="arrow" className="size-4" /></>
            )}
          </button>
        </div>

        <p className="mt-3 mb-0 text-[0.72rem] leading-relaxed text-[var(--muted)]">
          Enter your order number and verify your checkout email.
        </p>

        {errorMessage && (
          <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[0.74rem] font-medium text-amber-800">
            <TrackingIcon name="alert" className="size-4 shrink-0" /><span>{errorMessage}</span>
          </div>
        )}
      </form>

      {authenticationRequired && (
        <section aria-labelledby="tracking-verification-title" className="rounded-3xl bg-[var(--paper)] p-8 shadow-[var(--shadow-soft)] ring-1 ring-[var(--line)] max-[680px]:p-5">
          <span className="mb-4 grid size-11 place-items-center rounded-full bg-[var(--ivory)] text-[var(--forest)]"><TrackingIcon name="shield" /></span>
          <h3 id="tracking-verification-title" className="m-0 font-serif text-[1.4rem] text-[var(--forest)]">Verify your email</h3>
          <p className="mt-3 text-[0.82rem] leading-relaxed text-[var(--muted)]">
            Use your checkout email. Shopify sends a code, then brings you back here.
          </p>
          <button type="button" onClick={() => void verifyEmail()} disabled={isSigningIn} aria-busy={isSigningIn}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[var(--forest)] px-6 py-3 text-[0.74rem] font-bold text-[var(--paper)] disabled:opacity-50 cursor-pointer">
            {isSigningIn ? "Opening verification…" : "Verify email with Shopify"}
          </button>
        </section>
      )}

      {canSwitchAccount && (
        <section className="rounded-3xl bg-[var(--paper)] p-6 ring-1 ring-[var(--line)]">
          <p className="m-0 text-[0.8rem] leading-relaxed text-[var(--muted)]">
            Different email? In Shopify, choose Profile → Sign out, then return to verify your checkout email.
          </p>
          <button type="button" onClick={() => void switchCustomerEmail()} disabled={isSigningIn} aria-busy={isSigningIn}
            className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-full border border-[var(--line)] px-5 py-2.5 text-[0.74rem] font-bold text-[var(--forest)] disabled:opacity-50 cursor-pointer">
            {isSigningIn ? "Opening Shopify account…" : "Use another email"}
          </button>
        </section>
      )}

      {/* Live Tracking Result Card */}
      {trackedOrder && (
        <section
          className="w-full rounded-3xl bg-[var(--paper)] p-8 shadow-[var(--shadow-soft)] ring-1 ring-[var(--line)] transition-all max-[680px]:p-5 flex flex-col gap-6"
          aria-live="polite"
        >
          {/* Status Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] pb-5">
            <div>
              <span className="text-[0.62rem] font-bold uppercase tracking-wider text-[var(--muted)]">
                Verified Order
              </span>
              <h3 className="m-0 break-all font-mono text-[1.15rem] font-semibold text-[var(--forest)]">
                {trackedOrder.orderName}
              </h3>
              <p className="m-0 mt-0.5 text-[0.74rem] text-[var(--muted)]">
                {trackedOrder.placedAt} · {trackedOrder.destination}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-[#edf3dd] px-3 py-1 text-[0.7rem] font-bold text-[#529d38] capitalize">
                {statusLabel(trackedOrder.financialStatus)}
              </span>
            </div>
          </div>

          {/* Short status summary */}
          <div className="flex items-center gap-3 rounded-2xl bg-[var(--ivory)] p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--paper)] text-[var(--forest)] ring-1 ring-[var(--line)]">
              <TrackingIcon name={notice?.icon || "package"} />
            </span>
            <div>
              <h4 className="m-0 font-serif text-[1.25rem] leading-tight text-[var(--forest)]">{notice?.title}</h4>
              <p className="m-0 mt-1 text-[0.76rem] leading-relaxed text-[var(--muted)]">{notice?.description}</p>
            </div>
          </div>

          {/* Connected order progress */}
          {trackedOrder.milestones.length > 0 && (
            <div className="py-1">
              <h4 className="m-0 mb-5 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">Order progress</h4>
              <ol aria-label="Order progress" className={`m-0 grid list-none gap-3 p-0 ${trackedOrder.milestones.length === 1 ? "grid-cols-1" : "grid-cols-4 max-[520px]:grid-cols-1 max-[520px]:gap-5"}`}>
                {trackedOrder.milestones.map((step, index) => {
                  const complete = step.status === "completed";
                  const active = step.status === "in_progress";
                  const title = ({ confirmed: "Confirmed", preparing: trackedOrder.fulfillmentStatus === "partially_fulfilled" ? "Preparing rest" : "Preparing", dispatched: trackedOrder.fulfillmentStatus === "partially_fulfilled" ? "Partly fulfilled" : "Fulfilled", delivered: complete ? "Delivered" : "Delivery", cancelled: "Cancelled" } as Record<string, string>)[step.id] || step.title;
                  const icon = ({ confirmed: "check", preparing: "package", dispatched: "truck", delivered: "home", cancelled: "close" } as Record<string, TrackingIconName>)[step.id] || "clock";
                  const label = step.id === "cancelled" ? "Closed" : complete ? "Done" : index === currentStep ? "Current" : active ? "In progress" : "Next";
                  const date = step.date && !/awaiting|pending|unavailable/i.test(step.date) ? step.date : "";
                  return (
                    <li key={step.id} aria-current={index === currentStep ? "step" : undefined}
                      className="relative flex min-w-0 flex-col items-center text-center max-[520px]:flex-row max-[520px]:items-start max-[520px]:gap-3 max-[520px]:text-left">
                      {index < trackedOrder.milestones.length - 1 && (
                        <span aria-hidden="true" className={`absolute top-[17px] right-[calc(-50%+12px)] left-[calc(50%+20px)] h-[2px] max-[520px]:top-[36px] max-[520px]:right-auto max-[520px]:bottom-[-20px] max-[520px]:left-[17px] max-[520px]:h-auto max-[520px]:w-[2px] ${complete ? "bg-[var(--forest)]" : "bg-[var(--line)]"}`} />
                      )}
                      <span className={`relative z-1 grid size-9 shrink-0 place-items-center rounded-full ${complete ? "bg-[var(--forest)] text-[var(--paper)]" : active ? "border-2 border-[var(--forest)] bg-[var(--ivory)] text-[var(--forest)]" : "border border-[var(--line)] bg-[var(--paper)] text-[var(--muted)]"}`}>
                        <TrackingIcon name={complete && step.id !== "cancelled" ? "check" : icon} className="size-4" />
                      </span>
                      <div className="mt-2 min-w-0 max-[520px]:mt-0 max-[520px]:flex-1">
                        <p className={`m-0 text-[0.74rem] leading-snug ${active || complete ? "font-semibold text-[var(--forest)]" : "text-[var(--muted)]"}`}>{title}</p>
                        <span className={`mt-1 inline-block text-[0.64rem] leading-snug ${index === currentStep ? "rounded-full bg-[var(--forest)] px-2 py-0.5 text-[var(--paper)]" : "text-[var(--muted)]"}`}>{label}</span>
                        {date && <span className="mt-1 block text-[0.62rem] leading-snug text-[var(--muted)]">{date}</span>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {/* Courier numbers and actions */}
          {hasCourierTracking && (
            <div className="flex flex-col gap-3">
              {trackedOrder.isCancelled && <p className="m-0 text-[0.72rem] text-[var(--muted)]">Previous shipments</p>}
              {shipments.map((shipment, shipmentIndex) => {
                const entries = shipment.tracking.filter(entry => entry.trackingNumber || entry.trackingUrl);
                return (
                  <div key={shipment.id} className="min-w-0 overflow-hidden rounded-2xl border border-[var(--line)]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--ivory)] px-4 py-3">
                      <h5 className="m-0 flex items-center gap-2 text-[0.72rem] font-semibold text-[var(--forest)]">
                        <TrackingIcon name="truck" className="size-4" />
                        {shipments.length > 1 ? `Shipment ${shipmentIndex + 1}` : "Courier tracking"}
                      </h5>
                      {shipment.shipmentStatus && <span className="text-[0.68rem] text-[var(--muted)]">{statusLabel(shipment.shipmentStatus)}</span>}
                    </div>
                    {entries.length === 0 ? (
                      <p className="m-0 p-4 text-[0.74rem] text-[var(--muted)]">{trackedOrder.isCancelled ? "No tracking details." : "Tracking details pending."}</p>
                    ) : (
                      <div className="divide-y divide-[var(--line)]">
                        {entries.map((tracking, trackingIndex) => {
                          const key = `${shipment.id}-${trackingIndex}`;
                          return (
                            <div key={key} className="min-w-0 p-4">
                              <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-[0.68rem] text-[var(--muted)]">
                                <span>Tracking number / AWB</span>
                                {tracking.carrier && <span className="font-medium text-[var(--forest)]">{tracking.carrier}</span>}
                              </div>
                              <p className="m-0 break-all font-mono text-[1.05rem] font-semibold leading-snug text-[var(--forest)]">{tracking.trackingNumber || "Number not provided"}</p>
                              <div className="mt-3 flex flex-wrap gap-2">
                                {tracking.trackingNumber && (
                                  <button type="button" onClick={() => { if (tracking.trackingNumber) void handleCopyWaybill(tracking.trackingNumber, key); }}
                                    aria-label={`Copy courier tracking number ${tracking.trackingNumber}`}
                                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[var(--line)] px-4 text-[0.7rem] font-semibold text-[var(--forest)] transition-colors hover:bg-[var(--ivory)] cursor-pointer">
                                    <TrackingIcon name={copiedWaybill === key ? "check" : "copy"} className="size-3.5" />
                                    {copiedWaybill === key ? "Copied!" : "Copy number"}
                                  </button>
                                )}
                                {tracking.trackingUrl && (
                                  <a href={tracking.trackingUrl} target="_blank" rel="noopener noreferrer"
                                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[var(--forest)] px-4 text-[0.7rem] font-semibold text-[var(--paper)] transition-colors hover:bg-[var(--forest-dark)]">
                                    Track shipment <TrackingIcon name="arrow" className="size-3.5" />
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              {copyError && <p role="alert" className="m-0 text-[0.72rem] text-amber-800">{copyError}</p>}
            </div>
          )}
          {!trackedOrder.isCancelled && (
            <p className="m-0 flex items-start gap-2 text-[0.72rem] leading-relaxed text-[var(--muted)]">
              <TrackingIcon name="mail" className="mt-0.5 size-4 shrink-0" />
              <span>Shipping updates: check your checkout email.</span>
            </p>
          )}

          {/* Items across the order */}
          <div className="border-t border-[var(--line)] pt-4 flex flex-col gap-2">
            <span className="text-[0.62rem] font-bold uppercase tracking-wider text-[var(--muted)]">
              Order items ({trackedOrder.items.length})
            </span>
            <div className="divide-y divide-[var(--line)]">
              {trackedOrder.items.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between py-2 text-[0.78rem]">
                  <span className="font-serif text-[var(--forest)]">
                    {it.name} <strong className="font-sans text-[var(--muted)]">× {it.quantity}</strong>
                  </span>
                  <span className="font-bold text-[var(--forest)]">{it.price === null || !Number.isFinite(Number(it.price)) ? "Price unavailable" : `₹${Number(it.price).toFixed(2)}`}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Email and phone support */}
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--ivory)] p-4 text-center">
            <p className="m-0 text-[0.72rem] text-[var(--muted)]">
              Need help? <SupportContactLinks />
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
