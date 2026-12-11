import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { EncryptJWT, SignJWT, exportJWK, generateKeyPair, jwtDecrypt } from "jose";

const bundle = await build({
  stdin: {
    contents: 'export * from "./lib/shopify/customer-auth"; export {normalizeTrackingReference} from "./lib/shopify/order-reference";',
    resolveDir: fileURLToPath(new URL("../src/", import.meta.url)), loader: "ts",
  },
  bundle: true, platform: "node", format: "esm", write: false,
});
const moduleUrl = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`;
const { normalizeTrackingReference } = await import(moduleUrl);
let instance = 0;
const origin = "https://www.naturemist.shop";
const domain = "test-shop.myshopify.com";
const clientId = "test-customer-client";
const key = Buffer.alloc(32, 71);
const issuer = "https://shopify.com/authentication/12345";
const authorizationEndpoint = `${issuer}/oauth/authorize`;
const tokenEndpoint = `${issuer}/oauth/token`;
const jwksUri = `${issuer}/.well-known/jwks.json`;
const graphqlEndpoint = "https://shopify.com/12345/account/customer/api/2026-10/graphql";
const keyPair = await generateKeyPair("ES256", { extractable: true });
const wrongKeyPair = await generateKeyPair("ES256", { extractable: true });
const publicKey = { ...await exportJWK(keyPair.publicKey), kid: "test-key", alg: "ES256", use: "sig" };
const sessionName = "__Host-naturemist_customer_session";
const pendingName = "__Host-naturemist_customer_pending";

const env = {
  NODE_ENV: "test", SITE_URL: origin, SHOPIFY_STORE_DOMAIN: domain,
  SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID: clientId,
  SHOPIFY_CUSTOMER_SESSION_SECRET: key.toString("base64"),
  SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET: undefined,
  SHOPIFY_CUSTOMER_ACCOUNT_DOMAIN: undefined,
  SHOPIFY_CUSTOMER_ACCOUNT_API_VERSION: undefined,
};

function post(path, body = {}, headers = {}, requestOrigin = origin) {
  return new Request(`${requestOrigin}${path}`, { method: "POST", headers: {
    Origin: requestOrigin, "Content-Type": "application/json", "Sec-Fetch-Site": "same-origin", ...headers,
  }, body: typeof body === "string" ? body : JSON.stringify(body) });
}

function responseCookie(response, name) {
  const value = response.headers.getSetCookie().find((entry) => entry.startsWith(`${name}=`));
  assert.ok(value, `Expected ${name} cookie`);
  return value.split(";")[0];
}

async function harness(t, overrides = {}) {
  const requestOrigin = overrides.env?.SITE_URL || origin;
  const previousEnv = Object.fromEntries(Object.keys(env).map((name) => [name, process.env[name]]));
  for (const [name, value] of Object.entries({ ...env, ...(overrides.env || {}) })) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
  const previousFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = previousFetch;
    for (const [name, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  });
  const calls = [];
  const usedCodes = new Set();
  let authUrl;
  const api = await import(`${moduleUrl}#case-${instance++}`);
  globalThis.fetch = async (input, options = {}) => {
    const url = String(input);
    calls.push({ url, options });
    assert.equal(options.cache, "no-store");
    assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit");
    if (overrides.fetch) return overrides.fetch(url, options);
    if (url.endsWith("/.well-known/openid-configuration")) return Response.json({
      authorization_endpoint: authorizationEndpoint, token_endpoint: tokenEndpoint,
      issuer, jwks_uri: jwksUri, id_token_signing_alg_values_supported: ["RS256", "ES256"], ...(overrides.openid || {}),
    });
    if (url.endsWith("/.well-known/customer-account-api")) return Response.json({ graphql_api: graphqlEndpoint, ...(overrides.discovery || {}) });
    if (url === tokenEndpoint) {
      const code = options.body.get("code");
      if (usedCodes.has(code)) return Response.json({ error: "invalid_grant" }, { status: 400 });
      usedCodes.add(code);
      const now = Math.floor(Date.now() / 1000);
      const claims = { iss: issuer, aud: clientId, sub: "gid://shopify/Customer/42",
        nonce: authUrl?.searchParams.get("nonce"), iat: now, exp: now + 3600, ...(overrides.claims || {}) };
      const idToken = await new SignJWT(claims).setProtectedHeader({ alg: "ES256", kid: "test-key" })
        .sign(overrides.wrongSignature ? wrongKeyPair.privateKey : keyPair.privateKey);
      return Response.json({ access_token: "customer-private-access-token", id_token: idToken,
        expires_in: 3600, refresh_token: "must-not-be-stored", ...(overrides.tokens || {}) });
    }
    if (url === jwksUri) return Response.json({ keys: [publicKey] });
    if (url.endsWith("/graphql")) return Response.json(overrides.graphql || { data: { order: { id: "gid://shopify/Order/1234567890123" } } }, { status: overrides.graphqlStatus || 200 });
    throw new Error(`Unexpected network request: ${url}`);
  };
  async function start(returnTo = "/track-order?ref=1234567890123") {
    const response = await api.customerLogin(post("/api/customer-account/login", { returnTo }, {}, requestOrigin));
    const body = await response.clone().json();
    if (body.url) authUrl = new URL(body.url);
    return { response, body, url: authUrl, cookie: response.ok ? responseCookie(response, pendingName) : null };
  }
  async function complete(started, extra = {}) {
    const url = new URL(`${requestOrigin}/api/customer-account/callback`);
    url.searchParams.set("code", "single-use-authorization-code");
    url.searchParams.set("state", started.url.searchParams.get("state"));
    for (const [name, value] of Object.entries(extra)) url.searchParams.set(name, value);
    return api.customerCallback(new Request(url, { headers: { cookie: started.cookie } }));
  }
  return { api, calls, start, complete };
}

