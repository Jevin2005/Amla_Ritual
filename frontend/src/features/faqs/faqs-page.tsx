"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

const eyebrowClass =
  "mb-4 text-[0.72rem] leading-[1.3] font-bold tracking-[0.2em] text-[var(--botanical)] uppercase";
const inputClass =
  "w-full rounded-full border border-[var(--line)] bg-[var(--paper)] px-6 py-4 text-[0.95rem] text-[var(--forest)] shadow-[0_4px_16px_rgba(21,59,45,0.04)] transition-[border-color,box-shadow] duration-200 placeholder:text-[var(--muted)]/60 focus:border-[var(--forest)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--forest)]/10";

type FaqItem = {
  question: string;
  answer: string;
  category: "botanicals" | "preparation" | "care-areas" | "orders";
};

const FAQ_DATA: FaqItem[] = [
  {
    "category": "botanicals",
    "question": "Is NatureMist only a hair-care store?",
    "answer": "NatureMist is a botanical powder store rooted in Ayurvedic tradition. Explore hair, skin, body and botanical colour interests in our herb guide. The current product listings specify hair uses; the skin and body guides explain wider ingredient traditions and research."
  },
  {
    "category": "botanicals",
    "question": "Which botanicals are in the current collection?",
    "answer": "Our single-botanical range includes Amla, Reetha, Shikakai, Hibiscus, Bhringraj and Indigo, alongside sets of these jars. Each has a different role. Check its product page for the ingredient, plant part, pack size and current availability."
  },
  {
    "category": "botanicals",
    "question": "Where can I find testing, origin and certification information?",
    "answer": "Check the current product label and listing for documented details. Contact our care team with the product and batch number if you need a specific report. Do not assume every product has the same certifications, processing method or testing records."
  },
  {
    "category": "preparation",
    "question": "How do I prepare a botanical powder?",
    "answer": "Follow the directions for the exact product and intended application. A cleansing powder, hair pack and colour powder can require different amounts, mixers and timings. If the directions are missing or unclear, contact the care team before using it."
  },
  {
    "category": "preparation",
    "question": "Can I mix different powders or add kitchen ingredients?",
    "answer": "A set of jars does not automatically provide a mixing recipe. Follow each label and any product-specific preparation guide. Do not assume one mixer, ratio or application time is suitable for every botanical."
  },
  {
    "category": "preparation",
    "question": "How should I store an opened jar?",
    "answer": "Follow the storage and expiry details on the pack. Keep dry powder sealed away from moisture and use a clean, dry spoon. Prepare only the amount needed and follow the label for disposal of any wet preparation."
  },
  {
    "category": "care-areas",
    "question": "Can I use the current powders on my face or body?",
    "answer": "The current listings describe hair uses. Our skin and body pages show relevant botanical traditions and ingredient research, including studies of extracts and formulated products. Those studies are not directions for applying the current raw powders to the face or body. Check with the care team for product-specific intended-use information."
  },
  {
    "category": "care-areas",
    "question": "Does Ayurvedic heritage mean a product treats a skin or scalp condition?",
    "answer": "No treatment claim follows from heritage alone. Our guides explain ingredients and care routines; they do not diagnose or treat a skin or scalp condition. A qualified healthcare professional can advise about a persistent condition or a previous reaction."
  },
  {
    "category": "care-areas",
    "question": "How do I choose between a hair wash, a pack and botanical colour?",
    "answer": "Reetha and Shikakai are listed for herbal hair washing. Amla, Hibiscus and Bhringraj are listed for hair packs. Indigo is listed for hair colouring. Check the exact product directions and any testing requirements before choosing a routine."
  },
  {
    "category": "orders",
    "question": "How do I pay for my order?",
    "answer": "Your bag continues to Shopify checkout. Checkout displays the payment methods available for your order, together with the final price, shipping and any applicable taxes or discounts."
  },
  {
    "category": "orders",
    "question": "Where can I check shipping and returns?",
    "answer": "Read our Shipping & Returns page for the current store policy. Delivery options and charges are shown at checkout. For an existing order, use Track an order or contact our care team with your order reference."
  }
];

const CATEGORIES = [
  { id: "all", label: "All Questions" },
  { id: "botanicals", label: "Botanicals & Purity" },
  { id: "preparation", label: "Preparation & Usage" },
  { id: "care-areas", label: "Hair, Skin & Body" },
  { id: "orders", label: "Orders & Checkout" },
] as const;

