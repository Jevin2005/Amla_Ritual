import { customerAccountQuery } from "./customer-auth";
import { normalizeTrackingReference } from "./order-reference";

export { normalizeTrackingReference } from "./order-reference";

type PageInfo = { hasNextPage: boolean; endCursor: string | null };
type Connection<T> = { nodes: T[]; pageInfo: PageInfo };
type Money = { amount: string; currencyCode: string };
type OrderItem = { id: string; title: string; quantity: number; price: Money | null; productId: string | null };
type Shipment = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: string | null;
  latestShipmentStatus: string | null;
  estimatedDeliveryAt: string | null;
  trackingInformation: Array<{ company: string | null; number: string | null; url: string | null }>;
};
type OwnedOrder = { id: string; customer: { id: string } | null };
type TrackingOrder = OwnedOrder & {
  name: string;
  createdAt: string;
  cancelledAt: string | null;
  financialStatus: string | null;
  fulfillmentStatus: string;
  totalPrice: Money;
  shippingAddress: { city: string | null; province: string | null; zip: string | null } | null;
  lineItems: Connection<OrderItem>;
  fulfillments: Connection<Shipment>;
};
type OrderResult<T> = { customer: { id: string } | null; order: T | null };
type ReviewOrder = { id: string; cancelledAt: string | null; lineItems: Connection<OrderItem> };
type ReviewCustomer = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  emailAddress: { emailAddress: string } | null;
  orders: Connection<ReviewOrder>;
};

const ITEM_FIELDS = `nodes { id title quantity price { amount currencyCode } productId }
  pageInfo { hasNextPage endCursor }`;
const SHIPMENT_FIELDS = `nodes {
  id createdAt updatedAt status latestShipmentStatus estimatedDeliveryAt
  trackingInformation { company number url }
} pageInfo { hasNextPage endCursor }`;

