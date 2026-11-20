import Link from "next/link";
import { careCategories } from "@/domain/catalog/care-categories";
import styles from "./care-categories.module.css";

export function CareCategories() {
  return <section className={styles.section} aria-label="Explore botanicals by interest">
    <div className={styles.intro}>
      <p className={styles.eyebrow}>Ayurvedic botanical heritage</p>
      <h2>Find your way to botanical care.</h2>
      <p>Explore the herbs in our store by your interest. Each guide explains the product&apos;s current use and its wider botanical story.</p>
    </div>
    <nav className={styles.grid} aria-label="Botanical care categories">
      {careCategories.map((category) => <Link key={category.slug} href={`/botanicals/${category.slug}`} className={styles.card}>
        <span className={styles.kind}>{category.kind}</span>
        <h3>{category.title}</h3>
        <p>{category.description}</p>
        <span className={styles.action}>Explore {category.slug === "colour" ? "colour" : category.slug}</span>
      </Link>)}
    </nav>
  </section>;
}
