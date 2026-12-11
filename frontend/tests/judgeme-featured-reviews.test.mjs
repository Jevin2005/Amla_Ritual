import assert from "node:assert/strict";
import test from "node:test";
import { buildSync } from "esbuild";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const bundle = buildSync({
  stdin: {
    contents: `export { getFeaturedJudgemeReviews } from "./src/lib/judgeme/featured-reviews";
      export { readFeaturedReviewIds, mapFeaturedJudgemeReview } from "./src/lib/judgeme/featured-reviews-parser";
      export { ReviewCard } from "./src/features/reviews/review-card";
      export { VideoReviewsSection } from "./src/widgets/home/video-reviews-section";`,
    resolveDir: fileURLToPath(new URL("../", import.meta.url)),
  },
  tsconfig: fileURLToPath(new URL("../tsconfig.json", import.meta.url)),
  bundle: true, platform: "node", format: "cjs", write: false,
  external: ["react", "react/jsx-runtime", "react-dom", "next/image", "next/link", "@/features/store/store-provider"],
}).outputFiles[0].text;

const review = (uuid, extra = {}) => ({
  uuid, rating: 4, title: "Fixture title", body: "Fixture review text",
  reviewer_name: "Test reviewer", verified_buyer: true,
  product_url: "/products/amla", product_title: "Amla",
  created_at: "2026-12-01T00:00:00Z", ...extra,
});
const carousel = (ids) => ids.map((id) => `<div class='jdgm-carousel-item' data-review-id='${id}'></div>`).join("");

function fixture({ ids = [], pages = [[]], enabled = true, fail = false, localReviews = [], responsePage } = {}) {
  const calls = [];
  const context = vm.createContext({
    module: { exports: {} }, URL, URLSearchParams, AbortSignal,
    process: { env: { NEXT_PUBLIC_ENABLE_JUDGEME: String(enabled) } },
    console: { warn() {} },
    async fetch(url, options) {
      const parsed = new URL(url);
      calls.push({ url: parsed, options });
      if (fail) throw new Error("Offline");
      if (parsed.pathname.endsWith("featured_carousel")) return { ok: true, json: async () => ({ featured_carousel: carousel(ids) }) };
      const page = Number(parsed.searchParams.get("page"));
      assert.equal(parsed.searchParams.get("json_request"), "true");
      return { ok: true, json: async () => ({ reviews: pages[page - 1], current_page: responsePage ?? page, total_pages: pages.length }) };
    },
    require(name) {
      if (name === "next/image") return function MockImage(props) {
        const imageProps = { ...props };
        delete imageProps.fill;
        return React.createElement("img", imageProps);
      };
      if (name === "next/link") return function MockLink(props) { return React.createElement("a", props); };
      if (name === "@/features/store/store-provider") return { useStore: () => ({ content: { customerReviews: localReviews, videoReviews: [] } }) };
      return require(name);
    },
  });
  vm.runInContext(bundle, context);
  return { ...context.module.exports, calls };
}

test("only featured AND explicitly verified published reviews are returned, in selected order", async () => {
  const env = fixture({ ids: ["older", "unverified", "newer", "removed"], pages: [
    [review("newer"), review("unselected"), review("unverified", { verified_buyer: false })],
    [review("older", { rating: 2 })],
  ] });
  const reviews = await env.getFeaturedJudgemeReviews();
  assert.deepEqual(Array.from(reviews, (review) => review.id), ["judgeme-older", "judgeme-newer"]);
  assert.equal(reviews[0].rating, 2, "manual selection must not be restricted to high ratings");
  assert.ok(reviews.every((review) => review.verificationSource === "judgeme"));
  assert.equal(env.calls.length, 3);
  assert.ok(env.calls.every(({ options }) => options.next.revalidate === 300));
});

test("empty selection, disabled integration and failures never fall back to local reviews", async () => {
  for (const options of [{}, { enabled: false }, { fail: true, ids: ["one"] }]) {
    const env = fixture(options);
    assert.equal((await env.getFeaturedJudgemeReviews()).length, 0);
    assert.ok(env.calls.length <= 1);
  }
});

test("stops fetching once all selected reviews have been checked", async () => {
  const env = fixture({ ids: ["one", "two"], pages: [[review("one"), review("two", { verified_buyer: false })], [], []] });
  assert.equal((await env.getFeaturedJudgemeReviews()).length, 1);
  assert.equal(env.calls.length, 2);
});

test("rejects broken pagination instead of treating repeated pages as complete", async () => {
  const env = fixture({ ids: ["one"], pages: [[], [review("one")]], responsePage: 1 });
  assert.equal((await env.getFeaturedJudgemeReviews()).length, 0);
});

test("missing, string and unverified flags cannot produce a verified card", () => {
  const env = fixture();
  for (const verified_buyer of [false, undefined, "false", "true", 1]) {
    assert.equal(env.mapFeaturedJudgemeReview(review("one", { verified_buyer })), null);
  }
  for (const rating of [0, 6, 2.5, "invalid"]) assert.equal(env.mapFeaturedJudgemeReview(review("one", { rating })), null);
  assert.equal(env.mapFeaturedJudgemeReview(review("one", { body: " " })), null);
});

test("deduplicates selection and preserves anonymity without accepting unsafe product links", () => {
  const env = fixture();
  assert.deepEqual(Array.from(env.readFeaturedReviewIds(carousel(["one", "one", "two"]))), ["one", "two"]);
  const mapped = env.mapFeaturedJudgemeReview(review("one", {
    is_anonymous_reviewer: true, product_url: "https://untrusted.example/products/amla",
    title: "<script>alert(1)</script>Safe &amp; plain", body: undefined, body_html: "<p>Review text</p>",
  }));
  assert.equal(mapped.author, "Anonymous");
  assert.equal(mapped.productSlug, "");
  assert.equal(mapped.headline, "Safe & plain");
  assert.equal(mapped.quote, "Review text");
});

test("homepage renders eight selected Judge.me cards and does not use local verified flags", async () => {
  const ids = Array.from({ length: 10 }, (_, index) => `review-${index}`);
  const env = fixture({ ids, pages: [ids.map((id) => review(id))], localReviews: [{ ...review("local"), author: "Local reviewer", quote: "Local text", verified: true }] });
  const reviews = await env.getFeaturedJudgemeReviews();
  const html = renderToStaticMarkup(React.createElement(env.VideoReviewsSection, { featuredReviews: reviews }));
  assert.equal((html.match(/Verified by Judge.me/g) || []).length, 8);
  assert.doesNotMatch(html, /Local reviewer/);
  assert.equal(renderToStaticMarkup(React.createElement(env.VideoReviewsSection)), "");
  const localCard = renderToStaticMarkup(React.createElement(env.ReviewCard, { review: { ...reviews[0], verificationSource: undefined } }));
  assert.match(localCard, /Verified purchase/);
  assert.doesNotMatch(localCard, /Verified by Judge.me/);
});
