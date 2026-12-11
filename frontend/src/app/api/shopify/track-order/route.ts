import { authJson, CustomerAuthError, getCustomerSession, isCustomerAccountConfigured, requireSameOriginJson } from "@/lib/shopify/customer-auth";
import { CustomerRequestError, getTrackedCustomerOrder, normalizeTrackingReference, readCustomerJsonBody } from "@/lib/shopify/customer-orders";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    if (!isCustomerAccountConfigured()) return authJson({ success: false, error: "Secure order tracking is temporarily unavailable. Please contact support." }, 503);
    requireSameOriginJson(request);
    const session = await getCustomerSession(request);
    if (!session) return authJson({ success: false, authenticationRequired: true, error: "Verify your email with Shopify to view your order." }, 401);
    const body = await readCustomerJsonBody(request);
    const reference = normalizeTrackingReference(body.reference);
    if (!reference) return authJson({ success: false, error: "Enter a valid order number, such as #9999." }, 400);
    const order = await getTrackedCustomerOrder(session.accessToken, reference);
    if (!order) return authJson({ success: false, found: false, error: "We could not find this order for the signed-in customer." }, 404);
    return authJson({ success: true, found: true, order }, 200);
  } catch (error) {
    if (error instanceof CustomerRequestError) return authJson({ success: false, error: "Invalid tracking request." }, error.status);
    if (error instanceof CustomerAuthError && error.status === 401) {
      return authJson({ success: false, authenticationRequired: true, error: "Your verification has expired. Please sign in again." }, 401);
    }
    if (error instanceof CustomerAuthError && (error.status === 403 || error.status === 415)) {
      return authJson({ success: false, error: "Invalid tracking request." }, error.status);
    }
    return authJson({ success: false, error: "Order tracking is temporarily unavailable. Please try again." }, 503);
  }
}
