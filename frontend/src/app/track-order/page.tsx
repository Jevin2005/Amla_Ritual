import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingIndicator } from "@/shared/ui/loading-indicator";
import { TrackingForm } from "@/features/tracking/tracking-form";
import { PageHero } from "@/shared/ui/page-hero";

export const metadata: Metadata = {
  title: "Track Your Order",
  description: "Secure order status and courier tracking for your NatureMist packages.",
  alternates: { canonical: "/track-order" },
  robots: { index: false, follow: true },
};

export default function TrackOrderPage() {
  return (
    <main id="main-content">
      <PageHero
        eyebrow="Order tracking"
        title="Track your order."
        description="Your order status and courier details, in one place."
        className="min-h-[320px]! py-12! max-[680px]:min-h-[280px]!"
      />
      <section className="mx-auto grid w-full max-w-[1200px] grid-cols-[0.8fr_1fr] items-start gap-[clamp(40px,6vw,72px)] px-[clamp(24px,5vw,64px)] pb-[100px] pt-16 max-[900px]:grid-cols-1 max-[680px]:px-5 max-[680px]:pb-16 max-[680px]:pt-10">
        <div>
          <p className="mb-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[var(--botanical)]">
            How to track
          </p>
          <h2 className="m-0 font-serif text-[clamp(2rem,3.5vw,3.3rem)] font-normal leading-[1.05] tracking-[-0.04em] text-[var(--forest)]">
            Three simple steps.
          </h2>
          <ol className="mb-0 mt-6 grid list-none gap-4 p-0 max-[900px]:grid-cols-3 max-[520px]:gap-3" aria-label="How to track your order">
            {[
              { title: "Enter number", copy: "From your confirmation email.", path: "M10 3 8 21M16 3l-2 18M4 9h16M3 15h16" },
              { title: "Verify email", copy: "Use your checkout email.", path: "M4 5h16v14H4zM4 6l8 7 8-7" },
              { title: "See updates", copy: "View order and courier details.", path: "M3 7h11v10H3zM14 10h4l3 4v3h-7M5 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0M15 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0" },
            ].map(({ title, copy, path }) => (
              <li className="flex items-center gap-4 rounded-2xl border border-[var(--line)] bg-[var(--paper)] p-4 max-[900px]:flex-col max-[900px]:items-start max-[900px]:gap-3 max-[520px]:p-3" key={title}>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--ivory)] text-[var(--forest)]">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true" focusable="false">
                    <path d={path} />
                  </svg>
                </span>
                <span>
                  <strong className="block text-[0.84rem] font-semibold leading-snug text-[var(--forest)]">{title}</strong>
                  <small className="mt-1 block text-[0.74rem] leading-relaxed text-[var(--muted)] max-[520px]:hidden">{copy}</small>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <Suspense fallback={<LoadingIndicator page label="Loading tracking console…" />}>
          <TrackingForm />
        </Suspense>
      </section>
    </main>
  );
}
