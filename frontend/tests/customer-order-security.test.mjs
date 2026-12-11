import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { EncryptJWT } from "jose";
import { fileURLToPath } from "node:url";

// Exercise real routes, encrypted-session verification, parsing and GraphQL
// adapters. Only Shopify HTTP responses are replaced with test fixtures.
const frontend = fileURLToPath(new URL("../", import.meta.url));
const bundle = await build({
  stdin: { contents: `
    export { POST as track } from './src/app/api/shopify/track-order/route.ts';
    export { POST as alias } from './src/app/api/track-order/route.ts';
    export { POST as review } from './src/app/api/reviews/verify-buyer/route.ts';
  `, resolveDir: frontend },
  tsconfig: `${frontend}/tsconfig.json`, bundle: true, platform: "node", format: "esm", write: false,
});
const routes = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`);
const origin = "https://tracking-test.example";
const shop = "tracking-test.myshopify.com";
const client = "public-customer-client";
const key = new Uint8Array(32).fill(61);
const reference = "12345678901234";
const orderId = `gid://shopify/Order/${reference}`;
const customerId = "gid://shopify/Customer/100";
const productId = "gid://shopify/Product/900";
const connection = (nodes, hasNextPage = false, endCursor = null) => ({ nodes, pageInfo: { hasNextPage, endCursor } });
const item = (overrides = {}) => ({ id: "gid://shopify/LineItem/1", title: "Amla", quantity: 2,
  price: { amount: "100.00", currencyCode: "INR" }, productId, ...overrides });
function ownedOrder(overrides = {}) {
  return { customer: { id: customerId }, order: {
    id: orderId, name: "#9999", customer: { id: customerId }, createdAt: "2026-12-01T10:00:00Z", cancelledAt: null,
    financialStatus: "PAID", fulfillmentStatus: "FULFILLED", totalPrice: { amount: "200.00", currencyCode: "INR" },
    shippingAddress: { city: "Surat", province: "Gujarat", zip: "395001" },
    lineItems: connection([item()]),
    fulfillments: connection([{ id: "gid://shopify/Fulfillment/1", createdAt: "2026-12-02T10:00:00Z",
      updatedAt: "2026-12-03T10:00:00Z", status: "SUCCESS", latestShipmentStatus: "DELIVERED",
      estimatedDeliveryAt: null, trackingInformation: [{ company: "Delhivery", number: "TEST-AWB", url: "https://courier.example/TEST-AWB" }] }]),
    ...overrides,
  } };
}
function reviewCustomer(orders, hasNextPage = false, endCursor = null) {
  return { customer: { id: customerId, firstName: "Test", lastName: "Buyer",
    emailAddress: { emailAddress: "buyer@example.test" }, orders: connection(orders, hasNextPage, endCursor) } };
}
const namedOrder = (overrides = {}) => ({ id: orderId, name: "#9999", customer: { id: customerId }, ...overrides });
function namedOrders(orders, hasNextPage = false, endCursor = null, owner = customerId) {
  return { customer: { id: owner, orders: connection(orders, hasNextPage, endCursor) } };
}
const queryCalls = (calls) => calls.filter((call) => call.init.method === "POST").map((call) => JSON.parse(call.init.body));
async function cookie(overrides = {}, seconds = 300) {
  const now = Math.floor(Date.now() / 1000);
  const value = await new EncryptJWT({ purpose: "session", shopDomain: shop, accessToken: "customer-token", ...overrides })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM", typ: "JWT" }).setIssuer(origin).setAudience(client)
    .setIssuedAt(now - 1).setExpirationTime(now + seconds).encrypt(key);
  return `__Host-naturemist_customer_session=${value}`;
}
function request(path, body, session, options = {}) {
  return new Request(`${origin}${path}`, { method: "POST", headers: {
    Origin: origin, "Content-Type": "application/json", "Sec-Fetch-Site": "same-origin",
    ...(session ? { Cookie: session } : {}), ...options.headers,
  }, body: options.rawBody ?? JSON.stringify(body) });
}
function harness(t, queue = []) {
  const env = { NODE_ENV: "production", SITE_URL: origin, SHOPIFY_STORE_DOMAIN: shop,
    SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID: client, SHOPIFY_CUSTOMER_SESSION_SECRET: Buffer.from(key).toString("base64"),
    SHOPIFY_CUSTOMER_ACCOUNT_API_VERSION: "2026-07", SHOPIFY_CUSTOMER_ACCOUNT_DOMAIN: "",
    SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET: "" };
  const previous = Object.fromEntries(Object.keys(env).map((name) => [name, process.env[name]]));
  Object.assign(process.env, env);
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    assert.equal(init.cache, "no-store");
    assert.equal(init.redirect, "error");
    if (String(url).endsWith("/.well-known/openid-configuration")) return Response.json({
      authorization_endpoint: "https://shopify.com/authentication/123/oauth/authorize",
      token_endpoint: "https://shopify.com/authentication/123/oauth/token",
      issuer: "https://shopify.com/authentication/123",
      jwks_uri: "https://shopify.com/authentication/123/.well-known/jwks.json",
      id_token_signing_alg_values_supported: ["RS256"],
    });
    if (String(url).endsWith("/.well-known/customer-account-api")) return Response.json({
      graphql_api: "https://shopify.com/123/account/customer/api/2026-10/graphql",
    });
    assert.equal(String(url), "https://shopify.com/123/account/customer/api/2026-07/graphql");
    assert.equal(init.headers.Authorization, "customer-token");
    assert.ok(queue.length, "Unexpected private order lookup");
    const next = queue.shift();
    if (next instanceof Error) throw next;
    if (next instanceof Response) return next;
    return Response.json({ data: next });
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  });
  return calls;
}
function privateResponse(response) {
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
}

