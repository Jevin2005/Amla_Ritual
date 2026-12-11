import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/customer-auth-setup.mjs", import.meta.url));
const secret = Buffer.alloc(32, 42).toString("base64");

function check(siteUrl) {
  const result = spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: { ...process.env, SITE_URL: siteUrl, SHOPIFY_STORE_DOMAIN: "setup-test.myshopify.com",
      SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID: "setup-test-client", SHOPIFY_CUSTOMER_SESSION_SECRET: secret },
  });
  assert.equal(result.error, undefined);
  const output = `${result.stdout}${result.stderr}`;
  assert.ok(!output.includes(secret), "never print the private session key");
  return { status: result.status, output };
}

test("setup prints exact HTTPS callback and browser address for registration", () => {
  const result = check("https://customer-verification.example/");
  assert.equal(result.status, 0);
  assert.match(result.output, /Callback URL: https:\/\/customer-verification\.example\/api\/customer-account\/callback/);
  assert.match(result.output, /Open the tracking page at: https:\/\/customer-verification\.example\/track-order/);
  assert.match(result.output, /does not prove Shopify client registration/);
});

for (const siteUrl of ["http://localhost:3000", "https://localhost:3000", "https://app.localhost.",
  "https://127.0.0.1:3000", "https://[::1]:3000", "http://customer-verification.example"]) {
  test(`setup rejects unsupported Shopify callback origin: ${siteUrl}`, () => {
    const result = check(siteUrl);
    assert.equal(result.status, 1);
    assert.match(result.output, /Shopify does not accept HTTP or localhost callbacks/);
    assert.ok(!result.output.includes("Required customer authentication settings are present"));
  });
}

for (const siteUrl of ["not-a-url-private-value", "https://user:private-value@example.com",
  "https://example.com?token=private-value"]) {
  test("setup rejects malformed or credential-bearing origins without echoing them", () => {
    const result = check(siteUrl);
    assert.equal(result.status, 1);
    assert.ok(!result.output.includes("private-value"));
    assert.match(result.output, /SITE_URL must be/);
  });
}