export const TRACKING_ORDER_QUERY = `query CustomerTrackingOrder($id: ID!) {
  customer { id }
  order(id: $id) {
    id name customer { id } createdAt cancelledAt financialStatus fulfillmentStatus
    totalPrice { amount currencyCode }
    shippingAddress { city province zip }
    lineItems(first: 50) { ${ITEM_FIELDS} }
    fulfillments(first: 20) { ${SHIPMENT_FIELDS} }
  }
}`;
export const TRACKING_ORDER_NAMES_QUERY = `query CustomerTrackingOrderNames($search: String!, $after: String) {
  customer {
    id
    orders(first: 50, query: $search, after: $after) {
      nodes { id name customer { id } }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;
export const ORDER_ITEMS_QUERY = `query CustomerOrderItems($id: ID!, $after: String!) {
  customer { id }
  order(id: $id) { id customer { id } lineItems(first: 50, after: $after) { ${ITEM_FIELDS} } }
}`;
export const ORDER_SHIPMENTS_QUERY = `query CustomerOrderShipments($id: ID!, $after: String!) {
  customer { id }
  order(id: $id) { id customer { id } fulfillments(first: 20, after: $after) { ${SHIPMENT_FIELDS} } }
}`;
export const REVIEW_ORDERS_QUERY = `query CustomerReviewOrders($after: String) {
  customer {
    id firstName lastName emailAddress { emailAddress }
    orders(first: 10, after: $after, reverse: true) {
      nodes { id cancelledAt lineItems(first: 50) { ${ITEM_FIELDS} } }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;

export class CustomerRequestError extends Error {
  constructor(public readonly status: number) { super("Invalid customer request."); }
}

export function normalizeProductId(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 80) return null;
  const id = value.trim().replace(/^gid:\/\/shopify\/Product\//, "");
  return /^[1-9]\d{0,19}$/.test(id) ? `gid://shopify/Product/${id}` : null;
}

export async function readCustomerJsonBody(request: Request): Promise<Record<string, unknown>> {
  const length = request.headers.get("content-length");
  if (length && Number(length) > 4096) throw new CustomerRequestError(413);
  const reader = request.body?.getReader();
  if (!reader) throw new CustomerRequestError(400);
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 4096) {
        await reader.cancel();
        throw new CustomerRequestError(413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const body: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    return body as Record<string, unknown>;
  } catch {
    throw new CustomerRequestError(400);
  }
}

function checkedConnection<T>(connection: Connection<T>): Connection<T> {
  if (!connection || !Array.isArray(connection.nodes) || typeof connection.pageInfo?.hasNextPage !== "boolean") {
    throw new Error("Customer data is unavailable.");
  }
  return connection;
}

function nextCursor(page: PageInfo, used: Set<string>): string | null {
  if (!page.hasNextPage) return null;
  if (typeof page.endCursor !== "string" || !page.endCursor || used.has(page.endCursor)) {
    throw new Error("Customer pagination is unavailable.");
  }
  used.add(page.endCursor);
  return page.endCursor;
}

function queryBudget(accessToken: string, maximum = 30) {
  let calls = 0;
  return async <T>(query: string, variables: Record<string, unknown>): Promise<T> => {
    if (++calls > maximum) throw new Error("Customer query limit reached.");
    return customerAccountQuery<T>(accessToken, query, variables);
  };
}
type Query = ReturnType<typeof queryBudget>;

function ownsOrder<T extends OwnedOrder>(data: OrderResult<T>, expectedId: string, expectedCustomer?: string): data is { customer: { id: string }; order: T } {
  return Boolean(data.customer?.id && data.order?.id === expectedId &&
    data.order.customer?.id === data.customer.id && (!expectedCustomer || data.customer.id === expectedCustomer));
}

function matchesOrderName(name: unknown, reference: string): boolean {
  return normalizeTrackingReference(name)?.toLowerCase() === reference.toLowerCase();
}

async function resolveCustomerOrderName(query: Query, reference: string) {
  const search = `name:"${reference.replace(/[\\":()]/g, "\\$&")}"`;
  let after: string | null = null;
  let customerId: string | null = null;
  let id: string | null = null;
  const used = new Set<string>();
  do {
    const data: { customer: { id: string; orders: Connection<OwnedOrder & { name: string }> } | null } =
      await query(TRACKING_ORDER_NAMES_QUERY, { search, after });
    const customer = data.customer;
    if (!customer?.id || (customerId && customer.id !== customerId)) {
      throw new Error("Customer account is unavailable.");
    }
    customerId = customer.id;
    const orders = checkedConnection(customer.orders);
    for (const order of orders.nodes) {
      if (!order || typeof order.name !== "string" ||
        !/^gid:\/\/shopify\/Order\/[1-9]\d{0,19}$/.test(order.id) || order.customer?.id !== customerId) {
        throw new Error("Customer order is unavailable.");
      }
      if (!matchesOrderName(order.name, reference)) continue;
      if (id && id !== order.id) throw new Error("Customer order reference is ambiguous.");
      id = order.id;
    }
    // Finish the filtered connection before accepting a match: the search index
    // can return partial matches or more than one order with the same name.
    after = nextCursor(orders.pageInfo, used);
  } while (after);
  return id && customerId ? { id, customerId } : null;
}

async function* orderItemPages(query: Query, id: string, customerId: string, first: Connection<OrderItem>) {
  let page = checkedConnection(first);
  yield page.nodes;
  const used = new Set<string>();
  for (let after = nextCursor(page.pageInfo, used); after; after = nextCursor(page.pageInfo, used)) {
    const result = await query<OrderResult<OwnedOrder & { lineItems: Connection<OrderItem> }>>(ORDER_ITEMS_QUERY, { id, after });
    if (!ownsOrder(result, id, customerId)) throw new Error("Customer order is unavailable.");
    page = checkedConnection(result.order.lineItems);
    yield page.nodes;
  }
}

export function safeCarrierTrackingUrl(company: string | null, number: string | null, value: string | null): string | null {
  if (value && value.length <= 2048) {
    try {
      const url = new URL(value);
      if (url.protocol === "https:" && !url.username && !url.password && !url.port) return url.href;
    } catch { /* Try a known courier's URL below. */ }
  }
  const trackingNumber = number?.trim();
  if (!trackingNumber || trackingNumber.length > 200) return null;
  const encoded = encodeURIComponent(trackingNumber);
  const carrier = (company || "").toLowerCase();
  if (carrier.includes("delhivery")) return `https://www.delhivery.com/track/package/${encoded}`;
  if (carrier.includes("bluedart") || carrier.includes("blue dart")) return `https://www.bluedart.com/tracking?trackNumber=${encoded}`;
  if (carrier.includes("dtdc")) return `https://www.dtdc.in/tracking/tracking_results.asp?Ttype=awb_no&strContCode=${encoded}`;
  if (carrier.includes("shiprocket")) return `https://shiprocket.co/tracking/${encoded}`;
  if (carrier.includes("ekart")) return `https://ekartlogistics.com/shipmenttrack/${encoded}`;
  if (carrier.includes("xpressbees")) return `https://www.xpressbees.com/shipment/tracking?awb=${encoded}`;
  if (carrier.includes("shadowfax")) return `https://tracker.shadowfax.in/#/track/${encoded}`;
  return null;
}

function displayDate(value: string | null | undefined, fallback: string): string {
  if (!value || !Number.isFinite(Date.parse(value))) return fallback;
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

export async function getTrackedCustomerOrder(accessToken: string, reference: string) {
  const normalized = normalizeTrackingReference(reference);
  if (!normalized) throw new CustomerRequestError(400);
  const query = queryBudget(accessToken);
  const legacy = /^[1-9]\d{9,19}$/.test(normalized);
  const resolved = legacy ? { id: `gid://shopify/Order/${normalized}`, customerId: undefined } :
    await resolveCustomerOrderName(query, normalized);
  if (!resolved) return null;
  const { id, customerId } = resolved;
  const data = await query<OrderResult<TrackingOrder>>(TRACKING_ORDER_QUERY, { id });
  if (!ownsOrder(data, id, customerId)) return null;
  const order = data.order;
  if (typeof order.name !== "string" || !order.name.trim() || order.name.length > 200 || /[\u0000-\u001f\u007f]/.test(order.name)) {
    throw new Error("Customer order name is unavailable.");
  }
  if (!legacy && !matchesOrderName(order.name, normalized)) return null;
  const items: OrderItem[] = [];
  for await (const page of orderItemPages(query, id, data.customer.id, order.lineItems)) items.push(...page);
  let fulfillmentPage = checkedConnection(order.fulfillments);
  const fulfillments = [...fulfillmentPage.nodes];
  const used = new Set<string>();
  for (let after = nextCursor(fulfillmentPage.pageInfo, used); after; after = nextCursor(fulfillmentPage.pageInfo, used)) {
    const result = await query<OrderResult<OwnedOrder & { fulfillments: Connection<Shipment> }>>(ORDER_SHIPMENTS_QUERY, { id, after });
    if (!ownsOrder(result, id, data.customer.id)) throw new Error("Customer order is unavailable.");
    fulfillmentPage = checkedConnection(result.order.fulfillments);
    fulfillments.push(...fulfillmentPage.nodes);
  }
  const activeShipments = fulfillments.filter((shipment) => shipment.status === "SUCCESS")
    .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt));
  const latest = activeShipments[0];
  const shipments = activeShipments.map((shipment) => ({
    id: shipment.id,
    shipmentStatus: shipment.latestShipmentStatus?.trim().toLowerCase() || null,
    tracking: shipment.trackingInformation.map((entry) => {
      const carrier = entry.company?.trim() || null;
      const trackingNumber = entry.number?.trim() || null;
      return { carrier, trackingNumber, trackingUrl: safeCarrierTrackingUrl(carrier, trackingNumber, entry.url?.trim() || null) };
    }).filter((entry) => entry.carrier || entry.trackingNumber || entry.trackingUrl),
  }));
  const trackingEntries = shipments.flatMap((shipment) => shipment.tracking);
  const tracking = trackingEntries.find((entry) => entry.trackingNumber) ||
    trackingEntries.find((entry) => entry.trackingUrl) || trackingEntries[0];
  const cancelled = Boolean(order.cancelledAt);
  const fullyFulfilled = order.fulfillmentStatus === "FULFILLED";
  const partiallyFulfilled = order.fulfillmentStatus === "PARTIALLY_FULFILLED";
  const fulfillmentRecorded = fullyFulfilled || partiallyFulfilled || shipments.length > 0;
  const delivered = fullyFulfilled && shipments.length > 0 &&
    shipments.every((shipment) => shipment.shipmentStatus === "delivered");
  const deliveryStarted = shipments.some((shipment) => [
    "carrier_picked_up", "in_transit", "out_for_delivery", "attempted_delivery", "delivered", "picked_up",
  ].includes(shipment.shipmentStatus || ""));
  const destination = [order.shippingAddress?.city, order.shippingAddress?.province].filter(Boolean).join(", ");
  const placedAt = displayDate(order.createdAt, "Date unavailable");
  return {
    orderName: order.name,
    placedAt,
    financialStatus: (order.financialStatus || "PENDING").toLowerCase(),
    fulfillmentStatus: order.fulfillmentStatus.toLowerCase(),
    isCancelled: cancelled,
    destination: destination || "Destination unavailable",
    pinCode: order.shippingAddress?.zip || "",
    items: items.map((item) => ({ name: item.title, quantity: item.quantity, price: item.price?.amount ?? null })),
    totalPrice: order.totalPrice.amount,
    currency: order.totalPrice.currencyCode,
    carrier: tracking?.carrier || null,
    trackingNumber: tracking?.trackingNumber || null,
    trackingUrl: tracking?.trackingUrl || null,
    shipments,
    milestones: cancelled ? [
      { id: "cancelled", title: "Order Cancelled", description: "This order has been cancelled.", status: "completed", date: displayDate(order.cancelledAt, placedAt) },
    ] : [
      { id: "confirmed", title: "Order Confirmed", description: "Your order is recorded in Shopify.", status: "completed", date: placedAt },
      { id: "preparing", title: partiallyFulfilled ? "Preparing Remaining Items" : "Preparing Your Order",
        description: fullyFulfilled ? "All items have been marked fulfilled in Shopify." : partiallyFulfilled ? "The remaining items are awaiting fulfillment." : "Your items are awaiting fulfillment.",
        status: fullyFulfilled ? "completed" : "in_progress", date: fullyFulfilled ? displayDate(latest?.createdAt, "") : "" },
      { id: "dispatched", title: fullyFulfilled ? "Order Fulfilled" : partiallyFulfilled ? "Partially Fulfilled" : "Fulfillment",
        description: fullyFulfilled ? "All items are marked fulfilled. Courier pickup and delivery updates appear separately." : partiallyFulfilled ? "Some items are marked fulfilled. Remaining items are awaiting fulfillment." : fulfillmentRecorded ? "A fulfillment has been recorded. Courier updates appear when available." : "Courier details will appear here once added to your fulfillment.",
        status: fullyFulfilled ? "completed" : fulfillmentRecorded ? "in_progress" : "pending", date: fulfillmentRecorded ? displayDate(latest?.createdAt, "") : "" },
      { id: "delivered", title: "Delivery",
        description: delivered ? "All shipments are marked delivered." : partiallyFulfilled ? "Delivery updates apply to fulfilled items. Remaining items are awaiting fulfillment." : deliveryStarted && destination ? `Delivery to ${destination}.` : "Awaiting pickup or delivery updates from the courier.",
        status: delivered ? "completed" : deliveryStarted ? "in_progress" : "pending", date: delivered ? displayDate(latest?.updatedAt, "") : displayDate(latest?.estimatedDeliveryAt, "Awaiting courier update") },
    ],
  };
}

export async function verifyCustomerPurchase(accessToken: string, productId: string) {
  const query = queryBudget(accessToken);
  const used = new Set<string>();
  let after: string | null = null;
  let customerId: string | null = null;
  let customerEmail = "";
  let customerName = "";
  do {
    const data = await query<{ customer: ReviewCustomer | null }>(REVIEW_ORDERS_QUERY, { after });
    const customer = data.customer;
    if (!customer?.id || !customer.emailAddress?.emailAddress || (customerId && customer.id !== customerId)) {
      throw new Error("Customer account is unavailable.");
    }
    customerId = customer.id;
    customerEmail = customer.emailAddress.emailAddress;
    customerName = [customer.firstName, customer.lastName].filter(Boolean).join(" ");
    const orders = checkedConnection(customer.orders);
    for (const order of orders.nodes) {
      if (order.cancelledAt) continue;
      for await (const items of orderItemPages(query, order.id, customer.id, order.lineItems)) {
        if (items.some((item) => item.quantity > 0 && normalizeProductId(item.productId) === productId)) {
          return { verified: true, customerEmail, ...(customerName ? { customerName } : {}) };
        }
      }
    }
    after = nextCursor(orders.pageInfo, used);
  } while (after);
  return { verified: false, customerEmail, ...(customerName ? { customerName } : {}) };
}
