import Link from "next/link";
import { getCareCategory, productsForCareTopic } from "@/domain/catalog/care-categories";
import { botanicalTopics, type BotanicalTopic } from "@/domain/catalog/botanical-uses";
import type { Product } from "@/domain/catalog/products";
import { PageHero } from "@/shared/ui/page-hero";
import { MediaImage } from "@/shared/ui/media-image";
import { CareCategories } from "./care-categories";
import styles from "./botanical-directory.module.css";

export function BotanicalDirectory({ products, topic = "all", preview = false }: { products: Product[]; topic?: BotanicalTopic; preview?: boolean }) {
  const category = getCareCategory(topic);
  const topicInfo = botanicalTopics.find((item) => item.value === topic)!;
  const entries = productsForCareTopic(products, topic);
  const research = topic === "skin" || topic === "body";
  return <main id="main-content">
    <PageHero eyebrow={category?.kind || "The NatureMist herb guide"} title={category?.title || "Ayurvedic roots. Everyday botanical care."}
      description={category?.description || "Meet the botanicals in our store. Explore hair, skin, body and colour interests with clear product roles and ingredient information."} />
    <section className={styles.section} aria-label={`${category?.title || "All botanicals"} guide`}>
      <nav className={styles.breadcrumbs} aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/botanicals">Herb guide</Link>{category && <><span>/</span><span aria-current="page">{category.title}</span></>}</nav>
      <div className={styles.context}>
        <h2>{research ? "Know the ingredient. Check the product use." : "Choose by the role of each botanical."}</h2>
        <p>{topicInfo.description}</p>
        {research && <p>The current jars are listed for hair use. These guides explain wider ingredient traditions and research; they are not face or body preparation recipes.</p>}
        {preview && <p>Preview catalog. Check the live product listing for availability and pack details.</p>}
      </div>
      <div className={styles.grid}>
        {entries.map(({ product, profile }) => <article className={styles.card} key={product.id || product.slug}>
          <div className={styles.image}><MediaImage src={`/images/specimen-collection/${profile.image}.webp`} alt={profile.alt} fill sizes="(max-width: 680px) 85vw, (max-width: 1100px) 40vw, 28vw" /></div>
          <div className={styles.copy}>
            <p className={styles.label}>Current product use: {profile.category.toLowerCase()}</p>
            <h2>{product.name}</h2>
            {research ? profile.research.filter((item) => item.topic === topic).map((item) => <div key={item.topic}>
              <h3>{item.label}</h3><p>{item.summary}</p><p>{item.limitation}</p>
              <a className={styles.source} href={item.sourceUrl} target="_blank" rel="noopener noreferrer">{item.sourceTitle} (opens in a new tab)</a>
            </div>) : <ul>{profile.roles.map((role) => <li key={role}>{role}</li>)}</ul>}
            <Link className={styles.productLink} href={`/shop/${product.slug}`}>View product and directions</Link>
          </div>
        </article>)}
      </div>
      {!entries.length && <p>No matching products are available in the current catalog. <Link href="/shop">Browse all products</Link>.</p>}
      <p className={styles.help}>Need help understanding a product label or choosing a care step? <Link href="/contact">Contact NatureMist</Link>.</p>
    </section>
    <CareCategories />
  </main>;
}
