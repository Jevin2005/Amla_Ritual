"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { InformationPage } from "@/shared/ui/information-page";
import { SUPPORT } from "@/shared/config/support";
import { faqCategories, faqItems, filterFaqs, type FaqCategory } from "./faq-data";
import styles from "./faqs-page.module.css";

export function FaqsPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<FaqCategory>("all");
  const [openId, setOpenId] = useState<string | null>(faqItems[0].id);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchId = useId();
  const filtered = filterFaqs(query, category);
  const topic = faqCategories.find((item) => item.id === category)!;
  const hasFilters = query.length > 0 || category !== "all";

  function resetSearch() {
    setQuery("");
    setCategory("all");
    searchRef.current?.focus();
  }

  return <InformationPage current="faqs" title="Frequently asked questions" description="Clear answers about our botanicals, choosing a product, preparing your powder and looking after your order.">
    <div className={styles.layout}>
      <div className={styles.searchBox} role="search" aria-label="Search frequently asked questions">
        <label className={styles.searchLabel} htmlFor={searchId}>What can we help you with?</label>
        <div className={styles.searchField}>
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
          <input id={searchId} ref={searchRef} type="search" placeholder="Try ingredients, preparation or delivery" value={query} onChange={(event) => setQuery(event.target.value)} aria-controls="faq-results" />
          {query && <button type="button" className={styles.clearSearch} aria-label="Clear search" onClick={() => { setQuery(""); searchRef.current?.focus(); }}><span aria-hidden="true">×</span></button>}
        </div>
      </div>

      <aside className={styles.sidebar} aria-label="FAQ topics and support">
        <div className={styles.sidebarInner}>
          <h2 className={styles.sidebarTitle}>Browse by topic</h2>
          <div className={styles.topics} role="group" aria-label="Filter questions by topic">
            {faqCategories.map((item) => <button
              className={styles.topic} key={item.id} type="button"
              aria-pressed={category === item.id}
              onClick={() => { setCategory(item.id); setOpenId(null); }}
            >
              <span>{item.label}</span>
              <span className={styles.topicCount} aria-hidden="true">{item.id === "all" ? faqItems.length : faqItems.filter((faq) => faq.category === item.id).length}</span>
            </button>)}
          </div>
          <div className={styles.sidebarHelp}>
            <p className={styles.helpTitle}>Looking for your order?</p>
            <p>Keep your order number and checkout email handy for verification.</p>
            <Link href="/track-order">Track an order</Link>
          </div>
        </div>
      </aside>

      <section className={styles.answers} aria-labelledby="faq-results-title">
        <div className={styles.resultHeading}>
          <div>
            <h2 id="faq-results-title">{topic.label}</h2>
            <p role="status" aria-live="polite" aria-atomic="true">{filtered.length} {filtered.length === 1 ? "answer" : "answers"}{query.trim() ? " matching your search" : " to explore"}</p>
          </div>
          {hasFilters && <button className={styles.resetButton} type="button" onClick={resetSearch}>Reset filters</button>}
        </div>

        <div className={styles.results} id="faq-results">
          {filtered.length ? filtered.map((faq) => <details
            key={faq.id} id={`faq-${faq.id}`} className={styles.question} name="naturemist-faq"
            open={openId === faq.id}
            onToggle={(event) => {
              const expanded = event.currentTarget.open;
              setOpenId((current) => expanded ? faq.id : current === faq.id ? null : current);
            }}
          >
            <summary><span>{faq.question}</span><span className={styles.expandIcon} aria-hidden="true" /></summary>
            <div className={styles.answer}>
              <p>{faq.answer}</p>
              {faq.links && <div className={styles.answerLinks}>{faq.links.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}</div>}
            </div>
          </details>) : <div className={styles.empty}>
            <h3>No answers found for this search.</h3>
            <p>Try a shorter phrase or choose another topic. Our care team can help if your question is about a particular product or order.</p>
            <div className={styles.emptyActions}><button type="button" onClick={resetSearch}>Show all questions</button><Link href="/contact">Contact support</Link></div>
          </div>}
        </div>

        <div className={styles.supportCard}>
          <div>
            <p className={styles.supportEyebrow}>A little more help</p>
            <h2>Talk to the NatureMist care team.</h2>
            <p>For a product question, share the name on your jar. For order support, include your order reference.</p>
          </div>
          <div className={styles.supportActions}>
            <Link href="/contact" className={styles.contactButton}>Contact us</Link>
            <a href={SUPPORT.emailHref}>{SUPPORT.email}</a>
          </div>
        </div>
      </section>
    </div>
  </InformationPage>;
}