for (const route of ["track", "alias"]) {
  test(`${route}: an ID alone cannot read private order data`, async (t) => {
    const calls = harness(t);
    for (const value of [reference, "#9999"]) {
      const response = await routes[route](request("/api/track-order", { reference: value }));
      assert.equal(response.status, 401);
      assert.equal((await response.json()).authenticationRequired, true);
      privateResponse(response);
    }
    assert.equal(calls.length, 0);
  });
}
test("forged, expired, wrong-purpose and cross-shop cookies are rejected before any lookup", async (t) => {
  const calls = harness(t);
  for (const session of ["__Host-naturemist_customer_session=forged", await cookie({}, -60),
    await cookie({ purpose: "pending" }), await cookie({ shopDomain: "other.myshopify.com" })]) {
    const response = await routes.track(request("/api/track-order", { reference }, session));
    assert.equal(response.status, 401);
    privateResponse(response);
  }
  assert.equal(calls.length, 0);
});
test("unconfigured verification fails closed without an Admin API fallback", async (t) => {
  const calls = harness(t);
  delete process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID;
  const response = await routes.track(request("/api/track-order", { reference }, await cookie()));
  assert.equal(response.status, 503);
  privateResponse(response);
  assert.equal(calls.length, 0);
});
test("a verified customer receives their order using the original email reference", async (t) => {
  const calls = harness(t, [ownedOrder()]);
  const response = await routes.track(request("/api/track-order", { reference: `ID: #${reference}` }, await cookie()));
  assert.equal(response.status, 200);
  privateResponse(response);
  const result = await response.json();
  assert.equal(result.order.orderName, "#9999");
  assert.equal(result.order.totalPrice, "200.00");
  assert.equal(result.order.trackingNumber, "TEST-AWB");
  assert.equal(result.order.milestones.at(-1).status, "completed");
  const queryCall = calls.find((call) => call.init.method === "POST");
  assert.equal(JSON.parse(queryCall.init.body).variables.id, orderId);
  assert.equal(queryCalls(calls).length, 1, "old email links keep the direct ID lookup");
  assert.doesNotMatch(queryCall.init.body, /CustomerTrackingOrderNames/);
  assert.ok(!JSON.stringify(result).includes("customer-token"));
});