export function FaqsPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const filteredFaqs = useMemo(() => {
    return FAQ_DATA.filter((faq) => {
      const matchesCategory =
        selectedCategory === "all" || faq.category === selectedCategory;
      const matchesQuery =
        searchQuery.trim() === "" ||
        faq.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
        faq.answer.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesQuery;
    });
  }, [searchQuery, selectedCategory]);

  return (
    <main className="overflow-x-clip" id="main-content">
      {/* Hero Header */}
      <section className="relative isolate overflow-hidden bg-[radial-gradient(circle_at_50%_0%,rgba(183,212,90,0.15),transparent_40%),linear-gradient(180deg,#faf7f0,#f4efe4_70%,#f8f5ed)] px-[clamp(24px,5vw,72px)] pb-[clamp(45px,6vw,80px)] pt-[clamp(65px,8vw,110px)] text-center">
        <div className="mx-auto max-w-[820px]">
          <p className={eyebrowClass}>Knowledge & Ritual Guides</p>
          <h1 className="m-0 font-serif text-[clamp(2.8rem,5.5vw,5.5rem)] font-normal leading-[0.95] tracking-[-0.045em] text-[var(--forest)] text-balance">
            Frequently Asked Questions
          </h1>
          <p className="mx-auto mt-6 max-w-[580px] text-[1.05rem] leading-[1.75] text-[var(--muted)]">
            Explore our botanicals, their intended uses, preparation guidance and ingredient research, along with practical help for your order.
          </p>

          {/* Search Box */}
          <div className="mx-auto mt-8 max-w-[540px]">
            <input
              type="search"
              placeholder="Search questions (e.g., skin, body, preparation, delivery)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
      </section>

      {/* Categories & Accordion */}
      <section className="mx-auto w-full max-w-[1040px] px-[clamp(24px,5vw,64px)] py-[clamp(50px,6vw,90px)]">
        {/* Category Pills */}
        <div className="mb-10 flex flex-wrap items-center justify-center gap-2.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`rounded-full px-5 py-2.5 text-[0.74rem] font-bold tracking-[0.1em] uppercase transition-[background-color,color,transform] duration-200 ${
                selectedCategory === cat.id
                  ? "bg-[var(--forest)] text-[var(--paper)] shadow-[0_6px_18px_rgba(21,59,45,0.15)]"
                  : "border border-[var(--line)] bg-[var(--paper)] text-[var(--muted)] hover:border-[var(--forest)] hover:text-[var(--forest)]"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* FAQ Accordion List */}
        {filteredFaqs.length === 0 ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--paper)] p-12 text-center">
            <p className="font-serif text-[1.4rem] text-[var(--forest)]">
              No matching answers found.
            </p>
            <p className="mt-2 text-[0.9rem] text-[var(--muted)]">
              Try searching with another word, or contact our specialists for personalized advice.
            </p>
            <Link
              href="/contact"
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--forest)] px-7 text-[0.74rem] font-bold tracking-[0.12em] text-[var(--paper)] uppercase"
            >
              Ask a botanical specialist →
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {filteredFaqs.map((faq, index) => {
              const isOpen = openIndex === index;
              return (
                <div
                  key={faq.question}
                  className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--paper)] transition-all duration-300 hover:border-[var(--botanical)]"
                >
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? null : index)}
                    className="flex w-full items-start justify-between gap-6 px-7 py-6 text-left"
                    aria-expanded={isOpen}
                  >
                    <span className="font-serif text-[clamp(1.1rem,2vw,1.35rem)] font-normal leading-[1.25] text-[var(--forest)]">
                      {faq.question}
                    </span>
                    <span
                      className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border border-[var(--line)] text-sm font-semibold text-[var(--forest)] transition-transform duration-300 ${
                        isOpen ? "rotate-45 bg-[var(--sand)]" : "bg-[var(--paper)]"
                      }`}
                    >
                      +
                    </span>
                  </button>
                  {isOpen && (
                    <div className="border-t border-[var(--line)] px-7 pb-7 pt-4">
                      <p className="m-0 text-[0.95rem] leading-[1.75] text-[var(--muted)]">
                        {faq.answer}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Bottom Consultation Callout */}
        <div className="mt-16 rounded-[var(--radius-lg)] border border-[var(--line)] bg-[radial-gradient(circle_at_90%_10%,rgba(183,212,90,0.18),transparent_40%),linear-gradient(135deg,var(--forest),var(--forest-dark))] p-[clamp(32px,5vw,56px)] text-center text-white">
          <h2 className="m-0 font-serif text-[clamp(1.8rem,3vw,2.5rem)] font-normal text-[var(--paper)]">
            Still have questions about your botanicals?
          </h2>
          <p className="mx-auto mt-3 max-w-[520px] text-[0.95rem] leading-[1.7] text-white/80">
            Our care team can help you understand a product, its label directions and the ingredient guides for your area of interest.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link
              href="/contact"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--amla)] px-8 text-[0.74rem] font-bold tracking-[0.14em] text-[var(--forest-dark)] uppercase shadow-lg transition-transform hover:-translate-y-0.5"
            >
              Get personalized advice →
            </Link>
            <Link
              href="/shop"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-white/30 px-8 text-[0.74rem] font-bold tracking-[0.14em] text-white uppercase transition-colors hover:bg-white/10"
            >
              Shop all rituals
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
