import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { createRequire } from "node:module";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const code = buildSync({
  entryPoints: [fileURLToPath(new URL("../src/lib/policy-document.ts", import.meta.url))],
  bundle: true, platform: "node", format: "cjs", write: false, packages: "external",
}).outputFiles[0].text;
const context = vm.createContext({ module: { exports: {} }, require });
vm.runInContext(code, context);
const { preparePolicyDocument } = context.module.exports;

test("published policy headings have unique anchors without losing wording or list structure", () => {
  const policy = preparePolicyDocument('<p>Last updated: October 31, 2026</p><h2>Orders &amp; delivery</h2><ul><li><strong>Thirty days</strong> after delivery.</li></ul><h2>Orders &amp; delivery</h2><p>Your statutory rights remain.</p>');
  assert.equal(policy.headings.length, 2);
  assert.equal(policy.headings[0].title, "Orders & delivery");
  assert.notEqual(policy.headings[0].id, policy.headings[1].id);
  for (const heading of policy.headings) assert.ok(policy.html.includes(`id="${heading.id}"`));
  assert.ok(policy.html.includes('<ul><li><strong>Thirty days</strong> after delivery.</li></ul>'));
  assert.ok(policy.html.includes("Your statutory rights remain."));
  assert.ok(policy.html.includes("Last updated: October 31, 2026"));
});

test("merchant HTML cannot introduce executable elements, attributes or encoded script links", () => {
  const policy = preparePolicyDocument('<script>alert(1)</script><style>body{display:none}</style><iframe src="https://bad.test"></iframe><h2 id="main-content" onclick="alert(1)">Help</h2><p onmouseover="alert(1)">Content<img src=x onerror=alert(1)></p><a href="jav&#97;script:alert(1)">Bad</a><a href="//bad.test">Protocol-relative</a>');
  assert.doesNotMatch(policy.html, /script|iframe|style|onclick|onmouseover|onerror|javascript|bad\.test|id="main-content"/i);
  assert.ok(policy.html.includes("Content"));
});

test("safe policy and support links survive and extra page headings become section headings", () => {
  const policy = preparePolicyDocument('<h1>Privacy &#38; choices</h1><h2><em>Contact</em>&nbsp;us</h2><a href="https://checkout.naturemist.shop/policies/privacy-policy">Policy</a><a href="mailto:care@example.test">Email</a><a href="tel:+919662060204">Phone</a>');
  assert.equal(policy.headings[0].title, "Privacy & choices");
  assert.equal(policy.headings[1].title, "Contact us");
  assert.doesNotMatch(policy.html, /<h1/);
  assert.ok(policy.html.includes('href="https://checkout.naturemist.shop/policies/privacy-policy"'));
  assert.ok(policy.html.includes('href="mailto:care@example.test"'));
  assert.ok(policy.html.includes('href="tel:+919662060204"'));
});