for (const [input, name, canonical] of [["#9999", "#9999", "#9999"], ["9999", "#9999", "#9999"],
  ["nm-9999", "NM-9999", "nm-9999"], ["#12345678901234", "#12345678901234", "#12345678901234"]]) {
  test(`verified order-number lookup resolves ${input} within the customer's orders`, async (t) => {
    const calls = harness(t, [namedOrders([namedOrder({ name })]), ownedOrder({ name })]);
    const response = await routes.track(request("/api/track-order", { reference: input }, await cookie()));
    assert.equal(response.status, 200);
    privateResponse(response);
    const { order } = await response.json();
    assert.equal(order.orderName, name);
    assert.equal(order.trackingNumber, "TEST-AWB");
    const queries = queryCalls(calls);
    assert.equal(queries.length, 2);
    assert.match(queries[0].query, /customer\s*\{\s*id\s*orders\(/);
    assert.deepEqual(queries[0].variables, { search: `name:"${canonical}"`, after: null });
    assert.equal(queries[1].variables.id, orderId);
    assert.doesNotMatch(JSON.stringify(queries), /admin\/api/);
  });
}

test("short-name lookup rejects search substrings and prefixes without fetching an order", async (t) => {
  const calls = harness(t, [namedOrders([namedOrder({ name: "#19999" }), namedOrder({ name: "#9999-extra" })])]);
  const response = await routes.track(request("/api/track-order", { reference: "#9999" }, await cookie()));
  assert.equal(response.status, 404);
  assert.equal((await response.json()).order, undefined);
  assert.equal(queryCalls(calls).length, 1);
});

test("missing short references and another customer's full order have the same public response", async (t) => {
  harness(t, [namedOrders([]), namedOrders([namedOrder()]), ownedOrder({ customer: { id: "gid://shopify/Customer/OTHER" } })]);
  const session = await cookie();
  const absent = await routes.track(request("/api/track-order", { reference: "#9999" }, session));
  const denied = await routes.track(request("/api/track-order", { reference: "#9999" }, session));
  assert.equal(absent.status, 404);
  assert.equal(denied.status, 404);
  assert.deepEqual(await absent.json(), await denied.json());
});

test("name search checks every result page before loading the exact matching order", async (t) => {
  const calls = harness(t, [namedOrders([namedOrder({ name: "#19999" })], true, "page-2"),
    namedOrders([namedOrder()], true, "page-3"), namedOrders([]), ownedOrder()]);
  const response = await routes.track(request("/api/track-order", { reference: "#9999" }, await cookie()));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).order.orderName, "#9999");
  const queries = queryCalls(calls);
  assert.deepEqual(queries.slice(0, 3).map((call) => call.variables.after), [null, "page-2", "page-3"]);
  assert.ok(queries.slice(0, 3).every((call) => call.variables.search === 'name:"#9999"'));
  assert.equal(queries[3].variables.id, orderId);
});

test("ambiguous exact names on different pages fail closed instead of selecting the first order", async (t) => {
  const calls = harness(t, [namedOrders([namedOrder()], true, "page-2"),
    namedOrders([namedOrder({ id: "gid://shopify/Order/99999999999999" })])]);
  const response = await routes.track(request("/api/track-order", { reference: "#9999" }, await cookie()));
  assert.equal(response.status, 503);
  assert.equal((await response.json()).order, undefined);
  assert.equal(queryCalls(calls).length, 2);
  assert.ok(queryCalls(calls).every((call) => call.query.includes("CustomerTrackingOrderNames")));
});

test("the search customer cannot change between pages or before the full order fetch", async (t) => {
  const other = "gid://shopify/Customer/OTHER";
  const changedFull = ownedOrder({ customer: { id: other } });
  changedFull.customer.id = other;
  harness(t, [namedOrders([], true, "page-2"), namedOrders([namedOrder({ customer: { id: other } })], false, null, other),
    namedOrders([namedOrder()]), changedFull]);
  const session = await cookie();
  for (const expectedStatus of [503, 404]) {
    const response = await routes.track(request("/api/track-order", { reference: "#9999" }, session));
    assert.equal(response.status, expectedStatus);
    assert.equal((await response.json()).order, undefined);
  }
});

test("foreign or malformed orders in the customer search cannot be used as resolved IDs", async (t) => {
  const calls = harness(t, [namedOrders([namedOrder({ customer: { id: "gid://shopify/Customer/OTHER" } })]),
    namedOrders([namedOrder({ id: "gid://shopify/Product/900" })]), { customer: null }]);
  const session = await cookie();
  for (let index = 0; index < 3; index++) {
    const response = await routes.track(request("/api/track-order", { reference: "#9999" }, session));
    assert.equal(response.status, 503);
    assert.equal((await response.json()).order, undefined);
  }
  assert.ok(queryCalls(calls).every((call) => call.query.includes("CustomerTrackingOrderNames")));
});