async function encryptedCookie(purpose, payload = {}, expires = Math.floor(Date.now() / 1000) + 300) {
  return new EncryptJWT({ purpose, shopDomain: domain, ...payload })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM", typ: "JWT" })
    .setIssuer(origin).setAudience(clientId).setIssuedAt(Math.floor(Date.now() / 1000) - 1)
    .setExpirationTime(expires).encrypt(key);
}

test("order reference normalization distinguishes customer order names from legacy IDs", () => {
  for (const [input, expected] of [
    ["#9999", "#9999"], ["9999", "#9999"], ["1", "#1"], ["1234", "#1234"],
    ["Order number: #9999", "#9999"], ["Order no. 9999", "#9999"],
    ["1234567890", "1234567890"], ["#1234567890", "#1234567890"],
    ["12345678901234567890", "12345678901234567890"], ["#12345678901234567890", "#12345678901234567890"],
    [" ID: #123 4567890123 ", "1234567890123"], ["ref: 1234567890123", "1234567890123"],
    ["NM-9999", "NM-9999"], ["_Store1001", "_Store1001"], ["#NM-9999", "#NM-9999"],
    [`${"N".repeat(63)}9`, `${"N".repeat(63)}9`],
  ]) assert.equal(normalizeTrackingReference(input), expected, JSON.stringify(input));
});

test("order references reject zeroes, invalid lengths, control characters and search/query syntax", () => {
  for (const input of [
    undefined, null, 9999, {}, [], "", " ", "#", "0", "#0", "0000", "#09999", "09999",
    "0000000000000", "123456789012345678901", "#123456789012345678901", `${"N".repeat(64)}9`, "x".repeat(81),
    "ID:9999", "ref:#9999", "order-only", "#9999\n", "#9999\r", "#9999\t", "#9999\0", "#9999\u007f",
    "%239999", "%25239999", "#9999&reference=#8888", '#9999" OR status:open', "name:9999",
    "9999/../../admin", "https://attacker.example/9999", "#9999?redirect=1", "9999=8888", "9999#8888",
  ]) assert.equal(normalizeTrackingReference(input), null, JSON.stringify(input));
});

