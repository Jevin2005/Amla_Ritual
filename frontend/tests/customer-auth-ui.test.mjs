import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

// Exercise the actual component event handlers and async response ordering.
// Only React's rendering boundary, navigation, and network are replaced.
const bundle = await build({
  stdin: {
    contents: 'export {TrackingForm} from "./features/tracking/tracking-form"; export {WriteReviewModal} from "./features/reviews/write-review-modal";',
    resolveDir: fileURLToPath(new URL("../src/", import.meta.url)), loader: "tsx",
  },
  bundle: true, platform: "node", format: "esm", write: false, jsx: "automatic",
  plugins: [{ name: "customer-auth-ui-boundary", setup(builder) {
    builder.onResolve({ filter: /^(react(?:\/jsx-runtime)?|next\/navigation|@\/shared\/ui\/support-contact-links|@\/lib\/judgeme\/config)$/ }, ({ path }) => ({ path, namespace: "customer-auth-ui" }));
    builder.onLoad({ filter: /.*/, namespace: "customer-auth-ui" }, ({ path }) => ({ contents: {
      react: `
        export const useState = initial => {
          const h = globalThis.__customerAuthUi, i = h.cursor++;
          if (!(i in h.slots)) h.slots[i] = typeof initial === 'function' ? initial() : initial;
          return [h.slots[i], value => { h.slots[i] = typeof value === 'function' ? value(h.slots[i]) : value; }];
        };
        export const useRef = initial => { const h = globalThis.__customerAuthUi, i = h.cursor++; return h.slots[i] ||= {current:initial}; };
        export const useCallback = (value, dependencies) => {
          const h = globalThis.__customerAuthUi, i = h.cursor++, previous = h.slots[i];
          if (!previous || !dependencies.every((item, index) => Object.is(item, previous.dependencies[index]))) h.slots[i] = {value, dependencies};
          return h.slots[i].value;
        };
        export const useEffect = (effect, dependencies) => {
          const h = globalThis.__customerAuthUi, i = h.cursor++, previous = h.effects[i];
          if (previous && dependencies.every((item, index) => Object.is(item, previous.dependencies[index]))) return;
          previous?.cleanup?.(); h.effects[i] = {effect, dependencies}; h.pending.push(i);
        };
      `,
      "react/jsx-runtime": "export const jsx = (type,props) => ({type,props}); export const jsxs=jsx; export const Fragment='fragment';",
      "next/navigation": "export const useSearchParams = () => globalThis.__customerAuthUi.search;",
      "@/shared/ui/support-contact-links": "export const SupportContactLinks=()=>null;",
      "@/lib/judgeme/config": "export const isJudgemeConfigured=()=>false; export const extractNumericProductId=id=>id; export const getJudgemePublicToken=()=>''; export const getJudgemeShopDomain=()=>'';",
    }[path] }));
  } }],
});
const components = await import(`data:text/javascript;base64,${Buffer.from(`${bundle.outputFiles[0].text}\n//# sourceURL=customer-auth-ui-bundle.js`).toString("base64")}`);
const reply = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });
const authRequired = () => reply({ authenticationRequired: true }, 401);
const product = { id: "gid://shopify/Product/12", slug: "amla-powder", name: "Amla Powder" };

function nodes(value) {
  if (!value || typeof value !== "object") return [];
  if (Array.isArray(value)) return value.flatMap(nodes);
  return [value, ...nodes(value.props?.children)];
}
function text(value) {
  if (value == null || typeof value === "boolean") return "";
  if (Array.isArray(value)) return value.map(text).filter(part => part.trim()).join(" ");
  if (typeof value === "object") return text(value.props?.children);
  return String(value);
}