test("a renamed or substituted full order cannot satisfy the earlier matching name", async (t) => {
  harness(t, [namedOrders([namedOrder()]), ownedOrder({ name: "#99990" }),
    namedOrders([namedOrder()]), ownedOrder({ id: "gid://shopify/Order/99999999999999" })]);
  const session = await cookie();
  for (let index = 0; index < 2; index++) {
    const response = await routes.track(request("/api/track-order", { reference: "#9999" }, session));
    assert.equal(response.status, 404);
    assert.equal((await response.json()).order, undefined);
  }
});

test("missing and repeated name-search cursors never yield a partial match", async (t) => {
  const calls = harness(t, [namedOrders([namedOrder()], true, null), namedOrders([namedOrder()], true, "same"),
    namedOrders([], true, "same")]);
  const session = await cookie();
  for (let index = 0; index < 2; index++) {
    const response = await routes.track(request("/api/track-order", { reference: "#9999" }, session));
    assert.equal(response.status, 503);
    assert.equal((await response.json()).order, undefined);
  }
  assert.equal(queryCalls(calls).length, 3);
});

test("name resolution and full tracking share the existing thirty-query limit", async (t) => {
  const pages = Array.from({ length: 30 }, (_, index) => namedOrders(index === 0 ? [namedOrder()] : [],
    index < 29, index < 29 ? `page-${index + 1}` : null));
  const calls = harness(t, pages);
  const response = await routes.track(request("/api/track-order", { reference: "#9999" }, await cookie()));
  assert.equal(response.status, 503);
  assert.equal((await response.json()).order, undefined);
  assert.equal(queryCalls(calls).length, 30);
  assert.ok(queryCalls(calls).every((call) => call.query.includes("CustomerTrackingOrderNames")));
});

test("missing or malformed Shopify order names fail closed even on old links", async (t) => {
  harness(t, [ownedOrder({ name: undefined }), ownedOrder({ name: " " }), ownedOrder({ name: "#9999\nprivate" })]);
  const session = await cookie();
  for (let index = 0; index < 3; index++) {
    const response = await routes.track(request("/api/track-order", { reference }, session));
    assert.equal(response.status, 503);
    assert.equal((await response.json()).order, undefined);
  }
});
test("another customer's order and a missing order have the same public response", async (t) => {
  harness(t, [ownedOrder({ customer: { id: "gid://shopify/Customer/OTHER" } }), { customer: { id: customerId }, order: null }]);
  const session = await cookie();
  const denied = await routes.track(request("/api/track-order", { reference }, session));
  const absent = await routes.track(request("/api/track-order", { reference }, session));
  assert.equal(denied.status, 404);
  assert.equal(absent.status, 404);
  assert.deepEqual(await denied.json(), await absent.json());
});
test("a mismatched returned order ID cannot satisfy the requested tracking ID", async (t) => {
  harness(t, [ownedOrder({ id: "gid://shopify/Order/99999999999999" })]);
  const response = await routes.track(request("/api/track-order", { reference }, await cookie()));
  assert.equal(response.status, 404);
});
test("cross-origin and invalid-content-type requests do not perform a lookup", async (t) => {
  const calls = harness(t);
  const session = await cookie();
  for (const [headers, status] of [[{ Origin: "https://evil.example" }, 403],
    [{ "Sec-Fetch-Site": "cross-site" }, 403], [{ "Content-Type": "text/plain" }, 415]]) {
    const response = await routes.track(request("/api/track-order", { reference }, session, { headers }));
    assert.equal(response.status, status);
    privateResponse(response);
  }
  assert.equal(calls.length, 0);
});
test("malformed bodies, oversized requests, arrays and invalid IDs fail before lookup", async (t) => {
  const calls = harness(t);
  const session = await cookie();
  for (const [rawBody, status] of [["{", 400], ["[]", 400], [JSON.stringify({ reference: [reference] }), 400],
    [JSON.stringify({ reference: "#0" }), 400], [JSON.stringify({ reference: "9".repeat(5000) }), 413]]) {
    const response = await routes.track(request("/api/track-order", {}, session, { rawBody }));
    assert.equal(response.status, status);
  }
  assert.equal(calls.length, 0);
});