test("login uses fresh cryptographic state, nonce and PKCE with a fixed callback", async (t) => {
  const h = await harness(t);
  const first = await h.start();
  const second = await h.start();
  assert.equal(first.response.status, 200);
  assert.equal(first.url.origin + first.url.pathname, authorizationEndpoint);
  assert.equal(first.url.searchParams.get("redirect_uri"), `${origin}/api/customer-account/callback`);
  assert.equal(first.url.searchParams.get("scope"), "openid email customer-account-api:full");
  assert.equal(first.url.searchParams.get("code_challenge_method"), "S256");
  for (const name of ["state", "nonce", "code_challenge"]) {
    assert.match(first.url.searchParams.get(name), /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(first.url.searchParams.get(name), second.url.searchParams.get(name));
  }
  assert.ok(!first.body.url.includes("1234567890123"), "order IDs stay in the encrypted pending cookie");
  assert.match(first.response.headers.get("cache-control"), /no-store/);
  assert.match(first.response.headers.getSetCookie()[0], /HttpOnly; SameSite=Lax; Max-Age=600; Secure/);
  assert.ok(!first.response.headers.getSetCookie()[0].includes("Domain="));
  assert.ok(!JSON.stringify(first.body).includes("verifier"));
});

test("valid callback checks PKCE and creates an encrypted, bounded customer session", async (t) => {
  const h = await harness(t);
  const started = await h.start("/shop/amla-powder?review=true");
  const response = await h.complete(started);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), `${origin}/shop/amla-powder?review=true`);
  assert.match(responseCookie(response, pendingName), /=\s*$/);
  const cookie = responseCookie(response, sessionName);
  assert.ok(!cookie.includes("customer-private-access-token"));
  assert.ok(cookie.length < 3800);
  assert.deepEqual(await h.api.getCustomerSession(new Request(`${origin}/api/track-order`, { headers: { cookie } })), { accessToken: "customer-private-access-token" });
  const { payload } = await jwtDecrypt(cookie.slice(cookie.indexOf("=") + 1), key);
  assert.equal(payload.refresh_token, undefined);
  assert.equal(payload.id_token, undefined);
  assert.ok(payload.exp - payload.iat <= 3600);
  const exchange = h.calls.find((call) => call.url === tokenEndpoint);
  assert.equal(exchange.options.body.get("redirect_uri"), `${origin}/api/customer-account/callback`);
  assert.equal(createHash("sha256").update(exchange.options.body.get("code_verifier")).digest("base64url"), started.url.searchParams.get("code_challenge"));
  assert.equal(exchange.options.headers.Authorization, undefined);
});

test("host and forwarding headers cannot change callback or return destination", async (t) => {
  const h = await harness(t);
  const response = await h.api.customerLogin(post("/api/customer-account/login", { returnTo: "/reviews" }, {
    Host: "attacker.example", "X-Forwarded-Host": "attacker.example", "X-Forwarded-Proto": "http",
  }));
  const body = await response.json();
  assert.equal(new URL(body.url).searchParams.get("redirect_uri"), `${origin}/api/customer-account/callback`);
});

test("external, ambiguous and unexpected return paths are rejected before network access", async (t) => {
  const h = await harness(t);
  for (const returnTo of [
    "https://attacker.example", "//attacker.example", "/\\attacker.example", "/admin", "/shop/../admin",
    "/track-order?ref=not%20an%20order", "/track-order?ref=0000000000", "/track-order?ref=123456789012345678901",
    "/track-order?ref=#9999", "/track-order?ref=%25239999", "/track-order?ref=%239999%26redirect%3Dhttps%3A%2F%2Fattacker.example",
    "/track-order?ref=%239999%22%20OR%20status%3Aopen", "/track-order?ref=%239999%0A", "/track-order?ref=%239999%00",
    "/track-order?ref=%239999&ref=%238888", "/track-order?ref=%239999&reference=%238888",
    "/track-order?ref=1234567890123&ref=1234567890124", "/track-order?ref=1234567890123&reference=1234567890124",
    "/track-order?ref=%239999&redirect=https://attacker.example", "/track-order?ref=%239999#//attacker.example",
    "/shop/amla?review=false", "/shop/amla?redirect=https://attacker.example", "/reviews#//attacker.example",
  ]) {
    assert.equal((await h.start(returnTo)).response.status, 400, returnTo);
  }
  assert.equal(h.calls.length, 0);
});

