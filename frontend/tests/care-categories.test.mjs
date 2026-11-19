import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { fileURLToPath } from "node:url";

const bundle = buildSync({
  stdin: { contents: 'export * from "./src/domain/catalog/care-categories"; export { products } from "./src/domain/catalog/products";', resolveDir: fileURLToPath(new URL("../", import.meta.url)) },
  bundle: true, platform: "node", format: "esm", write: false,
}).outputFiles[0].text;
const { products, getCareCategory, productsForCareTopic } = await import(`data:text/javascript;base64,${Buffer.from(bundle).toString("base64")}`);

test("category guides show only the matching products present in the catalog", () => {
  assert.equal(productsForCareTopic(products, "all").length, 6);
  assert.equal(productsForCareTopic(products, "hair").length, 5);
  assert.equal(productsForCareTopic(products, "skin").length, 4);
  assert.equal(productsForCareTopic(products, "body").length, 2);
  assert.deepEqual(productsForCareTopic(products, "colour").map(({ profile }) => profile.name), ["Indigo"]);
  assert.deepEqual(productsForCareTopic([], "skin"), []);
  const one = products.filter((product) => product.slug === "amla-powder");
  assert.equal(productsForCareTopic(one, "skin").length, 1);
  assert.equal(productsForCareTopic(one, "body").length, 0);
});

test("a renamed live herb keeps its guide, while a blend or unknown product cannot inherit it", () => {
  const amla = products.find((product) => product.slug === "amla-powder");
  const renamed = { ...amla, id: "gid://shopify/Product/8494763311290", slug: "new-amla-name" };
  const entries = productsForCareTopic([
    renamed,
    { ...amla, id: "gid://shopify/Product/unknown" },
    { ...amla, tags: ["combo"] },
  ], "skin");
  assert.equal(entries.length, 1);
  assert.equal(entries[0].product.slug, "new-amla-name");
  assert.equal(entries[0].profile.topic, "hair");
});

test("skin and body guides retain research distinctions and reject invalid routes", () => {
  for (const topic of ["skin", "body"]) {
    assert.equal(getCareCategory(topic).kind, "Ingredient research");
    for (const { profile } of productsForCareTopic(products, topic)) {
      assert.ok(profile.research.some((item) => item.topic === topic && item.limitation && item.sourceUrl));
    }
  }
  assert.equal(getCareCategory("medicine"), undefined);
  assert.equal(getCareCategory("SKIN"), undefined);
});