test("unsafe search syntax, zero references and invalid pasted IDs fail before any request", async (t) => {
  const calls = harness(t);
  const session = await cookie();
  for (const value of ["0", "#0", "0000", "#0000", "ID: #9999", '9999" OR name:*', "name:#9999", "#9999*",
    "#9999?ref=1", "#9999\nOR", "gid://shopify/Order/12345678901234"]) {
    const response = await routes.track(request("/api/track-order", { reference: value }, session));
    assert.equal(response.status, 400, value);
    assert.equal((await response.json()).order, undefined);
  }
  assert.equal(calls.length, 0);
});
test("Shopify failures do not leak upstream bodies or customer information", async (t) => {
  harness(t, [new Error("secret customer address and token"), Response.json({ errors: [{ message: "private upstream info" }] })]);
  const session = await cookie();
  for (let index = 0; index < 2; index++) {
    const response = await routes.track(request("/api/track-order", { reference }, session));
    assert.equal(response.status, 503);
    const body = await response.text();
    assert.doesNotMatch(body, /secret|address|token|upstream/);
  }
});
test("expired Shopify access triggers sign-in again", async (t) => {
  harness(t, [new Response("expired", { status: 401 })]);
  const response = await routes.track(request("/api/track-order", { reference }, await cookie()));
  assert.equal(response.status, 401);
  assert.equal((await response.json()).authenticationRequired, true);
});
test("null prices and invalid carrier URLs cannot break or inject tracking results", async (t) => {
  const fixture = ownedOrder({ lineItems: connection([item({ price: null })]) });
  fixture.order.fulfillments.nodes[0].trackingInformation[0] = { company: "Unknown", number: "AWB", url: "javascript:alert(1)" };
  harness(t, [fixture]);
  const response = await routes.track(request("/api/track-order", { reference }, await cookie()));
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.order.items[0].price, null);
  assert.equal(data.order.trackingUrl, null);
});
test("tracking preserves every active shipment and waybill when the newest shipment has no tracking", async (t) => {
  const fixture = ownedOrder();
  const base = fixture.order.fulfillments.nodes[0];
  fixture.order.fulfillments = connection([
    { ...base, id: "gid://shopify/Fulfillment/older", updatedAt: "2026-12-02T10:00:00Z", trackingInformation: [
      { company: " Delhivery ", number: " FIRST / AWB ", url: "javascript:alert(1)" },
      { company: " Another courier ", number: " SECOND-AWB ", url: " https://courier.example/second " },
    ] },
    { ...base, id: "gid://shopify/Fulfillment/newest", updatedAt: "2026-12-04T10:00:00Z",
      latestShipmentStatus: " ", trackingInformation: [{ company: " ", number: " ", url: " " }] },
    { ...base, id: "gid://shopify/Fulfillment/middle", updatedAt: "2026-12-03T10:00:00Z",
      latestShipmentStatus: "IN_TRANSIT", trackingInformation: [{ company: null, number: null, url: "https://courier.example/status" }] },
  ]);
  harness(t, [fixture]);
  const response = await routes.track(request("/api/track-order", { reference }, await cookie()));
  assert.equal(response.status, 200);
  const { order } = await response.json();
  assert.deepEqual(order.shipments, [
    { id: "gid://shopify/Fulfillment/newest", shipmentStatus: null, tracking: [] },
    { id: "gid://shopify/Fulfillment/middle", shipmentStatus: "in_transit", tracking: [
      { carrier: null, trackingNumber: null, trackingUrl: "https://courier.example/status" },
    ] },
    { id: "gid://shopify/Fulfillment/older", shipmentStatus: "delivered", tracking: [
      { carrier: "Delhivery", trackingNumber: "FIRST / AWB", trackingUrl: "https://www.delhivery.com/track/package/FIRST%20%2F%20AWB" },
      { carrier: "Another courier", trackingNumber: "SECOND-AWB", trackingUrl: "https://courier.example/second" },
    ] },
  ]);
  assert.equal(order.carrier, "Delhivery");
  assert.equal(order.trackingNumber, "FIRST / AWB");
  assert.equal(order.trackingUrl, order.shipments[2].tracking[0].trackingUrl);
  assert.equal(order.milestones.at(-1).status, "in_progress");
});

