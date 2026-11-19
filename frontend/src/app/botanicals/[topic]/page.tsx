import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefront } from "@/lib/shopify/storefront";
import { careCategories, getCareCategory } from "@/domain/catalog/care-categories";
import { BotanicalDirectory } from "@/features/catalog/botanical-directory";

export function generateStaticParams() {
  return careCategories.map((category) => ({ topic: category.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ topic: string }> }): Promise<Metadata> {
  const category = getCareCategory((await params).topic);
  if (!category) notFound();
  return { title: `${category.title} | ${category.kind}`, description: category.description, alternates: { canonical: `/botanicals/${category.slug}` } };
}

export default async function BotanicalTopicPage({ params }: { params: Promise<{ topic: string }> }) {
  const category = getCareCategory((await params).topic);
  if (!category) notFound();
  const storefront = await getStorefront();
  return <BotanicalDirectory products={storefront.products} topic={category.slug} preview={storefront.source === "preview"} />;
}
