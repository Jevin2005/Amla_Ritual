import { getBotanicalProfile, type BotanicalTopic } from "./botanical-uses";
import type { Product } from "./products";

export const careCategories = [
  { slug: "hair", title: "Hair care", kind: "Product guide", description: "Find botanical washes and hair packs, with a clear role for each powder." },
  { slug: "skin", title: "Skin & botanicals", kind: "Ingredient research", description: "Explore skin-care traditions and studies connected to the herbs in our store." },
  { slug: "body", title: "Body & botanicals", kind: "Ingredient research", description: "Discover the cleansing heritage of Reetha and Shikakai, and what the research covers." },
  { slug: "colour", title: "Botanical colour", kind: "Product guide", description: "Understand Indigo, colour preparation and the importance of a strand test." },
] as const;

export function getCareCategory(value: string) {
  return careCategories.find((category) => category.slug === value);
}

/** Show only identifiable single products currently present in this catalog. */
export function productsForCareTopic(products: Product[], topic: BotanicalTopic) {
  return products.flatMap((product) => {
    const profile = getBotanicalProfile(product);
    if (!profile || (topic !== "all" && profile.topic !== topic && !profile.research.some((item) => item.topic === topic))) return [];
    return [{ product, profile }];
  });
}