test("tracking without a waybill prefers a later usable URL over a carrier-only entry", async (t) => {
  const fixture = ownedOrder();
  fixture.order.fulfillments.nodes[0].trackingInformation = [
    { company: " Delhivery ", number: " ", url: "javascript:alert(1)" },
    { company: null, number: " ", url: "https://courier.example/status" },
  ];
  harness(t, [fixture]);
  const response = await routes.track(request("/api/track-order", { reference }, await cookie()));
  assert.equal(response.status, 200);
  const { order } = await response.json();
  assert.equal(order.carrier, null);
  assert.equal(order.trackingNumber, null);
  assert.equal(order.trackingUrl, "https://courier.example/status");
  assert.deepEqual(order.shipments[0].tracking[0], { carrier: "Delhivery", trackingNumber: null, trackingUrl: null });
});

test("pending, cancelled and failed fulfillments never appear as active courier shipments", async (t) => {
  const fixture = ownedOrder({ fulfillmentStatus: "UNFULFILLED" });
  const base = fixture.order.fulfillments.nodes[0];
  fixture.order.fulfillments = connection(["PENDING", "OPEN", "CANCELLED", "ERROR", "FAILURE"].map((status) => ({
    ...base, id: `gid://shopify/Fulfillment/${status}`, status,
  })));
  harness(t, [fixture]);
  const response = await routes.track(request("/api/track-order", { reference }, await cookie()));
  assert.equal(response.status, 200);
  const { order } = await response.json();
  assert.deepEqual(order.shipments, []);
  assert.equal(order.trackingNumber, null);
  assert.equal(order.trackingUrl, null);
  assert.equal(order.milestones.find((step) => step.id === "preparing").status, "in_progress");
  assert.equal(order.milestones.find((step) => step.id === "dispatched").status, "pending");
  assert.equal(order.milestones.at(-1).status, "pending");
});

test("a delivered partial shipment does not complete preparation or delivery for the entire order", async (t) => {
  harness(t, [ownedOrder({ fulfillmentStatus: "PARTIALLY_FULFILLED" })]);
  const response = await routes.track(request("/api/track-order", { reference }, await cookie()));
  assert.equal(response.status, 200);
  const { order } = await response.json();
  assert.equal(order.shipments[0].shipmentStatus, "delivered");
  assert.equal(order.milestones.find((step) => step.id === "preparing").status, "in_progress");
  const fulfillment = order.milestones.find((step) => step.id === "dispatched");
  assert.equal(fulfillment.title, "Partially Fulfilled");
  assert.equal(fulfillment.status, "in_progress");
  assert.match(fulfillment.description, /remaining items.*awaiting fulfillment/i);
  assert.equal(order.milestones.at(-1).status, "in_progress");
});

test("fulfilled orders stay fulfilled without a waybill, a carrier event or fulfillment records", async (t) => {
  const noWaybill = ownedOrder();
  noWaybill.order.fulfillments.nodes[0].trackingInformation = [];
  noWaybill.order.fulfillments.nodes[0].latestShipmentStatus = null;
  const labelOnly = ownedOrder();
  labelOnly.order.fulfillments.nodes[0].latestShipmentStatus = "LABEL_PURCHASED";
  harness(t, [noWaybill, labelOnly, ownedOrder({ fulfillments: connection([]) })]);
  const session = await cookie();
  for (let index = 0; index < 3; index++) {
    const response = await routes.track(request("/api/track-order", { reference }, session));
    assert.equal(response.status, 200);
    const { order } = await response.json();
    assert.equal(order.fulfillmentStatus, "fulfilled");
    assert.equal(order.milestones.find((step) => step.id === "preparing").status, "completed");
    const fulfillment = order.milestones.find((step) => step.id === "dispatched");
    assert.equal(fulfillment.title, "Order Fulfilled");
    assert.equal(fulfillment.status, "completed");
    assert.equal(order.milestones.at(-1).status, "pending");
    assert.doesNotMatch(JSON.stringify(order.milestones), /courier handover/i);
  }
});

test("cancelled orders retain historical tracking without promising future preparation or delivery", async (t) => {
  harness(t, [ownedOrder({ cancelledAt: "2026-12-05T10:00:00Z" })]);
  const response = await routes.track(request("/api/track-order", { reference }, await cookie()));
  assert.equal(response.status, 200);
  const { order } = await response.json();
  assert.equal(order.isCancelled, true);
  assert.equal(order.shipments[0].tracking[0].trackingNumber, "TEST-AWB");
  assert.deepEqual(order.milestones, [{ id: "cancelled", title: "Order Cancelled",
    description: "This order has been cancelled.", status: "completed", date: "5 Dec 2026" }]);
});