for (const [reference, expected] of [
  ["#9999", "#9999"],
  ["9999", "#9999"],
  ["1234", "#1234"],
  ["NM-9999", "NM-9999"],
  ["_Store1001", "_Store1001"],
  ["#1234567890123", "#1234567890123"],
  [" ID: #123 4567890123 ", "1234567890123"],
]) {
  test(`the signed login callback returns to the canonical order reference ${reference.trim()}`, async (t) => {
    const h = await harness(t);
    const started = await h.start(`/track-order?ref=${encodeURIComponent(reference)}`);
    assert.equal(started.response.status, 200);
    const { payload } = await jwtDecrypt(started.cookie.slice(started.cookie.indexOf("=") + 1), key);
    const expectedPath = `/track-order?ref=${encodeURIComponent(expected)}`;
    assert.equal(payload.returnTo, expectedPath, "The encrypted login state stores a validated canonical return path");
    assert.ok(!started.url.searchParams.has("ref"), "Order references do not become provider authorization parameters");
    const completed = await h.complete(started);
    assert.equal(completed.status, 303);
    assert.equal(completed.headers.get("location"), `${origin}${expectedPath}`);
    assert.equal(new URL(completed.headers.get("location")).hash, "", "The order-number hash remains query data");
    assert.ok(responseCookie(completed, sessionName).length > sessionName.length + 1);
  });
}

test("callback revalidates even encrypted return paths before exchanging an authorization code", async (t) => {
  const h = await harness(t);
  const state = "s".repeat(43);
  for (const returnTo of [
    "/track-order?ref=#9999", "/track-order?ref=%25239999", "/track-order?ref=%239999&ref=%238888",
    "/track-order?ref=%239999%26reference%3D%238888", "https://attacker.example/track-order?ref=%239999",
  ]) {
    const value = await encryptedCookie("pending", {
      state, nonce: "n".repeat(43), verifier: "v".repeat(43), returnTo,
    });
    const response = await h.api.customerCallback(new Request(`${origin}/api/customer-account/callback?code=unused&state=${state}`, {
      headers: { cookie: `${pendingName}=${value}` },
    }));
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("location"), `${origin}/track-order?authError=verification_failed`);
    assert.ok(!response.headers.getSetCookie().some(entry => entry.startsWith(`${sessionName}=`)), "An invalid callback must not establish a session");
  }
  assert.equal(h.calls.length, 0, "Unsafe pending destinations fail before token exchange or discovery");
});

