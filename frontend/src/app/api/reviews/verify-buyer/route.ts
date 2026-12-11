import { authJson, CustomerAuthError, getCustomerSession, isCustomerAccountConfigured, requireSameOriginJson } from "@/lib/shopify/customer-auth";
import { CustomerRequestError, normalizeProductId, readCustomerJsonBody, verifyCustomerPurchase } from "@/lib/shopify/customer-orders";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    if (!isCustomerAccountConfigured()) return authJson({ verified: false, error: "Purchase verification is temporarily unavailable. Please contact support." }, 503);
    requireSameOriginJson(request);
    const session = await getCustomerSession(request);
    if (!session) return authJson({ verified: false, authenticationRequired: true, error: "Verify your email with Shopify to confirm your purchase." }, 401);
    const body = await readCustomerJsonBody(request);
    const productId = normalizeProductId(body.productId);
    if (!productId) return authJson({ verified: false, error: "A valid Shopify product is required." }, 400);
    const result = await verifyCustomerPurchase(session.accessToken, productId);
    return authJson(result, 200);
  } catch (error) {
    if (error instanceof CustomerRequestError) return authJson({ verified: false, error: "Invalid verification request." }, error.status);
    if (error instanceof CustomerAuthError && error.status === 401) {
      return authJson({ verified: false, authenticationRequired: true, error: "Your verification has expired. Please sign in again." }, 401);
    }
    if (error instanceof CustomerAuthError && (error.status === 403 || error.status === 415)) {
      return authJson({ verified: false, error: "Invalid verification request." }, error.status);
    }
    return authJson({ verified: false, error: "Purchase verification is temporarily unavailable. Please try again." }, 503);
  }
}