import { getJudgemePublicToken, getJudgemeShopDomain, isJudgemeConfigured } from "./config";
import { mapFeaturedJudgemeReview, readFeaturedReviewIds, type PublishedJudgemeReview } from "./featured-reviews-parser";
import type { CustomerReview } from "@/domain/reviews/custom-reviews";

type PublishedReviewPage = {
  reviews: PublishedJudgemeReview[];
  current_page: number;
  total_pages: number;
};

/** Uses only public Widget API data; no private token or paid layout is needed. */
export async function getFeaturedJudgemeReviews(): Promise<CustomerReview[]> {
  if (!isJudgemeConfigured()) return [];
  async function fetchWidget(widget: string, parameters: Record<string, string> = {}) {
    const url = new URL(`https://api.judge.me/api/v1/widgets/${widget}`);
    url.search = new URLSearchParams({
      shop_domain: getJudgemeShopDomain(), api_token: getJudgemePublicToken(), ...parameters,
    }).toString();
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      next: { revalidate: 300, tags: ["judgeme-featured-reviews"] },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Judge.me widget request failed");
    return response.json();
  }
  async function fetchReviews(page: number): Promise<PublishedReviewPage> {
    const data = await fetchWidget("all_reviews_page", { json_request: "true", page: String(page) });
    if (!Array.isArray(data.reviews) || data.current_page !== page ||
        !Number.isSafeInteger(data.total_pages) || data.total_pages < page) {
      throw new Error("Invalid Judge.me pagination");
    }
    return data;
  }
  try {
    const data = await fetchWidget("featured_carousel");
    if (typeof data.featured_carousel !== "string") return [];
    const selectedIds = readFeaturedReviewIds(data.featured_carousel);
    if (selectedIds.length === 0) return [];
    const remaining = new Set(selectedIds);
    const verified = new Map<string, CustomerReview>();
    function readPage(page: PublishedReviewPage) {
      for (const review of page.reviews) {
        if (!review || typeof review.uuid !== "string" || !remaining.delete(review.uuid)) continue;
        const mapped = mapFeaturedJudgemeReview(review);
        if (mapped) verified.set(review.uuid, mapped);
      }
    }
    const firstPage = await fetchReviews(1);
    readPage(firstPage);
    // Manually featured reviews can be older than page one. Small cached batches
    // stop once all selected IDs are checked, including unverified selections.
    for (let page = 2; page <= firstPage.total_pages && remaining.size; page += 4) {
      const pages = await Promise.all(Array.from(
        { length: Math.min(4, firstPage.total_pages - page + 1) },
        (_, index) => fetchReviews(page + index),
      ));
      pages.forEach(readPage);
    }
    return selectedIds.flatMap((id) => verified.get(id) ? [verified.get(id)!] : []).slice(0, 8);
  } catch {
    // Do not log a request URL containing the API token or invent fallback reviews.
    console.warn("[Judge.me] Featured reviews are temporarily unavailable.");
    return [];
  }
}
