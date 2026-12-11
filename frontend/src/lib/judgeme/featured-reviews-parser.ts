import { DomUtils, parseDocument } from "htmlparser2";
import type { CustomerReview } from "@/domain/reviews/custom-reviews";

/** Read actual carousel IDs, not review text or an aggregate trust badge. */
export function readFeaturedReviewIds(html: string): string[] {
  const document = parseDocument(html);
  const cards = DomUtils.findAll((node) =>
    (node.attribs.class || "").split(/\s+/).includes("jdgm-carousel-item"), document.children);
  return [...new Set(cards.map((card) => card.attribs["data-review-id"] || "")
    .filter((id) => /^[a-zA-Z0-9-]+$/.test(id)))];
}

export type PublishedJudgemeReview = {
  uuid?: unknown;
  rating?: unknown;
  title?: unknown;
  body?: unknown;
  body_html?: unknown;
  verified_buyer?: unknown;
  reviewer_name?: unknown;
  is_anonymous_reviewer?: unknown;
  product_url?: unknown;
  product_title?: unknown;
  created_at?: unknown;
  pictures_urls?: unknown;
};

function plainText(value: unknown): string {
  if (typeof value !== "string") return "";
  const document = parseDocument(value);
  for (const node of DomUtils.findAll((node) => ["script", "style"].includes(node.name), document.children)) {
    DomUtils.removeElement(node);
  }
  return DomUtils.textContent(document).trim();
}

/** Called only for an ID present in the merchant's public featured carousel. */
export function mapFeaturedJudgemeReview(review: PublishedJudgemeReview): CustomerReview | null {
  // A local flag, non-empty status string, or high rating cannot grant this badge.
  if (review.verified_buyer !== true || typeof review.uuid !== "string") return null;
  const rating = Number(review.rating);
  const author = review.is_anonymous_reviewer === true ? "Anonymous" : plainText(review.reviewer_name);
  const quote = typeof review.body === "string" ? review.body.trim() : plainText(review.body_html);
  if (!author || !quote || !Number.isInteger(rating) || rating < 1 || rating > 5) return null;
  const handle = typeof review.product_url === "string"
    ? review.product_url.match(/^\/products\/([a-zA-Z0-9_-]+)(?:[?#].*)?$/)?.[1] || ""
    : "";
  const date = typeof review.created_at === "string" && /^\d{4}-\d{2}-\d{2}T/.test(review.created_at)
    ? review.created_at.slice(0, 10) : undefined;
  const photos = Array.isArray(review.pictures_urls)
    ? review.pictures_urls.filter((value): value is string => typeof value === "string" && /^https:\/\//.test(value))
    : [];
  return {
    id: `judgeme-${review.uuid}`, author, quote, rating: rating as CustomerReview["rating"],
    headline: plainText(review.title), role: "Customer", productSlug: handle,
    productName: plainText(review.product_title) || undefined, date, photos,
    verified: true, verificationSource: "judgeme", featuredOnHome: true,
  };
}
