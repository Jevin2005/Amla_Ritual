import { type NextRequest, NextResponse } from "next/server";
import { shopifyStorefrontRequest } from "@/lib/shopify/storefront";
import { createCartRequestSession, getShopifyBuyerIp, type CartRequestSession } from "@/lib/shopify/cart-session";

const CART_COOKIE = "naturemist_shopify_cart";
const CART_COOKIE_MAX_AGE = 60 * 60 * 24 * 14;
const MAX_LINES_PER_REQUEST = 100;
const MAX_QUANTITY = 250;
const MAX_CART_BODY_BYTES = 64 * 1024;

async function readLimitedJson(request: Request, maximumBytes: number) {
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > maximumBytes) throw new Error("PAYLOAD_TOO_LARGE");

  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maximumBytes) {
      await reader.cancel();
      throw new Error("PAYLOAD_TOO_LARGE");
    }
    chunks.push(value);
  }

  const payload = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    payload.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(payload)) as unknown;
}

const MONEY_FIELDS = `
  amount
  currencyCode
`;

const CART_LINE_FIELDS = `
  id
  quantity
  cost {
    amountPerQuantity { ${MONEY_FIELDS} }
    compareAtAmountPerQuantity { ${MONEY_FIELDS} }
    subtotalAmount { ${MONEY_FIELDS} }
    totalAmount { ${MONEY_FIELDS} }
  }
  discountAllocations(lineLevelOnly: false) {
    discountedAmount { ${MONEY_FIELDS} }
  }
  merchandise {
    ... on ProductVariant {
      id
      title
      availableForSale
      quantityAvailable
      compareAtPrice { ${MONEY_FIELDS} }
      selectedOptions { name value }
      image { url altText width height }
      product {
        id
        handle
        title
        vendor
        productType
        featuredImage { url altText width height }
      }
    }
  }
`;

const CART_FRAGMENT = `#graphql
  fragment NatureMistCartFields on Cart {
    id
    checkoutUrl
    updatedAt
    totalQuantity
    discountCodes {
      code
      applicable
    }
    cost {
      subtotalAmount { ${MONEY_FIELDS} }
      subtotalAmountEstimated
      totalAmount { ${MONEY_FIELDS} }
      totalAmountEstimated
    }
    lines(first: 250) {
      nodes { ${CART_LINE_FIELDS} }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

const CART_QUERY = `#graphql
  query NatureMistCart($cartId: ID!) {
    cart(id: $cartId) { ...NatureMistCartFields }
  }
  ${CART_FRAGMENT}