test("cross-site and missing-origin login/logout requests fail before network access", async (t) => {
  const h = await harness(t);
  for (const headers of [{ Origin: "https://attacker.example" }, { Origin: "null" }, { "Sec-Fetch-Site": "cross-site" }, { "Sec-Fetch-Site": "same-site" }]) {
    assert.equal((await h.api.customerLogin(post("/api/customer-account/login", {}, headers))).status, 403);
    assert.equal((await h.api.customerLogout(post("/api/customer-account/logout", {}, headers))).status, 403);
  }
  assert.equal((await h.api.customerLogin(new Request(`${origin}/api/customer-account/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }))).status, 403);
  assert.equal(h.calls.length, 0);
});

test("login rejects malformed, oversized and wrong-type bodies", async (t) => {
  const h = await harness(t);
  assert.equal((await h.api.customerLogin(post("/api/customer-account/login", "{"))).status, 400);
  assert.equal((await h.api.customerLogin(post("/api/customer-account/login", "[]"))).status, 400);
  assert.equal((await h.api.customerLogin(post("/api/customer-account/login", "x".repeat(2050)))).status, 413);
  assert.equal((await h.api.customerLogin(post("/api/customer-account/login", {}, { "Content-Type": "text/plain" }))).status, 415);
  assert.equal((await h.api.customerLogin(post("/api/customer-account/login", { email: "victim@example.com" }))).status, 400);
  assert.equal(h.calls.length, 0);
});

for (const change of [
  { SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID: undefined }, { SHOPIFY_CUSTOMER_SESSION_SECRET: "weak" },
  { SITE_URL: "https://www.naturemist.shop/attacker/path" }, { SHOPIFY_STORE_DOMAIN: "attacker.example" },
  { SITE_URL: "http://naturemist.shop" }, { SHOPIFY_CUSTOMER_ACCOUNT_DOMAIN: "127.0.0.1" },
  { SHOPIFY_CUSTOMER_ACCOUNT_API_VERSION: "../../admin" },
]) {
  test(`incomplete or unsafe configuration fails closed: ${Object.keys(change)[0]}=${String(Object.values(change)[0])}`, async (t) => {
    const h = await harness(t, { env: change });
    assert.equal(h.api.isCustomerAccountConfigured(), false);
    const response = await h.api.customerLogin(post("/api/customer-account/login"));
    assert.equal(response.status, 503);
    assert.equal(await h.api.getCustomerSession(new Request(origin)), null);
    assert.equal(h.calls.length, 0);
  });
}

for (const siteUrl of [
  "http://localhost:3000", "http://127.0.0.1:3000", "http://[::1]:3000",
  "https://localhost", "https://localhost.", "https://preview.localhost", "https://preview.localhost.",
  "https://127.0.0.1", "https://127.12.34.56", "https://127.1", "https://2130706433", "https://[::1]",
  "http://naturemist-preview.example",
]) {
  test(`development rejects unsupported Shopify callback origin before network or cookies: ${siteUrl}`, async (t) => {
    const h = await harness(t, { env: { NODE_ENV: "development", SITE_URL: siteUrl } });
    assert.equal(h.api.isCustomerAccountConfigured(), false);
    const responses = [
      await h.api.customerLogin(post("/api/customer-account/login", {}, {}, siteUrl)),
      await h.api.customerLogout(post("/api/customer-account/logout", {}, {}, siteUrl)),
      await h.api.customerCallback(new Request(`${siteUrl}/api/customer-account/callback?code=unused&state=unused`)),
    ];
    for (const response of responses) {
      assert.equal(response.status, 503);
      const body = await response.json();
      assert.equal(body.code, "CUSTOMER_AUTH_HTTPS_REQUIRED");
      assert.equal(body.success, false);
      assert.match(body.error, /HTTPS tunnel or staging address/);
      assert.match(body.error, /Set SITE_URL/);
      assert.match(body.error, /\/api\/customer-account\/callback/);
      assert.equal(body.url, undefined);
      assert.equal(response.headers.get("location"), null);
      assert.equal(response.headers.getSetCookie().length, 0);
      assert.match(response.headers.get("cache-control"), /no-store/);
    }
    assert.equal(await h.api.getCustomerSession(new Request(siteUrl)), null);
    assert.equal(h.calls.length, 0);
  });
}

for (const nodeEnv of ["production", "test"]) {
  test(`unsupported callback configuration exposes setup guidance only in development, not ${nodeEnv}`, async (t) => {
    const h = await harness(t, { env: { NODE_ENV: nodeEnv, SITE_URL: "http://localhost:3000" } });
    const response = await h.api.customerLogin(post("/api/customer-account/login"));
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.code, "CUSTOMER_AUTH_HTTPS_REQUIRED");
    assert.equal(body.error, "Customer verification is temporarily unavailable. Please try again.");
    assert.doesNotMatch(body.error, /SITE_URL|localhost|tunnel|callback/i);
    assert.equal(response.headers.getSetCookie().length, 0);
    assert.equal(h.calls.length, 0);
  });
}

test("development HTTPS tunnel uses its registered callback and Secure cookies while rejecting another origin", async (t) => {
  const tunnelOrigin = "https://naturemist-verification.trycloudflare.com";
  const h = await harness(t, { env: { NODE_ENV: "development", SITE_URL: tunnelOrigin } });
  assert.equal(h.api.isCustomerAccountConfigured(), true);
  const wrongOrigin = await h.api.customerLogin(post("/api/customer-account/login", {}, { Origin: origin }, tunnelOrigin));
  assert.equal(wrongOrigin.status, 403);
  assert.equal(wrongOrigin.headers.getSetCookie().length, 0);
  assert.equal(h.calls.length, 0);

  const started = await h.start();
  assert.equal(started.response.status, 200);
  assert.equal(started.url.searchParams.get("redirect_uri"), `${tunnelOrigin}/api/customer-account/callback`);
  assert.match(started.response.headers.getSetCookie()[0], /^__Host-naturemist_customer_pending=/);
  assert.match(started.response.headers.getSetCookie()[0], /; Secure$/);
  const completed = await h.complete(started);
  assert.equal(completed.status, 303);
  assert.equal(completed.headers.get("location"), `${tunnelOrigin}/track-order?ref=1234567890123`);
  const sessionCookie = responseCookie(completed, sessionName);
  const sessionHeader = completed.headers.getSetCookie().find(value => value.startsWith(`${sessionName}=`));
  assert.match(sessionHeader, /HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
  assert.deepEqual(await h.api.getCustomerSession(new Request(`${tunnelOrigin}/api/track-order`, { headers: { cookie: sessionCookie } })), { accessToken: "customer-private-access-token" });
  assert.equal(h.calls.find(call => call.url === tokenEndpoint).options.body.get("redirect_uri"), `${tunnelOrigin}/api/customer-account/callback`);
});

for (const field of ["authorization_endpoint", "token_endpoint", "issuer", "jwks_uri"]) {
  test(`untrusted discovered ${field} is rejected without sending credentials`, async (t) => {
    const h = await harness(t, { openid: { [field]: "https://attacker.example/steal" } });
    assert.equal((await h.start()).response.status, 503);
    assert.ok(h.calls.every((call) => call.url.startsWith(`https://${domain}/.well-known/`)));
  });
}

test("API discovery rejects other stores and cannot redirect tokens", async (t) => {
  const h = await harness(t, { discovery: { graphql_api: "https://other-store.myshopify.com/customer/api/2026-07/graphql" } });
  assert.equal((await h.start()).response.status, 503);
  assert.ok(h.calls.every((call) => call.url.startsWith(`https://${domain}/.well-known/`)));
});

test("missing, mismatched and expired pending state never reaches the token endpoint", async (t) => {
  const h = await harness(t);
  const started = await h.start();
  const badState = await h.complete(started, { state: "wrong-state" });
  assert.match(badState.headers.get("location"), /authError=verification_failed/);
  const noCookie = await h.api.customerCallback(new Request(`${origin}/api/customer-account/callback?code=x&state=${started.url.searchParams.get("state")}`));
  assert.match(noCookie.headers.get("location"), /authError=verification_failed/);
  const { payload } = await jwtDecrypt(started.cookie.split("=")[1], key);
  const expired = await encryptedCookie("pending", { state: payload.state, nonce: payload.nonce, verifier: payload.verifier, returnTo: payload.returnTo }, Math.floor(Date.now() / 1000) - 1);
  const expiredResponse = await h.complete({ ...started, cookie: `${pendingName}=${expired}` });
  assert.match(expiredResponse.headers.get("location"), /authError=verification_failed/);
  assert.ok(!h.calls.some((call) => call.url === tokenEndpoint));
});

test("callback failure does not expose provider errors or retain authentication cookies", async (t) => {
  const h = await harness(t);
  const started = await h.start("/reviews?review=true");
  const response = await h.complete(started, { error: "access_denied", error_description: "private@example.com secret-access-token" });
  assert.equal(response.headers.get("location"), `${origin}/reviews?review=true&authError=verification_failed`);
  assert.equal(responseCookie(response, sessionName), `${sessionName}=`);
  assert.equal(responseCookie(response, pendingName), `${pendingName}=`);
  assert.equal(await response.text(), "");
  assert.ok(!h.calls.some((call) => call.url === tokenEndpoint));
});

test("unsolicited and mismatched-state callbacks preserve an existing verified session without network access", async (t) => {
  const h = await harness(t);
  const existingSession = `${sessionName}=${await encryptedCookie("session", { accessToken: "existing-verified-token" })}`;
  const pendingCookie = `${pendingName}=${await encryptedCookie("pending", {
    state: "s".repeat(43), nonce: "n".repeat(43), verifier: "v".repeat(43), returnTo: "/track-order?ref=1234567890123",
  })}`;
  for (const [stateQuery, cookie] of [
    ["state=unsolicited", existingSession],
    ["state=wrong-state", `${existingSession}; ${pendingCookie}`],
    [`state=${"s".repeat(43)}&state=${"s".repeat(43)}`, `${existingSession}; ${pendingCookie}`],
  ]) {
    const response = await h.api.customerCallback(new Request(`${origin}/api/customer-account/callback?code=unsolicited-code&${stateQuery}`, {
      headers: { cookie },
    }));
    assert.equal(response.status, 303);
    assert.match(response.headers.get("location"), /authError=verification_failed/);
    assert.equal(responseCookie(response, pendingName), `${pendingName}=`);
    assert.ok(!response.headers.getSetCookie().some((value) => value.startsWith(`${sessionName}=`)));
    assert.deepEqual(await h.api.getCustomerSession(new Request(origin, { headers: { cookie: existingSession } })), { accessToken: "existing-verified-token" });
  }
  assert.equal(h.calls.length, 0);
});

for (const [label, overrides] of [
  ["wrong signature", { wrongSignature: true }],
  ["wrong issuer", { claims: { iss: "https://attacker.example" } }],
  ["wrong audience", { claims: { aud: "another-client" } }],
  ["wrong nonce", { claims: { nonce: "wrong-nonce" } }],
  ["wrong access token hash", { claims: { at_hash: "wrong-access-token-hash" } }],
  ["unadvertised signing algorithm", { openid: { id_token_signing_alg_values_supported: ["RS256"] } }],
  ["expired ID token", { claims: { exp: Math.floor(Date.now() / 1000) - 100 } }],
  ["wrong authorized party", { claims: { azp: "another-client" } }],
  ["multiple audiences without authorized party", { claims: { aud: [clientId, "other-client"] } }],
  ["expired access token", { tokens: { expires_in: 0 } }],
  ["oversized access token", { tokens: { access_token: "a".repeat(2501) } }],
]) {
  test(`callback rejects ${label}`, async (t) => {
    const h = await harness(t, overrides);
    const response = await h.complete(await h.start());
    assert.match(response.headers.get("location"), /authError=verification_failed/);
    assert.equal(responseCookie(response, sessionName), `${sessionName}=`);
  });
}

test("session expiry, tampering, cookie shadowing and purpose confusion all fail closed", async (t) => {
  const h = await harness(t);
  const valid = await encryptedCookie("session", { accessToken: "customer-private-access-token" });
  const expired = await encryptedCookie("session", { accessToken: "customer-private-access-token" }, Math.floor(Date.now() / 1000) - 1);
  const pending = await encryptedCookie("pending", { accessToken: "customer-private-access-token" });
  const crossShop = await encryptedCookie("session", { accessToken: "customer-private-access-token", shopDomain: "another.myshopify.com" });
  for (const cookie of [
    `${sessionName}=${valid.slice(0, 100)}x${valid.slice(101)}`,
    `${sessionName}=${expired}`, `${sessionName}=${pending}`, `${sessionName}=${crossShop}`,
    `${sessionName}=${valid}; ${sessionName}=${valid}`,
  ]) assert.equal(await h.api.getCustomerSession(new Request(origin, { headers: { cookie } })), null);
  assert.equal(h.calls.length, 0);
});

test("Customer API requests use only the scoped token and the pinned discovered endpoint", async (t) => {
  const h = await harness(t);
  const result = await h.api.customerAccountQuery("customer-private-access-token", "query Test { customer { id } }", { id: "example" });
  assert.ok(result.order);
  const call = h.calls.find((entry) => entry.url.endsWith("/graphql"));
  assert.equal(call.url, graphqlEndpoint.replace("2026-10", "2026-07"));
  assert.equal(call.options.headers.Authorization, "customer-private-access-token");
  assert.equal(call.options.headers["X-Shopify-Access-Token"], undefined);
  assert.equal(call.options.headers.Cookie, undefined);
});

for (const [label, overrides, status] of [
  ["HTTP unauthorized", { graphqlStatus: 401 }, 401],
  ["GraphQL unauthenticated", { graphql: { errors: [{ extensions: { code: "UNAUTHENTICATED" } }], data: { order: { secret: true } } } }, 401],
  ["partial GraphQL failure", { graphql: { errors: [{ message: "private-provider-detail" }], data: { order: { secret: true } } } }, 503],
  ["missing data", { graphql: {} }, 503],
]) {
  test(`Customer API rejects ${label} without exposing upstream details`, async (t) => {
    const h = await harness(t, overrides);
    await assert.rejects(h.api.customerAccountQuery("token", "query Test { customer { id } }"), (error) => {
      assert.equal(error.status, status);
      assert.ok(!error.message.includes("private-provider-detail"));
      return true;
    });
  });
}

test("confidential credentials stay on the server and are bound to the same PKCE exchange", async (t) => {
  const h = await harness(t, { env: { SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET: "confidential-client-secret" } });
  const started = await h.start();
  assert.ok(!JSON.stringify(started.body).includes("confidential-client-secret"));
  const response = await h.complete(started);
  assert.ok(!response.headers.get("location").includes("authError"));
  const exchange = h.calls.find((call) => call.url === tokenEndpoint);
  assert.equal(exchange.options.headers.Authorization, `Basic ${Buffer.from(`${clientId}:confidential-client-secret`).toString("base64")}`);
  assert.ok(exchange.options.body.get("code_verifier"));
});

test("logout clears app verification cookies without touching store/cart state", async (t) => {
  const h = await harness(t);
  const response = await h.api.customerLogout(post("/api/customer-account/logout"));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, customerAccountUrl: `https://${domain}/account` });
  assert.equal(response.headers.getSetCookie().length, 2);
  assert.equal(responseCookie(response, sessionName), `${sessionName}=`);
  assert.equal(responseCookie(response, pendingName), `${pendingName}=`);
  assert.ok(!response.headers.getSetCookie().some((cookie) => cookie.includes("cart")));
  assert.equal(h.calls.length, 0);
});

test("logout account link uses the validated store rather than request-supplied destinations", async (t) => {
  const h = await harness(t, { env: { SHOPIFY_CUSTOMER_ACCOUNT_DOMAIN: "custom-account.example" } });
  const response = await h.api.customerLogout(post("/api/customer-account/logout", {
    customerAccountUrl: "https://attacker.example", returnTo: "https://attacker.example",
  }, { Host: "attacker.example", "X-Forwarded-Host": "attacker.example" }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, customerAccountUrl: `https://${domain}/account` });
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.equal(h.calls.length, 0);
});

test("logout fails closed when customer authentication configuration is missing", async (t) => {
  const h = await harness(t, { env: { SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID: undefined } });
  const response = await h.api.customerLogout(post("/api/customer-account/logout"));
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.success, false);
  assert.equal(body.customerAccountUrl, undefined);
  assert.equal(response.headers.getSetCookie().length, 0);
  assert.equal(h.calls.length, 0);
});