test("tracking includes shipments from later pages while enforcing order ownership on each page", async (t) => {
  const fixture = ownedOrder();
  const shipment = fixture.order.fulfillments.nodes[0];
  fixture.order.fulfillments = connection([], true, "next-shipments");
  const next = { customer: { id: customerId }, order: { id: orderId, customer: { id: customerId }, fulfillments: connection([shipment]) } };
  const wrongOwner = { ...next, order: { ...next.order, customer: { id: "gid://shopify/Customer/OTHER" } } };
  harness(t, [fixture, next, fixture, wrongOwner]);
  const session = await cookie();
  const allowed = await routes.track(request("/api/track-order", { reference }, session));
  assert.equal(allowed.status, 200);
  assert.equal((await allowed.json()).order.shipments[0].tracking[0].trackingNumber, "TEST-AWB");
  const denied = await routes.track(request("/api/track-order", { reference }, session));
  assert.equal(denied.status, 503);
  assert.ok(!(await denied.json()).order);
});

test("paginated tracking items retain ownership checks on every page", async (t) => {
  const first = ownedOrder({ lineItems: connection([item()], true, "next-items") });
  harness(t, [first, { customer: { id: customerId }, order: { id: orderId,
    customer: { id: "gid://shopify/Customer/OTHER" }, lineItems: connection([item()]) } }]);
  const response = await routes.track(request("/api/track-order", { reference }, await cookie()));
  assert.equal(response.status, 503);
  assert.ok(!(await response.json()).order);
});
test("email-only review queries and old QA email bypasses cannot reveal orders", async (t) => {
  const calls = harness(t);
  for (const email of ["buyer@example.test", "testbuyer@gmail.com", "test@example.com", "test.customer@naturemist.shop"]) {
    const response = await routes.review(request("/api/reviews/verify-buyer", { email, productId }));
    assert.equal(response.status, 401);
    const result = await response.json();
    assert.equal(result.authenticationRequired, true);
    assert.equal(result.customerName, undefined);
    assert.equal(result.orderId, undefined);
  }
  assert.equal(calls.length, 0);
});
test("review verification derives identity from Shopify and never returns the order ID", async (t) => {
  harness(t, [reviewCustomer([{ id: orderId, cancelledAt: null, lineItems: connection([item()]) }])]);
  const response = await routes.review(request("/api/reviews/verify-buyer",
    { email: "other@example.test", productId, productName: "Untrusted name", verified: true }, await cookie()));
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.verified, true);
  assert.equal(data.customerEmail, "buyer@example.test");
  assert.equal(data.customerName, "Test Buyer");
  assert.equal(data.orderId, undefined);
});
test("matching review title cannot substitute for a different product ID", async (t) => {
  harness(t, [reviewCustomer([{ id: orderId, cancelledAt: null,
    lineItems: connection([item({ productId: "gid://shopify/Product/901" })]) }])]);
  const response = await routes.review(request("/api/reviews/verify-buyer", { productId, productName: "Amla" }, await cookie()));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).verified, false);
});
test("review purchases on subsequent pages are found", async (t) => {
  harness(t, [reviewCustomer([], true, "next-orders"), reviewCustomer([{ id: orderId, cancelledAt: null, lineItems: connection([item()]) }])]);
  const response = await routes.review(request("/api/reviews/verify-buyer", { productId: "900" }, await cookie()));
  assert.equal((await response.json()).verified, true);
});
test("cancelled orders do not confer verified-purchase status", async (t) => {
  harness(t, [reviewCustomer([{ id: orderId, cancelledAt: "2026-12-02T10:00:00Z", lineItems: connection([item()]) }])]);
  const response = await routes.review(request("/api/reviews/verify-buyer", { productId }, await cookie()));
  assert.equal((await response.json()).verified, false);
});
test("repeated cursors fail closed rather than loop or report a false missing purchase", async (t) => {
  harness(t, [reviewCustomer([], true, "repeated"), reviewCustomer([], true, "repeated")]);
  const response = await routes.review(request("/api/reviews/verify-buyer", { productId }, await cookie()));
  assert.equal(response.status, 503);
});