`;

const CART_LINES_PAGE_QUERY = `#graphql
  query NatureMistCartLinesPage($cartId: ID!, $after: String!) {
    cart(id: $cartId) {
      lines(first: 250, after: $after) {
        nodes { ${CART_LINE_FIELDS} }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
`;

const CART_CREATE_MUTATION = `#graphql
  mutation NatureMistCartCreate($input: CartInput!) {
    cartCreate(input: $input) {
      cart { ...NatureMistCartFields }
      userErrors { field message code }
      warnings { code message target }
    }
  }
  ${CART_FRAGMENT}
`;

const CART_LINES_ADD_MUTATION = `#graphql
  mutation NatureMistCartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) {
    cartLinesAdd(cartId: $cartId, lines: $lines) {
      cart { ...NatureMistCartFields }
      userErrors { field message code }
      warnings { code message target }
    }
  }
  ${CART_FRAGMENT}
`;

const CART_LINES_UPDATE_MUTATION = `#graphql
  mutation NatureMistCartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!) {
    cartLinesUpdate(cartId: $cartId, lines: $lines) {
      cart { ...NatureMistCartFields }
      userErrors { field message code }
      warnings { code message target }
    }
  }
  ${CART_FRAGMENT}
`;

const CART_LINES_REMOVE_MUTATION = `#graphql
  mutation NatureMistCartLinesRemove($cartId: ID!, $lineIds: [ID!]!) {
    cartLinesRemove(cartId: $cartId, lineIds: $lineIds) {
      cart { ...NatureMistCartFields }
      userErrors { field message code }
      warnings { code message target }
    }
  }
  ${CART_FRAGMENT}
`;

const CART_DISCOUNT_CODES_UPDATE_MUTATION = `#graphql
  mutation NatureMistCartDiscountCodesUpdate($cartId: ID!, $discountCodes: [String!]!) {
    cartDiscountCodesUpdate(cartId: $cartId, discountCodes: $discountCodes) {
      cart { ...NatureMistCartFields }
      userErrors { field message code }
      warnings { code message target }
    }
  }
  ${CART_FRAGMENT}
`;

const CART_BUYER_IDENTITY_UPDATE_MUTATION = `#graphql
  mutation NatureMistCartBuyerIdentityUpdate($cartId: ID!, $buyerIdentity: CartBuyerIdentityInput!) {
    cartBuyerIdentityUpdate(cartId: $cartId, buyerIdentity: $buyerIdentity) {
      cart { ...NatureMistCartFields }
      userErrors { field message code }
      warnings { code message target }
    }
  }
  ${CART_FRAGMENT}
`;

type Money = {
  amount: string;
  currencyCode: string;
};

type GraphImage = {
  url: string;
  altText: string | null;
  width: number | null;
  height: number | null;
};

type GraphCartLine = {
  id: string;
  quantity: number;
  cost: {
    amountPerQuantity: Money;
    compareAtAmountPerQuantity: Money | null;
    subtotalAmount: Money;
    totalAmount: Money;
  };
  discountAllocations: Array<{ discountedAmount: Money }>;
  merchandise: {
    id?: string;
    title?: string;
    availableForSale?: boolean;
    quantityAvailable?: number | null;
    compareAtPrice?: Money | null;
    selectedOptions?: Array<{ name: string; value: string }>;
    image?: GraphImage | null;
    product?: {
      id: string;
      handle: string;
      title: string;
      vendor: string;
      productType: string;
      featuredImage: GraphImage | null;
    };
  };
};

type GraphCart = {
  id: string;
  updatedAt: string;
  checkoutUrl: string;
  totalQuantity: number;
  discountCodes: Array<{ code: string; applicable: boolean }>;
  cost: {
    subtotalAmount: Money;
    subtotalAmountEstimated: boolean;
    totalAmount: Money;
    totalAmountEstimated: boolean;
  };
  lines: {
    nodes: GraphCartLine[];
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
};

type CartUserError = {
  field: string[] | null;
  message: string;
  code?: string | null;
};

type CartWarning = {
  code?: string | null;
  message: string;
  target?: string | null;
};

type GraphCartPayload = {
  cart: GraphCart | null;
  userErrors: CartUserError[];
  warnings?: CartWarning[];
};

type CartQueryResponse = { cart: GraphCart | null };
type CartLinesPageResponse = {
  cart: { lines: GraphCart["lines"] } | null;
};
type CartCreateResponse = { cartCreate: GraphCartPayload };
type CartLinesAddResponse = { cartLinesAdd: GraphCartPayload };
type CartLinesUpdateResponse = { cartLinesUpdate: GraphCartPayload };
type CartLinesRemoveResponse = { cartLinesRemove: GraphCartPayload };
type CartDiscountResponse = { cartDiscountCodesUpdate: GraphCartPayload };
type CartBuyerIdentityResponse = { cartBuyerIdentityUpdate: GraphCartPayload };

type CartLineInput = { merchandiseId: string; quantity: number };
type CartLineUpdate = { id: string; quantity: number };

function toPaise(money: Money | null | undefined) {
  const amount = Number(money?.amount);
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
}

function toImage(image: GraphImage | null | undefined) {
  if (!image?.url) return null;
  return {
    url: image.url,
    altText: image.altText?.trim() || "",
    width: image.width || 1200,
    height: image.height || 1200,
  };
}

async function completeCartLines(cart: GraphCart, session: CartRequestSession) {
  const lines = [...cart.lines.nodes];
  let pageInfo = cart.lines.pageInfo;

  while (pageInfo.hasNextPage) {
    if (!pageInfo.endCursor) {
      throw new Error("Received a non-advancing cart cursor.");
    }
    const data = await shopifyStorefrontRequest<CartLinesPageResponse>(
      CART_LINES_PAGE_QUERY,
      { cartId: cart.id, after: pageInfo.endCursor },
      { buyerIp: session.buyerIp, session },
    );
    if (!data.cart) throw new Error("The bag session expired while it was loading.");

    lines.push(...data.cart.lines.nodes);
    const nextPageInfo = data.cart.lines.pageInfo;
    if (
      nextPageInfo.hasNextPage &&
      (!nextPageInfo.endCursor || nextPageInfo.endCursor === pageInfo.endCursor)
    ) {
      throw new Error("Received a non-advancing cart cursor.");
    }
    pageInfo = nextPageInfo;
  }

  return { ...cart, lines: { nodes: lines, pageInfo } };
}

function normalizeCart(cart: GraphCart) {
  const items = cart.lines.nodes.flatMap((line) => {
    const variant = line.merchandise;
    const product = variant.product;
    if (!variant.id || !product?.handle) return [];
    const compareAtPrice = line.cost.compareAtAmountPerQuantity ?? variant.compareAtPrice;

    const discountAmountPaise = line.discountAllocations.reduce(
      (total, allocation) => total + toPaise(allocation.discountedAmount),
      0,
    );

    return [
      {
        lineId: line.id,
        slug: product.handle,
        productId: product.id,
        productName: product.title,
        variantId: variant.id,
        variantTitle: variant.title || "Default Title",
        selectedOptions: variant.selectedOptions || [],
        quantity: line.quantity,
        availableForSale: Boolean(variant.availableForSale),
        quantityAvailable: variant.quantityAvailable ?? null,
        pricePaise: toPaise(line.cost.amountPerQuantity),
        compareAtPricePaise: compareAtPrice
          ? toPaise(compareAtPrice)
          : null,
        lineSubtotalPaise: toPaise(line.cost.subtotalAmount),
        lineTotalPaise: toPaise(line.cost.totalAmount),
        discountAmountPaise,
        currencyCode: line.cost.totalAmount.currencyCode,
        image: toImage(variant.image || product.featuredImage),
      },
    ];
  });

  return {
    checkoutUrl: cart.checkoutUrl,
    // Analytics needs only the public cart token. Never expose the ?key= secret.
    analyticsCartId: cart.id.split("?")[0],
    analyticsCart: {
      id: cart.id.split("?")[0],
      updatedAt: cart.updatedAt,
      cost: cart.cost,
      lines: { nodes: cart.lines.nodes.flatMap((line) => {
        const variant = line.merchandise;
        const product = variant.product;
        if (!variant.id || !product) return [];
        return [{
          id: line.id.split("?")[0], quantity: line.quantity,
          merchandise: {
            id: variant.id, title: variant.title || product.title,
            price: line.cost.amountPerQuantity,
            product: { id: product.id, title: product.title, handle: product.handle, vendor: product.vendor, productType: product.productType },
          },
        }];
      }) },
    },
    items,
    totalQuantity: cart.totalQuantity,
    subtotalPaise: toPaise(cart.cost.subtotalAmount),
    totalPaise: toPaise(cart.cost.totalAmount),
    discountAmountPaise: items.reduce(
      (total, item) => total + item.discountAmountPaise,
      0,
    ),
    currencyCode: cart.cost.totalAmount.currencyCode,
    subtotalEstimated: cart.cost.subtotalAmountEstimated,
    totalEstimated: cart.cost.totalAmountEstimated,
    discountCodes: cart.discountCodes.map((discount) => ({
      code: discount.code,
      applicable: discount.applicable,
    })),
  };
}

function redactSecrets(value: string) {
  return value.replace(
    /gid:\/\/shopify\/Cart\/[^\s"']+/gi,
    "[redacted Shopify cart]",
  );
}

function normalizeIssues<T extends CartUserError | CartWarning>(issues: T[] = []) {
  return issues.map((issue) => ({
    code: issue.code || null,
    message: redactSecrets(issue.message),
  }));
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}

function setCartCookie(response: NextResponse, cartId: string) {
  response.cookies.set(CART_COOKIE, cartId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: CART_COOKIE_MAX_AGE,
    priority: "high",
  });
  return response;
}

function clearCartCookie(response: NextResponse) {
  response.cookies.set(CART_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
    priority: "high",
  });
  return response;
}


function readQuantity(value: unknown, allowZero = false) {
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  const minimum = allowZero ? 0 : 1;
  return value >= minimum && value <= MAX_QUANTITY ? value : null;
}

function readCartLines(value: unknown): CartLineInput[] | null {
  if (!Array.isArray(value) || value.length > MAX_LINES_PER_REQUEST) return null;
  const lines: CartLineInput[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") return null;
    const merchandiseId = (entry as { merchandiseId?: unknown }).merchandiseId;
    const quantity = readQuantity((entry as { quantity?: unknown }).quantity);
    if (
      typeof merchandiseId !== "string" ||
      !merchandiseId.startsWith("gid://shopify/ProductVariant/") ||
      merchandiseId.length > 256 ||
      quantity === null
    ) {
      return null;
    }
    lines.push({ merchandiseId, quantity });
  }
  return lines;
}

function readLineUpdates(value: unknown): CartLineUpdate[] | null {
  if (!Array.isArray(value) || !value.length || value.length > MAX_LINES_PER_REQUEST) {
    return null;
  }
  const lines: CartLineUpdate[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") return null;
    const id = (entry as { id?: unknown }).id;
    const quantity = readQuantity((entry as { quantity?: unknown }).quantity, true);
    if (
      typeof id !== "string" ||
      !id.startsWith("gid://shopify/") ||
      id.length > 512 ||
      quantity === null
    ) {
      return null;
    }
    lines.push({ id, quantity });
  }
  return lines;
}

function readLineIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.length || value.length > MAX_LINES_PER_REQUEST) {
    return null;
  }
  const lineIds = value.filter(
    (id): id is string =>
      typeof id === "string" &&
      id.startsWith("gid://shopify/") &&
      id.length <= 512,
  );
  return lineIds.length === value.length ? [...new Set(lineIds)] : null;
}

function readDiscountCodes(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > 20) return null;
  const codes = value
    .map((code) => (typeof code === "string" ? code.trim() : ""))
    .filter(Boolean);
  if (codes.length !== value.length || codes.some((code) => code.length > 255)) {
    return null;
  }
  const seen = new Set<string>();
  return codes.filter((code) => {
    const key = code.toLocaleLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function readBuyerIdentity(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const email = typeof input.email === "string" && input.email.trim() ? input.email.trim() : null;
  const phone = typeof input.phone === "string" && input.phone.trim() ? input.phone.trim() : null;
  const countryCode =
    typeof input.countryCode === "string" && input.countryCode.trim()
      ? input.countryCode.trim().toUpperCase()
      : process.env.SHOPIFY_DEFAULT_COUNTRY?.trim().toUpperCase() || "IN";

  const address = input.deliveryAddress as Record<string, unknown> | undefined;
  const deliveryAddressPreferences = address && typeof address === "object"
    ? [
        {
          deliveryAddress: {
            firstName: typeof address.firstName === "string" ? address.firstName.trim() : "",
            lastName: typeof address.lastName === "string" ? address.lastName.trim() : "",
            address1: typeof address.address1 === "string" ? address.address1.trim() : "",
            address2: typeof address.address2 === "string" ? address.address2.trim() : "",
            city: typeof address.city === "string" ? address.city.trim() : "",
            province: typeof address.province === "string" ? address.province.trim() : "",
            zip: typeof address.zip === "string" ? address.zip.trim() : "",
            country: countryCode,
          },
        },
      ]
    : undefined;

  return {
    email,
    phone,
    countryCode,
    ...(deliveryAddressPreferences ? { deliveryAddressPreferences } : {}),
  };
}

async function payloadResponse(payload: GraphCartPayload, session: CartRequestSession) {
  const userErrors = normalizeIssues(payload.userErrors);
  const warnings = normalizeIssues(payload.warnings || []);
  if (!payload.cart) {
    return json(
      {
        error: userErrors[0]?.message || "Unable to update this bag.",
        userErrors,
        warnings,
      },
      422,
    );
  }

  const completeCart = await completeCartLines(payload.cart, session);
  const response = json({
    cart: normalizeCart(completeCart),
    userErrors,
    warnings,
  });
  return setCartCookie(response, completeCart.id);
}

async function createCart(
  lines: CartLineInput[],
  discountCodes: string[],
  session: CartRequestSession,
) {
  const countryCode =
    process.env.SHOPIFY_DEFAULT_COUNTRY?.trim().toUpperCase() || "IN";
  const data = await shopifyStorefrontRequest<CartCreateResponse>(
    CART_CREATE_MUTATION,
    {
      input: {
        lines,
        discountCodes,
        buyerIdentity: { countryCode },
      },
    },
    { buyerIp: session.buyerIp, session },
  );
  return data.cartCreate;
}

async function getCart(request: NextRequest, session: CartRequestSession) {
  const cartId = request.cookies.get(CART_COOKIE)?.value;
  if (!cartId) return json({ cart: null, userErrors: [], warnings: [] });

  try {
    const data = await shopifyStorefrontRequest<CartQueryResponse>(
      CART_QUERY,
      { cartId },
      { buyerIp: session.buyerIp, session },
    );
    if (!data.cart) {
      return clearCartCookie(
        json({ cart: null, userErrors: [], warnings: [] }),
      );
    }
    const completeCart = await completeCartLines(data.cart, session);
    return setCartCookie(
      json({ cart: normalizeCart(completeCart), userErrors: [], warnings: [] }),
      completeCart.id,
    );
  } catch (error) {
    console.error("[cart] GET failed:", error instanceof Error ? error.message : "Unknown error");
    return json(
      { error: "Your bag could not be restored. Please try again." },
      502,
    );
  }
}

async function postCart(request: NextRequest, session: CartRequestSession) {
  let body: Record<string, unknown>;
  try {
    const parsed = await readLimitedJson(request, MAX_CART_BODY_BYTES);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ error: "A valid cart action is required." }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof Error && error.message === "PAYLOAD_TOO_LARGE") {
      return json({ error: "The cart request is too large." }, 413);
    }
    return json({ error: "A valid JSON request is required." }, 400);
  }

  const action = body.action;
  const cartId = request.cookies.get(CART_COOKIE)?.value || null;

  try {
    if (action === "create") {
      const lines = readCartLines(body.lines);
      const discountCodes = readDiscountCodes(body.discountCodes ?? []);
      if (!lines || !discountCodes) {
        return json({ error: "The cart lines or discount codes are invalid." }, 400);
      }
      return payloadResponse(await createCart(lines, discountCodes, session), session);
    }

    if (action === "add") {
      const lines = readCartLines(body.lines);
      if (!lines?.length) {
        return json({ error: "At least one valid merchandise line is required." }, 400);
      }
      if (!cartId) return payloadResponse(await createCart(lines, [], session), session);

      const data = await shopifyStorefrontRequest<CartLinesAddResponse>(
        CART_LINES_ADD_MUTATION,
        { cartId, lines },
        { buyerIp: session.buyerIp, session },
      );
      if (!data.cartLinesAdd.cart) {
        // A null mutation cart can also mean validation failed. Only replace the
        // customer's bag after a separate read confirms it no longer exists.
        const existing = await shopifyStorefrontRequest<CartQueryResponse>(
          CART_QUERY,
          { cartId },
          { buyerIp: session.buyerIp, session },
        );
        if (existing.cart) {
          return payloadResponse({
            ...data.cartLinesAdd,
            cart: existing.cart,
            userErrors: data.cartLinesAdd.userErrors.length
              ? data.cartLinesAdd.userErrors
              : [{ field: null, message: "Shopify did not confirm this bag update. Please try again." }],
          }, session);
        }
        if (existing.cart !== null) {
          throw new Error("Shopify did not confirm whether the existing bag expired.");
        }
        return payloadResponse(await createCart(lines, [], session), session);
      }
      return payloadResponse(data.cartLinesAdd, session);
    }

    if (!cartId) {
      return clearCartCookie(
        json(
          {
            error: "Your Shopify bag has expired. Add the item again to start a new bag.",
            code: "CART_EXPIRED",
          },
          409,
        ),
      );
    }

    if (action === "update") {
      const lines = readLineUpdates(body.lines);
      if (!lines) return json({ error: "The cart line update is invalid." }, 400);
      const data = await shopifyStorefrontRequest<CartLinesUpdateResponse>(
        CART_LINES_UPDATE_MUTATION,
        { cartId, lines },
        { buyerIp: session.buyerIp, session },
      );
      return payloadResponse(data.cartLinesUpdate, session);
    }

    if (action === "remove") {
      const lineIds = readLineIds(body.lineIds);
      if (!lineIds) return json({ error: "The cart line removal is invalid." }, 400);
      const data = await shopifyStorefrontRequest<CartLinesRemoveResponse>(
        CART_LINES_REMOVE_MUTATION,
        { cartId, lineIds },
        { buyerIp: session.buyerIp, session },
      );
      return payloadResponse(data.cartLinesRemove, session);
    }

    if (action === "discount") {
      const discountCodes = readDiscountCodes(body.discountCodes);
      if (!discountCodes) return json({ error: "The discount codes are invalid." }, 400);
      const data = await shopifyStorefrontRequest<CartDiscountResponse>(
        CART_DISCOUNT_CODES_UPDATE_MUTATION,
        { cartId, discountCodes },
        { buyerIp: session.buyerIp, session },
      );
      return payloadResponse(data.cartDiscountCodesUpdate, session);
    }

    if (action === "buyerIdentity") {
      const buyerIdentity = readBuyerIdentity(body.buyerIdentity);
      if (!buyerIdentity) return json({ error: "The buyer identity details are invalid." }, 400);
      const data = await shopifyStorefrontRequest<CartBuyerIdentityResponse>(
        CART_BUYER_IDENTITY_UPDATE_MUTATION,
        { cartId, buyerIdentity },
        { buyerIp: session.buyerIp, session },
      );
      return payloadResponse(data.cartBuyerIdentityUpdate, session);
    }

    return json({ error: "This cart action is not supported." }, 400);
  } catch (error) {
    console.error("[cart] POST failed:", error instanceof Error ? error.message : "Unknown error");
    return json(
      { error: "Unable to update your bag. Please try again." },
      502,
    );
  }
}

// A fresh context per request keeps visitor consent and session cookies isolated.
export async function GET(request: NextRequest) {
  const session = createCartRequestSession(request, getShopifyBuyerIp(request));
  const response = await getCart(request, session);
  session.client.requestContext.applyResponseHeaders(response.headers);
  return response;
}

export async function POST(request: NextRequest) {
  const session = createCartRequestSession(request, getShopifyBuyerIp(request));
  const response = await postCart(request, session);
  session.client.requestContext.applyResponseHeaders(response.headers);
  return response;
}
