"use client";

import Link from "next/link";
import { useStore } from "@/features/store/store-provider";
import { BrandMark } from "./brand-mark";
import { SUPPORT } from "@/shared/config/support";
import { CookieSettings } from "@/features/analytics/cookie-settings";
import styles from "./site-footer.module.css";

const fallbackNavigation = [
  {
    id: "footer-shop",
    title: "Shop",
    url: "/shop",
    items: [
      { id: "all", title: "All botanicals", url: "/shop", items: [] },
      { id: "hair", title: "Hair care", url: "/botanicals/hair", items: [] },
      { id: "skin", title: "Skin & botanicals", url: "/botanicals/skin", items: [] },
      { id: "body", title: "Body & botanicals", url: "/botanicals/body", items: [] },
      { id: "colour", title: "Botanical colour", url: "/botanicals/colour", items: [] },
    ],
  },
  {
    id: "footer-discover",
    title: "Discover",
    url: "/our-story",
    items: [
      { id: "herbs", title: "Ayurvedic herb guide", url: "/botanicals", items: [] },
      { id: "reviews", title: "Customer reviews", url: "/reviews", items: [] },
      { id: "story", title: "Our story", url: "/our-story", items: [] },
      { id: "faq", title: "FAQs", url: "/faqs", items: [] },
    ],
  },
  {
    id: "footer-care",
    title: "Care & Support",
    url: "/contact",
    items: [
      { id: "contact", title: "Contact us", url: "/contact", items: [] },
      { id: "tracking", title: "Track an order", url: "/track-order", items: [] },
      { id: "shipping", title: "Shipping & returns", url: "/shipping-returns", items: [] },
    ],
  },
];

export function SiteFooter() {
  const { content } = useStore();
  const configuredGroups = content.footerNavigation.filter((item) => item.items.length > 0);
  // A flat menu (often just Search) must not replace the useful navigation columns.
  const navigation = [
    ...configuredGroups,
    ...fallbackNavigation.filter((fallback) => !configuredGroups.some((group) =>
      group.url === fallback.url || group.title.toLowerCase() === fallback.title.toLowerCase(),
    )),
  ];
  const displayedUrls = new Set([
    ...navigation.flatMap((group) => group.items.map((item) => item.url)),
    "/privacy", "/terms",
  ]);
  const extraLinks = content.footerNavigation.filter((item) =>
    item.items.length === 0 && !displayedUrls.has(item.url),
  );

  return (
    <footer className={styles.footer} id="site-footer" aria-label="Site footer">
      <div className={styles.inner}>
        <div className={styles.main}>
          <div className={styles.brand}>
            <Link className={styles.home} href="/" aria-label="NatureMist home">
              <BrandMark variant="footer" />
            </Link>
            <p className={styles.description}>
              Traditional Indian botanicals, translated into clear and considered care.
            </p>
            <address className={styles.contact}>
              <a href={SUPPORT.emailHref}>{SUPPORT.email}</a>
              <a href={SUPPORT.phoneHref}>{SUPPORT.phoneDisplay}</a>
            </address>
          </div>
          <div className={styles.navigation}>
            {navigation.map((group) => (
              <nav aria-label={group.title + " footer links"} key={group.id}>
                <h2 className={styles.heading}>{group.title}</h2>
                <ul className={styles.links}>
                  {group.items.map((item) => (
                    <li key={item.id}>
                      <Link className={styles.link} href={item.url}>{item.title}</Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <div className={styles.bottom}>
          <p className={styles.copyright}>&copy; {new Date().getFullYear()} NatureMist. All rights reserved.</p>
          <nav className={styles.legal} aria-label="Policies and preferences">
            {extraLinks.map((item) => (
              <Link className={styles.link} href={item.url} key={item.id}>{item.title}</Link>
            ))}
            <Link className={styles.link} href="/privacy">Privacy policy</Link>
            <Link className={styles.link} href="/terms">Terms of service</Link>
            <div id="footer-cookie-settings" className={styles.preferences}>
              <CookieSettings className={styles.cookieButton} />
            </div>
          </nav>
        </div>
      </div>
    </footer>
  );
}