function fixture(t, kind = "TrackingForm", href = "https://naturemist.shop/track-order", responses = []) {
  const previous = { harness: globalThis.__customerAuthUi, window: globalThis.window, fetch: globalThis.fetch,
    navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator") };
  const url = new URL(href);
  const h = globalThis.__customerAuthUi = { cursor: 0, slots: [], effects: [], pending: [], search: url.searchParams, requests: [], redirects: [], props: {} };
  if (kind === "WriteReviewModal") h.props = { product, isOpen: true, onClose() {}, onSubmitSuccess() {}, defaultEmail: "unverified@example.test" };
  globalThis.window = { location: { href, pathname: url.pathname, assign: next => h.redirects.push(next) }, addEventListener() {}, removeEventListener() {} };
  globalThis.fetch = async (url, init) => {
    h.requests.push({ url, init, body: init.body ? JSON.parse(init.body) : null });
    assert.ok(responses.length, `Unexpected request ${url}`);
    const response = responses.shift();
    return typeof response === "function" ? response() : response;
  };
  h.render = () => {
    h.cursor = 0;
    h.tree = components[kind](h.props);
    for (const i of h.pending.splice(0)) h.effects[i].cleanup = h.effects[i].effect();
  };
  h.settle = async () => { await new Promise(resolve => setImmediate(resolve)); h.render(); };
  h.find = (predicate) => nodes(h.tree).find(predicate);
  h.button = label => h.find(node => node.type === "button" && text(node).includes(label));
  h.input = id => h.find(node => node.props?.id === id);
  h.clipboard = writeText => Object.defineProperty(globalThis, "navigator", {
    configurable: true, value: { clipboard: writeText ? { writeText } : undefined },
  });
  t.after(() => {
    for (const effect of h.effects) effect?.cleanup?.();
    globalThis.__customerAuthUi = previous.harness;
    globalThis.window = previous.window;
    globalThis.fetch = previous.fetch;
    if (previous.navigator) Object.defineProperty(globalThis, "navigator", previous.navigator);
    else delete globalThis.navigator;
  });
  h.render();
  return h;
}

function trackingFixture(t, overrides = {}) {
  return fixture(t, "TrackingForm", "https://naturemist.shop/track-order?ref=1234567890123", [
    reply({ found: true, order: {
      orderName: "1234567890123", financialStatus: "paid", fulfillmentStatus: "unfulfilled", isCancelled: false,
      placedAt: "12 Dec 2026", destination: "Test city", items: [], milestones: [],
      carrier: null, trackingNumber: null, trackingUrl: null, ...overrides,
    } }),
  ]);
}

function trackingResult(h) {
  return h.find(node => node.type === "section" && text(node).includes("Verified Order"));
}

function assertNoWhatsapp(value) {
  assert.doesNotMatch(text(value), /WhatsApp/i);
  assert.ok(nodes(value).filter(node => node.type === "a").every(node => !/whatsapp|wa\.me/i.test(node.props.href || "")));
}

test("an emailed order number requires an explicit click and survives the sign-in return URL", async t => {
  const h = fixture(t, "TrackingForm", "https://naturemist.shop/track-order?ref=%239999", [
    authRequired(), reply({ url: "https://shopify.com/authentication/test" }),
  ]);
  await h.settle();
  assert.deepEqual(h.requests.map(request => request.url), ["/api/track-order"]);
  assert.deepEqual(h.requests[0].body, { reference: "#9999" });
  assert.equal(h.input("order-reference").props.value, "#9999");
  assert.deepEqual(h.redirects, []);
  h.button("Verify email with Shopify").props.onClick();
  await h.settle();
  assert.deepEqual(h.requests[1].body, { returnTo: "/track-order?ref=%239999" });
  assert.equal(new URL(h.requests[1].body.returnTo, "https://naturemist.shop").hash, "");
  assert.deepEqual(h.redirects, ["https://shopify.com/authentication/test"]);
});

for (const value of ["9999", " #9999 ", "Order number: #9999"]) {
  test(`a manually entered or pasted order number ${JSON.stringify(value)} reaches protected lookup`, async t => {
    const h = fixture(t, "TrackingForm", "https://naturemist.shop/track-order", [
      authRequired(), reply({ url: "https://shopify.com/authentication/test" }),
    ]);
    await h.settle();
    const input = h.input("order-reference");
    assert.equal(text(h.find(node => node.type === "label" && node.props.htmlFor === "order-reference")).trim(), "Order number");
    assert.equal(input.props.placeholder, "e.g. #9999");
    assert.equal(input.props.inputMode, "text");
    assert.match(text(h.tree), /Enter your order number and verify your checkout email\./);
    input.props.onChange({ target: { value } });
    h.render();
    h.find(node => node.type === "form").props.onSubmit({ preventDefault() {} });
    await h.settle();
    assert.deepEqual(h.requests[0].body, { reference: "#9999" });
    assert.equal(h.redirects.length, 0, "Typing an order number does not bypass email verification");
    h.button("Verify email with Shopify").props.onClick();
    await h.settle();
    assert.deepEqual(h.requests[1].body, { returnTo: "/track-order?ref=%239999" });
  });
}

test("custom order names remain intact through manual lookup and verification", async t => {
  const h = fixture(t, "TrackingForm", "https://naturemist.shop/track-order", [
    authRequired(), reply({ url: "https://shopify.com/authentication/test" }),
  ]);
  await h.settle();
  h.input("order-reference").props.onChange({ target: { value: "NM-9999" } });
  h.render();
  h.find(node => node.type === "form").props.onSubmit({ preventDefault() {} });
  await h.settle();
  assert.deepEqual(h.requests[0].body, { reference: "NM-9999" });
  h.button("Verify email with Shopify").props.onClick();
  await h.settle();
  assert.deepEqual(h.requests[1].body, { returnTo: "/track-order?ref=NM-9999" });
});

test("existing reference query links also accept an encoded customer order number", async t => {
  const h = fixture(t, "TrackingForm", "https://naturemist.shop/track-order?reference=%239999", [authRequired()]);
  await h.settle();
  assert.deepEqual(h.requests[0].body, { reference: "#9999" });
  assert.equal(h.input("order-reference").props.value, "#9999");
  assert.ok(h.button("Verify email with Shopify"));
});

test("editing a tracking ID discards a late response for the previous order", async t => {
  let resolveLookup;
  const h = fixture(t, "TrackingForm", "https://naturemist.shop/track-order?ref=1234567890123", [
    () => new Promise(resolve => { resolveLookup = resolve; }),
  ]);
  await h.settle();
  h.input("order-reference").props.onChange({ target: { value: "9876543210123" } });
  h.render();
  assert.equal(h.requests[0].init.signal.aborted, true);
  resolveLookup(reply({ found: true, order: { orderName: "PRIVATE OLD ORDER", items: [], milestones: [] } }));
  await h.settle();
  assert.doesNotMatch(text(h.tree), /PRIVATE OLD ORDER/);
  assert.equal(h.input("order-reference").props.value, "9876543210123");
});

test("a failed callback stays on the page without a lookup or automatic sign-in loop", async t => {
  const h = fixture(t, "TrackingForm", "https://naturemist.shop/track-order?ref=%239999&authError=verification_failed");
  await h.settle();
  assert.equal(h.requests.length, 0);
  assert.equal(h.redirects.length, 0);
  assert.equal(h.input("order-reference").props.value, "#9999");
  assert.match(text(h.tree), /verification was not completed/);
  assert.ok(h.button("Verify email with Shopify"));
});

test("unavailable sign-in leaves the tracking ID in place and reports the failure", async t => {
  const h = fixture(t, "TrackingForm", "https://naturemist.shop/track-order?ref=1234567890123", [
    authRequired(), reply({ error: "Email verification is temporarily unavailable." }, 503),
  ]);
  await h.settle();
  h.button("Verify email with Shopify").props.onClick();
  await h.settle();
  assert.equal(h.redirects.length, 0);
  assert.equal(h.input("order-reference").props.value, "1234567890123");
  assert.equal(h.button("Verify email with Shopify").props.disabled, false);
  assert.match(text(h.tree), /temporarily unavailable/);
});

test("review sign-in preserves the product return path without putting an email in the URL", async t => {
  const h = fixture(t, "WriteReviewModal", "https://naturemist.shop/shop/amla-powder?email=unverified%40example.test", [
    authRequired(), reply({ url: "https://shopify.com/authentication/test" }),
  ]);
  await h.settle();
  assert.equal(h.requests[0].body.productId, product.id);
  assert.equal(h.requests[0].body.email, undefined);
  assert.equal(h.redirects.length, 0);
  assert.match(text(h.tree), /unsent review text and attachments are not saved/);
  h.button("Verify email with Shopify").props.onClick();
  await h.settle();
  assert.deepEqual(h.requests[1].body, { returnTo: "/shop/amla-powder?review=true" });
});

test("review email comes from the authenticated response and cannot be edited", async t => {
  const h = fixture(t, "WriteReviewModal", "https://naturemist.shop/shop/amla-powder?review=true", [
    reply({ verified: true, customerEmail: "owner@example.test", customerName: "Owner" }),
  ]);
  await h.settle();
  assert.equal(h.input("review-email").props.value, "owner@example.test");
  assert.equal(h.input("review-email").props.readOnly, true);
  assert.equal(h.input("review-author").props.value, "Owner");
  assert.equal(h.button("Submit Review").props.disabled, false);
});

test("review submission rechecks an expired customer session before publishing anything", async t => {
  let submitted = false;
  const h = fixture(t, "WriteReviewModal", "https://naturemist.shop/shop/amla-powder?review=true", [
    reply({ verified: true, customerEmail: "owner@example.test", customerName: "Owner" }), authRequired(),
  ]);
  h.props.onSubmitSuccess = () => { submitted = true; };
  await h.settle();
  h.find(node => node.type === "textarea").props.onChange({ target: { value: "My review draft" } });
  h.render();
  await h.find(node => node.type === "form").props.onSubmit({ preventDefault() {} });
  await h.settle();
  assert.equal(submitted, false);
  assert.deepEqual(h.requests.map(request => request.url), ["/api/reviews/verify-buyer", "/api/reviews/verify-buyer"]);
  assert.ok(h.button("Verify email with Shopify"));
  assert.equal(h.find(node => node.type === "textarea").props.value, "My review draft");
});

test("after sign-in a legacy ID displays the actual customer order number returned by Shopify", async t => {
  const h = fixture(t, "TrackingForm", "https://naturemist.shop/track-order?ref=1234567890123", [
    reply({ found: true, order: { orderName: "#9999", financialStatus: "paid", destination: "Test city", items: [], milestones: [] } }),
  ]);
  await h.settle();
  assert.deepEqual(h.requests[0].body, { reference: "1234567890123" });
  assert.match(text(trackingResult(h)), /#9999/);
  assert.doesNotMatch(text(trackingResult(h)), /1234567890123/);
  assert.equal(h.input("order-reference").props.value, "#9999");
  assert.equal(h.button("Verify email with Shopify"), undefined);
  assert.equal(h.redirects.length, 0);
});

test("an authenticated return to the encoded order number loads that order without starting sign-in again", async t => {
  const h = fixture(t, "TrackingForm", "https://naturemist.shop/track-order?ref=%239999", [
    reply({ found: true, order: { orderName: "#9999", financialStatus: "paid", destination: "Test city", items: [], milestones: [] } }),
  ]);
  await h.settle();
  assert.deepEqual(h.requests.map(request => request.url), ["/api/track-order"]);
  assert.deepEqual(h.requests[0].body, { reference: "#9999" });
  assert.match(text(trackingResult(h)), /#9999/);
  assert.equal(h.button("Verify email with Shopify"), undefined);
  assert.equal(h.redirects.length, 0);
});

test("an old product verification response cannot authorize a different product review", async t => {
  let resolveOriginal;
  const h = fixture(t, "WriteReviewModal", "https://naturemist.shop/shop/amla-powder", [
    () => new Promise(resolve => { resolveOriginal = resolve; }), authRequired(),
  ]);
  await h.settle();
  h.props.product = { id: "gid://shopify/Product/34", slug: "reetha-powder", name: "Reetha Powder" };
  h.render();
  await h.settle();
  resolveOriginal(reply({ verified: true, customerEmail: "owner@example.test", customerName: "Owner" }));
  await h.settle();
  assert.equal(h.input("review-email").props.value, "");
  assert.ok(h.button("Verify email with Shopify"));
  assert.equal(h.button("Submit Review").props.disabled, true);
});

test("a tracking ID pasted with its label is normalized before lookup and sign-in return", async t => {
  const reference = encodeURIComponent(" ID: #123 4567890123 ");
  const h = fixture(t, "TrackingForm", `https://naturemist.shop/track-order?ref=${reference}`, [
    authRequired(), reply({ url: "https://shopify.com/authentication/test" }),
  ]);
  await h.settle();
  assert.deepEqual(h.requests[0].body, { reference: "1234567890123" });
  h.button("Verify email with Shopify").props.onClick();
  await h.settle();
  assert.deepEqual(h.requests[1].body, { returnTo: "/track-order?ref=1234567890123" });
});

test("zero references and query syntax cannot start lookup or sign-in", async t => {
  const h = fixture(t, "TrackingForm", "https://naturemist.shop/track-order?ref=0000000000000&authError=verification_failed");
  await h.settle();
  h.button("Verify email with Shopify").props.onClick();
  await h.settle();
  assert.equal(h.requests.length, 0);
  assert.match(text(h.tree), /Enter a valid order number, such as #9999\./);
  h.input("order-reference").props.onChange({ target: { value: '#9999" OR status:open' } });
  h.render();
  h.find(node => node.type === "form").props.onSubmit({ preventDefault() {} });
  await h.settle();
  assert.equal(h.requests.length, 0);
  assert.match(text(h.tree), /Enter a valid order number, such as #9999\./);
});

test("a twenty-digit legacy ID remains unchanged through lookup and sign-in", async t => {
  const legacyId = "12345678901234567890";
  const h = fixture(t, "TrackingForm", `https://naturemist.shop/track-order?ref=${legacyId}`, [
    authRequired(), reply({ url: "https://shopify.com/authentication/test" }),
  ]);
  await h.settle();
  assert.deepEqual(h.requests[0].body, { reference: legacyId });
  h.button("Verify email with Shopify").props.onClick();
  await h.settle();
  assert.deepEqual(h.requests[1].body, { returnTo: `/track-order?ref=${legacyId}` });
});

test("nullable prices and actual payment and fulfillment statuses are displayed honestly", async t => {
  const h = fixture(t, "TrackingForm", "https://naturemist.shop/track-order?ref=1234567890123", [
    reply({ found: true, order: { orderName: "1234567890123", financialStatus: "refunded", fulfillmentStatus: "partially_fulfilled", destination: "Test city", items: [{ name: "Amla Powder", quantity: 1, price: null }], milestones: [] } }),
  ]);
  await h.settle();
  assert.match(text(h.tree), /Price unavailable/);
  assert.match(text(h.tree), /Refunded/);
  assert.match(text(h.tree), /Partly fulfilled/);
  assert.doesNotMatch(text(h.tree), /₹0\.00|Cash on Delivery|Paid Online/);
});

test("tracking not found offers explicit account switching and clears the app session first", async t => {
  const h = fixture(t, "TrackingForm", "https://naturemist.shop/track-order?ref=1234567890123", [
    reply({ error: "No matching order." }, 404),
    reply({ success: true, customerAccountUrl: "https://test.myshopify.com/account" }),
  ]);
  await h.settle();
  assert.equal(h.redirects.length, 0);
  assert.match(text(h.tree), /Profile → Sign out/);
  h.button("Use another email").props.onClick();
  await h.settle();
  assert.equal(h.requests[1].url, "/api/customer-account/logout");
  assert.deepEqual(h.requests[1].body, {});
  assert.deepEqual(h.redirects, ["https://test.myshopify.com/account"]);
  assert.match(text(h.tree), /Verify your email/);
});

test("review purchase mismatch offers account switching without storing the draft", async t => {
  const h = fixture(t, "WriteReviewModal", "https://naturemist.shop/shop/amla-powder?review=true", [
    reply({ verified: false, error: "Purchase not found." }),
    reply({ success: true, customerAccountUrl: "https://test.myshopify.com/account" }),
  ]);
  await h.settle();
  assert.equal(h.redirects.length, 0);
  assert.match(text(h.tree), /Profile → Sign out/);
  h.button("Use another email").props.onClick();
  await h.settle();
  assert.equal(h.requests[1].url, "/api/customer-account/logout");
  assert.deepEqual(h.requests[1].body, {});
  assert.deepEqual(h.redirects, ["https://test.myshopify.com/account"]);
  assert.equal(h.input("review-email").props.value, "");
  assert.equal(h.button("Submit Review").props.disabled, true);
});

test("failed account logout keeps the customer on the tracking page", async t => {
  const h = fixture(t, "TrackingForm", "https://naturemist.shop/track-order?ref=1234567890123", [
    reply({ error: "No matching order." }, 404), reply({ error: "Unable to switch accounts." }, 503),
  ]);
  await h.settle();
  h.button("Use another email").props.onClick();
  await h.settle();
  assert.equal(h.redirects.length, 0);
  assert.match(text(h.tree), /Unable to switch accounts/);
  assert.equal(h.button("Use another email").props.disabled, false);
});

test("unfulfilled orders explain awaiting shipment without claiming a notification was sent", async t => {
  const h = trackingFixture(t);
  await h.settle();
  const result = trackingResult(h);
  assert.match(text(result), /Awaiting shipment/);
  assert.match(text(result), /email.*checkout|checkout.*email/i);
  assert.doesNotMatch(text(result), /(?:email|notification).*(?:has been sent|was sent|automatically sent)|dispatched to your mobile|Priority Courier|Priority Express/i);
  assertNoWhatsapp(h.tree);
});

test("fulfilled orders without a waybill report pending courier details instead of preparing", async t => {
  const h = trackingFixture(t, { fulfillmentStatus: "fulfilled", shipments: [] });
  await h.settle();
  const result = trackingResult(h);
  assert.match(text(result), /Order fulfilled/);
  assert.match(text(result), /Tracking details pending\./);
  assert.doesNotMatch(text(result), /Awaiting shipment|Packing in Progress|Stage 2 of 4|Priority Courier/i);
  assert.equal(nodes(result).filter(node => node.type === "button" && /Copy/.test(text(node))).length, 0);
  assertNoWhatsapp(h.tree);
});

test("partial fulfillment shows every shipment and waybill, including URL-only tracking", async t => {
  const h = trackingFixture(t, { fulfillmentStatus: "partially_fulfilled", shipments: [
    { id: "shipment-1", shipmentStatus: "in_transit", tracking: [
      { carrier: "First carrier", trackingNumber: "AWB-ONE", trackingUrl: "https://carrier-one.example/track/one" },
      { carrier: "First carrier", trackingNumber: "AWB-TWO", trackingUrl: null },
    ] },
    { id: "shipment-2", shipmentStatus: "delivered", tracking: [
      { carrier: "Second carrier", trackingNumber: "AWB-THREE", trackingUrl: "https://carrier-two.example/track/three" },
      { carrier: null, trackingNumber: null, trackingUrl: "https://carrier-two.example/track/link-only" },
    ] },
  ] });
  await h.settle();
  const result = trackingResult(h);
  assert.match(text(result), /Partly fulfilled/);
  assert.match(text(result), /More items are being prepared\./);
  for (const value of ["AWB-ONE", "AWB-TWO", "AWB-THREE", "First carrier", "Second carrier"]) assert.ok(text(result).includes(value), value);
  const links = nodes(result).filter(node => node.type === "a");
  assert.deepEqual(links.map(node => node.props.href).sort(), [
    "https://carrier-one.example/track/one", "https://carrier-two.example/track/link-only", "https://carrier-two.example/track/three",
  ].sort());
  const copies = nodes(result).filter(node => node.type === "button" && text(node) === "Copy number");
  assert.deepEqual(copies.map(node => node.props["aria-label"]).sort(), [
    "Copy courier tracking number AWB-ONE", "Copy courier tracking number AWB-TWO", "Copy courier tracking number AWB-THREE",
  ].sort());
  assert.doesNotMatch(text(result), /Priority Courier|Priority Express/);
  assertNoWhatsapp(h.tree);
});

for (const fulfillmentStatus of ["unfulfilled", "fulfilled", "partially_fulfilled"]) {
  test(`cancelled order takes priority over ${fulfillmentStatus} and promises no future shipment`, async t => {
    const h = trackingFixture(t, { fulfillmentStatus, isCancelled: true, shipments: [] });
    await h.settle();
    const result = trackingResult(h);
    assert.match(text(result), /Order cancelled/);
    assert.doesNotMatch(text(result), /Awaiting shipment|Order fulfilled|Partly fulfilled|will appear|will be dispatched|email.*sent|Tracking details pending/i);
    assertNoWhatsapp(h.tree);
  });
}

test("legacy scalar courier details remain visible without inventing a carrier or URL", async t => {
  const h = trackingFixture(t, { fulfillmentStatus: "fulfilled", trackingNumber: "LEGACY-AWB" });
  await h.settle();
  const result = trackingResult(h);
  assert.match(text(result), /LEGACY-AWB/);
  assert.ok(h.find(node => node.type === "button" && node.props["aria-label"] === "Copy courier tracking number LEGACY-AWB"));
  assert.equal(nodes(result).filter(node => node.type === "a").length, 0);
  assert.doesNotMatch(text(result), /Priority Courier|Priority Express/);
  assertNoWhatsapp(h.tree);
});

test("copy success is shown only after clipboard completion and on the clicked shipment", async t => {
  const h = trackingFixture(t, { fulfillmentStatus: "fulfilled", shipments: [
    { id: "shipment-1", shipmentStatus: "in_transit", tracking: [{ carrier: "Carrier", trackingNumber: "SHARED-AWB", trackingUrl: null }] },
    { id: "shipment-2", shipmentStatus: "in_transit", tracking: [{ carrier: "Carrier", trackingNumber: "SHARED-AWB", trackingUrl: null }] },
  ] });
  const copiedValues = [];
  let finishCopy;
  h.clipboard(value => { copiedValues.push(value); return new Promise(resolve => { finishCopy = resolve; }); });
  await h.settle();
  const copyButtons = () => nodes(h.tree).filter(node => node.type === "button" && node.props["aria-label"] === "Copy courier tracking number SHARED-AWB");
  copyButtons()[1].props.onClick();
  await h.settle();
  assert.deepEqual(copiedValues, ["SHARED-AWB"]);
  assert.deepEqual(copyButtons().map(text), ["Copy number", "Copy number"]);
  finishCopy();
  await h.settle();
  assert.deepEqual(copyButtons().map(text), ["Copy number", "Copied!"]);
});

test("clipboard rejection reports failure and never shows a copied confirmation", async t => {
  const h = trackingFixture(t, { fulfillmentStatus: "fulfilled", trackingNumber: "COPY-REJECTED" });
  h.clipboard(async () => { throw new Error("Permission denied"); });
  await h.settle();
  h.find(node => node.type === "button" && node.props["aria-label"] === "Copy courier tracking number COPY-REJECTED").props.onClick();
  await h.settle();
  assert.ok(nodes(h.tree).some(node => node.props?.role === "alert" && /Unable to copy automatically/.test(text(node))));
  assert.doesNotMatch(text(h.tree), /Copied!/);
  assert.equal(text(h.find(node => node.type === "button" && node.props["aria-label"] === "Copy courier tracking number COPY-REJECTED")), "Copy number");
});

test("browsers without clipboard access keep manual copying available", async t => {
  const h = trackingFixture(t, { fulfillmentStatus: "fulfilled", trackingNumber: "MANUAL-COPY" });
  h.clipboard(null);
  await h.settle();
  h.find(node => node.type === "button" && node.props["aria-label"] === "Copy courier tracking number MANUAL-COPY").props.onClick();
  await h.settle();
  assert.match(text(h.tree), /Unable to copy automatically/);
  assert.match(text(h.tree), /MANUAL-COPY/);
  assert.doesNotMatch(text(h.tree), /Copied!/);
});