test("callback issuer mismatch is rejected before exchanging the code", async (t) => {
  const h = await harness(t);
  const response = await h.complete(await h.start(), { iss: "https://attacker.example" });
  assert.match(response.headers.get("location"), /authError=verification_failed/);
  assert.ok(!h.calls.some((call) => call.url === tokenEndpoint));
});

test("a consumed authorization code cannot establish another session when replayed", async (t) => {
  const h = await harness(t);
  const started = await h.start();
  const first = await h.complete(started);
  assert.ok(!first.headers.get("location").includes("authError"));
  const replay = await h.complete(started);
  assert.match(replay.headers.get("location"), /authError=verification_failed/);
  assert.equal(responseCookie(replay, sessionName), `${sessionName}=`);
  assert.equal(h.calls.filter((call) => call.url === tokenEndpoint).length, 2);
});

test("OIDC issuer comparison preserves a provider's trailing slash exactly", async (t) => {
  const h = await harness(t, { openid: { issuer: `${issuer}/` }, claims: { iss: `${issuer}/` } });
  const response = await h.complete(await h.start());
  assert.ok(!response.headers.get("location").includes("authError"));
});

test("existing numeric order IDs up to twenty digits survive authentication unchanged", async (t) => {
  const h = await harness(t);
  const response = await h.complete(await h.start("/track-order?ref=12345678901234567890"));
  assert.equal(response.headers.get("location"), `${origin}/track-order?ref=12345678901234567890`);
});

test("upstream redirects never establish a session", async (t) => {
  const h = await harness(t, { fetch: async () => new Response(null, { status: 302, headers: { Location: "https://attacker.example" } }) });
  const response = (await h.start()).response;
  assert.equal(response.status, 503);
  assert.equal(response.headers.getSetCookie().length, 0);
});

test("oversized discovery documents fail before authorization starts", async (t) => {
  const h = await harness(t, { fetch: async () => Response.json({ padding: "x".repeat(70_000) }) });
  assert.equal((await h.start()).response.status, 503);
});

test("upstream network failures do not expose error details", async (t) => {
  const h = await harness(t, { fetch: async () => { throw new Error("private-provider-credential"); } });
  const response = (await h.start()).response;
  assert.equal(response.status, 503);
  assert.ok(!(await response.text()).includes("private-provider-credential"));
});
