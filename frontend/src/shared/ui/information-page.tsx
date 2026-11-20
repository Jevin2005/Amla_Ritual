import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./information-page.module.css";

const pages = [
  { id: "privacy", href: "/privacy", label: "Privacy policy" },
  { id: "terms", href: "/terms", label: "Terms of service" },
  { id: "faqs", href: "/faqs", label: "FAQs" },
  { id: "shipping", href: "/shipping-returns", label: "Shipping & returns" },
] as const;

export function InformationPage({ current, title, description, children }: {
  current: "privacy" | "terms" | "faqs";
  title: string;
  description: string;
  children: ReactNode;
}) {
  return <main id="main-content" className={styles.page}>
    <header className={styles.intro}>
      <div className={styles.inner}>
        <nav className={styles.breadcrumb} aria-label="Breadcrumb">
          <Link href="/">Home</Link><span aria-hidden="true">/</span><span aria-current="page">{title}</span>
        </nav>
        <p className={styles.eyebrow}>NatureMist customer care</p>
        <h1>{title}</h1>
        <p className={styles.description}>{description}</p>
        <nav className={styles.navigation} aria-label="Policies and help">
          {pages.map(page => <Link key={page.id} href={page.href} aria-current={current === page.id ? "page" : undefined}>{page.label}</Link>)}
        </nav>
      </div>
    </header>
    {children}
  </main>;
}
