import Link from "next/link";
import type { ReactNode } from "react";
import { preparePolicyDocument, type PolicyHeading } from "@/lib/policy-document";
import { SUPPORT } from "@/shared/config/support";
import styles from "./policy-document.module.css";

type PolicyDocumentProps = {
  title: string;
  body?: string;
  policyUrl: string;
  summary: ReactNode;
  detailsTitle: string;
  children: ReactNode;
};

function Contents({ headings }: { headings: PolicyHeading[] }) {
  return <nav aria-label="On this page" data-lenis-prevent><ul className={styles.contentsList}>
    <li><a href="#policy-summary">At a glance</a></li>
    <li><a href="#website-details">Website details</a></li>
    {headings.map(heading => <li key={heading.id}><a href={`#${heading.id}`}>{heading.title}</a></li>)}
    <li><a href="#policy-support">Contact & help</a></li>
  </ul></nav>;
}

export function PolicyDocument({ title, body, policyUrl, summary, detailsTitle, children }: PolicyDocumentProps) {
  const prepared = body?.trim() ? preparePolicyDocument(body) : null;
  const document = prepared?.html.trim() ? prepared : null;
  return <div className={styles.layout}>
    <aside className={styles.sidebar}>
      <div className={styles.desktopContents}>
        <p className={styles.sidebarLabel}>On this page</p>
        <Contents headings={document?.headings || []} />
      </div>
      <details className={styles.mobileContents}>
        <summary>On this page<span aria-hidden="true">+</span></summary>
        <Contents headings={document?.headings || []} />
      </details>
      <div className={styles.sidebarHelp}>
        <p>Here to help.</p>
        <span>Questions about a policy or an order? Talk to our care team.</span>
        <Link href="/contact">Contact NatureMist</Link>
      </div>
    </aside>
    <div className={styles.readingColumn}>
      <section id="policy-summary" className={styles.summary} aria-labelledby="policy-summary-title">
        <p className={styles.kicker}>The essentials</p>
        <h2 id="policy-summary-title">At a glance</h2>
        {summary}
        <p className={styles.summaryNote}>This overview helps you find key information. {document ? `Read the full ${title.toLowerCase()} below for the complete details.` : `Use the published ${title.toLowerCase()} link below for the complete details.`}</p>
      </section>
      <section id="website-details" className={styles.websiteDetails} aria-labelledby="website-details-title">
        <h2 id="website-details-title">{detailsTitle}</h2>
        {children}
      </section>
      {document ? <article aria-label={`Full ${title.toLowerCase()}`} className={styles.document} dangerouslySetInnerHTML={{ __html: document.html }} /> : <section className={styles.unavailable}>
        <h2>Read the full {title.toLowerCase()}</h2>
        <p>The full policy is temporarily unavailable on this page. You can read the published version in our checkout store.</p>
        <a href={policyUrl}>Open the published {title.toLowerCase()}</a>
      </section>}
      <section id="policy-support" className={styles.support} aria-labelledby="policy-support-title">
        <div><p className={styles.kicker}>Customer care</p><h2 id="policy-support-title">Let’s make it clear.</h2><p>Contact us with your question and, if relevant, your order reference. Please do not send payment passwords or full card details.</p></div>
        <div className={styles.contactLinks}><a href={SUPPORT.emailHref}>{SUPPORT.email}</a><a href={SUPPORT.phoneHref}>{SUPPORT.phoneDisplay}</a><Link href="/faqs">Browse frequently asked questions</Link></div>
      </section>
    </div>
  </div>;
}
