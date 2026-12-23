import Image from "next/image";
import Link from "next/link";
import { careCategories } from "@/domain/catalog/care-categories";
import styles from "./care-categories.module.css";

const plateMeta: Record<string, { numeral: string; latin: string; engraving: string }> = {
  hair: {
    numeral: "I",
    latin: "Phyllanthus emblica",
    engraving: "/images/specimen-collection/phone-amla-engraving.svg",
  },
  skin: {
    numeral: "II",
    latin: "Hibiscus rosa-sinensis",
    engraving: "/images/specimen-collection/phone-hibiscus-engraving.svg",
  },
  body: {
    numeral: "III",
    latin: "Sapindus mukorossi",
    engraving: "/images/specimen-collection/phone-reetha-engraving.svg",
  },
  colour: {
    numeral: "IV",
    latin: "Indigofera tinctoria",
    engraving: "/images/specimen-collection/phone-indigo-engraving.svg",
  },
};

export function CareCategories() {
  return (
    <section className={styles.section} aria-label="Explore botanicals by interest">
      <div className={styles.intro}>
        <p className={styles.eyebrow}>
          <span className={styles.eyebrowRule} aria-hidden="true" />
          Ayurvedic botanical heritage
        </p>
        <h2>Find your way to botanical care.</h2>
        <p className={styles.introCopy}>
          Explore the herbs in our store by your interest. Each guide explains the product&apos;s current use and its wider botanical story.
        </p>
      </div>
      <nav className={styles.grid} aria-label="Botanical care categories">
        {careCategories.map((category) => {
          const plate = plateMeta[category.slug] ?? plateMeta.hair;
          return (
            <Link
              key={category.slug}
              href={`/botanicals/${category.slug}`}
              data-category={category.slug}
              className={styles.card}
            >
              <span className={styles.engraving} aria-hidden="true">
                <Image
                  src={plate.engraving}
                  alt=""
                  fill
                  sizes="(max-width: 600px) 44vw, 180px"
                  className={styles.engravingImage}
                />
              </span>
              <div className={styles.cardTop}>
                <span className={styles.numeral}>Plate {plate.numeral}</span>
                <span className={styles.kind}>{category.kind}</span>
              </div>
              <div className={styles.titleBlock}>
                <h3>{category.title}</h3>
                <span className={styles.latin}>{plate.latin}</span>
              </div>
              <p className={styles.description}>{category.description}</p>
              <span className={styles.action}>
                <span>Explore {category.slug === "colour" ? "colour" : category.slug}</span>
                <span className={styles.arrow} aria-hidden="true">&#8594;</span>
              </span>
            </Link>
          );
        })}
      </nav>
    </section>
  );
}
