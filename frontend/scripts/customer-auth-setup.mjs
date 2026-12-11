import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { loadEnvConfig } = require("@next/env");
const frontend = fileURLToPath(new URL("../", import.meta.url));
const envPath = fileURLToPath(new URL("../.env.local", import.meta.url));
const initialize = process.argv.includes("--init");

// Never print environment values, credentials, or generated session secrets.
loadEnvConfig(frontend, true, { info() {}, error() {} });
if (initialize && !process.env.SHOPIFY_CUSTOMER_SESSION_SECRET?.trim()) {
  const existing = await readFile(envPath, "utf8").catch((error) => {
    if (error.code === "ENOENT") return "";
    throw error;
  });
  const secret = randomBytes(32).toString("base64");
  const line = `SHOPIFY_CUSTOMER_SESSION_SECRET=${secret}`;
  const updated = /^SHOPIFY_CUSTOMER_SESSION_SECRET\s*=/m.test(existing)
    ? existing.replace(/^SHOPIFY_CUSTOMER_SESSION_SECRET\s*=.*$/m, line)
    : `${existing}${existing.endsWith("\n") || !existing ? "" : "\n"}\n# Encrypts customer verification sessions; keep private.\n${line}\n`;
  await writeFile(envPath, updated, { mode: 0o600 });
  process.env.SHOPIFY_CUSTOMER_SESSION_SECRET = secret;
  console.log("Created a private session-encryption key in frontend/.env.local.");
}

const missing = ["SITE_URL", "SHOPIFY_STORE_DOMAIN", "SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID", "SHOPIFY_CUSTOMER_SESSION_SECRET"]
  .filter((name) => !process.env[name]?.trim());
if (missing.length) {
  console.error(`Missing configuration: ${missing.join(", ")}`);
  console.error("See docs/customer-tracking-verification.txt. No credentials were printed.");
  process.exitCode = 1;
} else try {
  let origin;
  try { origin = new URL(process.env.SITE_URL.trim()); }
  catch { throw new Error("SITE_URL must be a valid HTTPS origin without a path, query or credentials."); }
  const secret = process.env.SHOPIFY_CUSTOMER_SESSION_SECRET.trim();
  const hostname = origin.hostname.replace(/\.$/, "");
  if (origin.protocol !== "https:" || hostname === "localhost" || hostname.endsWith(".localhost") ||
      hostname === "[::1]" || /^127\./.test(hostname)) {
    throw new Error("Shopify does not accept HTTP or localhost callbacks. Use an HTTPS tunnel or staging address as SITE_URL, register its /api/customer-account/callback URL in Shopify, and open the app at that HTTPS address.");
  }
  if (origin.pathname !== "/" || origin.search || origin.hash || origin.username || origin.password) {
    throw new Error("SITE_URL must be an HTTPS origin without a path, query or credentials.");
  }
  if (!/^[A-Za-z0-9+/]{43}=$/.test(secret) || Buffer.from(secret, "base64").length !== 32) {
    throw new Error("SHOPIFY_CUSTOMER_SESSION_SECRET must be 32 random bytes encoded as base64.");
  }
  console.log("Required customer authentication settings are present (values kept private).");
  console.log(`Shopify allowed Callback URL: ${origin.origin}/api/customer-account/callback`);
  console.log(`Shopify Javascript origin (for web public clients): ${origin.origin}`);
  console.log(`Open the tracking page at: ${origin.origin}/track-order`);
  console.log("This check does not prove Shopify client registration or a completed customer sign-in.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Customer authentication configuration is invalid.");
  process.exitCode = 1;
}
