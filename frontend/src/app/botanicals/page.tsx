import type { Metadata } from "next";
import { getStorefront } from "@/lib/shopify/storefront";
import { BotanicalDirectory } from "@/features/catalog/botanical-directory";

export const metadata: Metadata = {
  title: "Ayurvedic Botanicals | Hair, Skin, Body & Colour Guide",
  description: "Explore NatureMist herbs by hair, skin, body and colour interests. Understand each product's current use, Ayurvedic heritage and wider ingredient research.",
  alternates: { canonical: "/botanicals" },
};

export default async function BotanicalsPage() {
  const storefront = await getStorefront();
  return <BotanicalDirectory products={storefront.products} preview={storefront.source === "preview"} />;
}
