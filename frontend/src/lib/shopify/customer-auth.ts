// Server-only: customer credentials must never be imported into a client component.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { normalizeTrackingReference } from "./order-reference";
import {
  createLocalJWKSet,
  EncryptJWT,
  jwtDecrypt,
  jwtVerify,
  type JSONWebKeySet,
  type JWTPayload,
} from "jose";

const CALLBACK_PATH = "/api/customer-account/callback";
const PENDING_SECONDS = 10 * 60;
const SESSION_SECONDS = 60 * 60;
const COOKIE_LIMIT = 3_700;
const DISCOVERY_SECONDS = 5 * 60;
const DEFAULT_API_VERSION = "2026-07";
const GENERIC_FAILURE = "Customer verification is temporarily unavailable. Please try again.";

type Config = {
  origin: string;
  domain: string;
  accountDomain: string | null;
  clientId: string;
  clientSecret: string | null;
  encryptionKey: Uint8Array;
  secure: boolean;
  apiVersion: string;
};

type Discovery = {
  authorizationEndpoint: string;
  tokenEndpoint: string;
  issuer: string;
  jwksUri: string;
  graphqlEndpoint: string;
  idTokenAlgorithms: string[];
};

type PendingLogin = {
  state: string;
  nonce: string;
  verifier: string;
  returnTo: string;
};

export type CustomerSession = { accessToken: string };

export class CustomerAuthError extends Error {
  constructor(public readonly status: number, public readonly code: string) {
    super(status === 401 ? "Please verify your email to continue." : GENERIC_FAILURE);
    this.name = "CustomerAuthError";
  }
}

function unavailable(): never {
  throw new CustomerAuthError(503, "CUSTOMER_AUTH_UNAVAILABLE");
}

function readConfig(): Config {
  const siteValue = process.env.SITE_URL?.trim();
  const domain = process.env.SHOPIFY_STORE_DOMAIN?.trim().replace(/^https:\/\//, "").replace(/\/$/, "").toLowerCase();
  const clientId = process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID?.trim();
  const secretValue = process.env.SHOPIFY_CUSTOMER_SESSION_SECRET?.trim();
  const apiVersion = process.env.SHOPIFY_CUSTOMER_ACCOUNT_API_VERSION?.trim() || DEFAULT_API_VERSION;
  if (!siteValue || !domain || !clientId || !secretValue) unavailable();
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain)) unavailable();
  if (!/^[A-Za-z0-9._-]{1,200}$/.test(clientId)) unavailable();
  if (!/^20\d{2}-(01|04|07|10)$/.test(apiVersion)) unavailable();
  let site: URL;
  try { site = new URL(siteValue); } catch { return unavailable(); }
  // Shopify does not accept HTTP or localhost Customer Account callbacks,
  // including in development. Use a registered HTTPS tunnel or staging origin.
  const hostname = site.hostname.replace(/\.$/, "");
  if (site.protocol !== "https:" || hostname === "localhost" || hostname.endsWith(".localhost") ||
      hostname === "[::1]" || /^127\./.test(hostname)) {
    throw new CustomerAuthError(503, "CUSTOMER_AUTH_HTTPS_REQUIRED");
  }
  if (site.username || site.password || site.search || site.hash || site.pathname !== "/") unavailable();
  if (!/^[A-Za-z0-9+/]{43}=$/.test(secretValue)) unavailable();
  const encryptionKey = Buffer.from(secretValue, "base64");
  if (encryptionKey.length !== 32 || encryptionKey.toString("base64") !== secretValue) unavailable();
  const accountDomain = process.env.SHOPIFY_CUSTOMER_ACCOUNT_DOMAIN?.trim().toLowerCase() || null;
  if (accountDomain && !/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(accountDomain)) unavailable();
  if (accountDomain && (!accountDomain.includes(".") || accountDomain.includes("..") ||
      /^(?:\d{1,3}\.){3}\d{1,3}$/.test(accountDomain))) unavailable();
  const clientSecret = process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET?.trim() || null;
  if (clientSecret && (clientSecret.length > 500 || /[\r\n]/.test(clientSecret))) unavailable();
  return { origin: site.origin, domain, accountDomain, clientId, clientSecret, encryptionKey,
    secure: site.protocol === "https:", apiVersion };
}

export function isCustomerAccountConfigured() {
  try { readConfig(); return true; } catch { return false; }
}

function trustedEndpoint(value: unknown, config: Config): string {
  if (typeof value !== "string" || value.length > 2_048) unavailable();
  let url: URL;
  try { url = new URL(value); } catch { return unavailable(); }
  const trustedHost = url.hostname === config.domain || url.hostname === config.accountDomain ||
    url.hostname === "shopify.com" || url.hostname.endsWith(".shopify.com");
  if (url.protocol !== "https:" || !trustedHost || url.username || url.password ||
      url.port || url.hash || url.search) unavailable();
  return url.href;
}

async function readJsonResponse(response: Response, maximumBytes = 65_536): Promise<unknown> {
  const length = Number(response.headers.get("content-length") || 0);
  if (length > maximumBytes || !response.body) unavailable();
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maximumBytes) {
        await reader.cancel();
        unavailable();
      }
      parts.push(value);
    }
    const joined = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) { joined.set(part, offset); offset += part.length; }
    return JSON.parse(new TextDecoder().decode(joined));
  } catch { return unavailable(); } finally { reader.releaseLock(); }
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) unavailable();
  return value as Record<string, unknown>;
}

async function fetchJson(url: string, init: RequestInit = {}, maximumBytes = 65_536) {
  let response: Response;
  try {
    response = await fetch(url, { ...init, cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(10_000), credentials: "omit" });
  } catch { return unavailable(); }
  if (response.status === 401) throw new CustomerAuthError(401, "CUSTOMER_AUTH_REQUIRED");
  if (!response.ok) unavailable();
  return object(await readJsonResponse(response, maximumBytes));
}

// Only public discovery documents are cached; customer sessions and tokens are never cached here.
let discoveryCache: { key: string; expires: number; value: Promise<Discovery> } | undefined;

async function discover(config: Config): Promise<Discovery> {
  const key = `${config.domain}|${config.accountDomain || ""}|${config.apiVersion}`;
  if (discoveryCache?.key === key && discoveryCache.expires > Date.now()) return discoveryCache.value;
  const value = (async () => {
    const [openid, api] = await Promise.all([
      fetchJson(`https://${config.domain}/.well-known/openid-configuration`),
      fetchJson(`https://${config.domain}/.well-known/customer-account-api`),
    ]);
    const graphqlUrl = new URL(trustedEndpoint(api.graphql_api, config));
    if (!/\/customer\/api\/20\d{2}-(01|04|07|10)\/graphql$/.test(graphqlUrl.pathname)) unavailable();
    graphqlUrl.pathname = graphqlUrl.pathname.replace(/\/20\d{2}-\d{2}\/graphql$/, `/${config.apiVersion}/graphql`);
    const idTokenAlgorithms = Array.isArray(openid.id_token_signing_alg_values_supported)
      ? openid.id_token_signing_alg_values_supported.filter((value): value is string =>
        typeof value === "string" && ["RS256", "ES256"].includes(value)) : [];
    if (!idTokenAlgorithms.length) unavailable();
    trustedEndpoint(openid.issuer, config);
    return {
      authorizationEndpoint: trustedEndpoint(openid.authorization_endpoint, config),
      tokenEndpoint: trustedEndpoint(openid.token_endpoint, config),
      issuer: openid.issuer as string,
      jwksUri: trustedEndpoint(openid.jwks_uri, config),
      graphqlEndpoint: graphqlUrl.href,
      idTokenAlgorithms,
    };
  })();
  const entry = { key, expires: Date.now() + DISCOVERY_SECONDS * 1_000, value };
  discoveryCache = entry;
  try { return await value; } catch (error) {
    if (discoveryCache === entry) discoveryCache = undefined;
    throw error;
  }
}

function cookieName(config: Config, kind: "session" | "pending") {
  return `${config.secure ? "__Host-" : ""}naturemist_customer_${kind}`;
}

function cookieValue(request: Request, name: string) {
  const values = (request.headers.get("cookie") || "").split(";")
    .map((part) => part.trim()).filter((part) => part.startsWith(`${name}=`))
    .map((part) => part.slice(name.length + 1));
  if (values.length !== 1 || values[0].length > COOKIE_LIMIT) return null;
  return values[0];
}

function setCookie(response: Response, config: Config, kind: "session" | "pending", value: string, seconds: number) {
  if (value.length > COOKIE_LIMIT) unavailable();
  response.headers.append("Set-Cookie", `${cookieName(config, kind)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${config.secure ? "; Secure" : ""}`);
}

async function seal(config: Config, purpose: "session" | "pending", payload: JWTPayload, seconds: number) {
  const value = await new EncryptJWT({ ...payload, purpose, shopDomain: config.domain })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM", typ: "JWT" })
    .setIssuer(config.origin).setAudience(config.clientId).setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1_000) + seconds).encrypt(config.encryptionKey);
  if (value.length > COOKIE_LIMIT) unavailable();
  return value;
}

async function unseal(config: Config, purpose: "session" | "pending", value: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtDecrypt(value, config.encryptionKey, {
      keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"],
      issuer: config.origin, audience: config.clientId, typ: "JWT", requiredClaims: ["exp", "iat"],
      maxTokenAge: purpose === "session" ? SESSION_SECONDS : PENDING_SECONDS,
    });
    if (payload.purpose !== purpose || payload.shopDomain !== config.domain) return null;
    return payload;
  } catch { return null; }
}

export async function getCustomerSession(request: Request): Promise<CustomerSession | null> {
  try {
    const config = readConfig();
    const value = cookieValue(request, cookieName(config, "session"));
    if (!value) return null;
    const payload = await unseal(config, "session", value);
    if (!payload || typeof payload.accessToken !== "string" || !payload.accessToken ||
        payload.accessToken.length > 2_500 || /[\r\n]/.test(payload.accessToken)) return null;
    return { accessToken: payload.accessToken };
  } catch { return null; }
}

export function authJson(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: {
    "Cache-Control": "private, no-store, max-age=0",
    Pragma: "no-cache", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff",
  } });
}

export function requireSameOriginJson(request: Request) {
  const { origin } = readConfig();
  if (request.headers.get("origin") !== origin ||
      (request.headers.has("sec-fetch-site") && request.headers.get("sec-fetch-site") !== "same-origin")) {
    throw new CustomerAuthError(403, "CUSTOMER_REQUEST_FORBIDDEN");
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new CustomerAuthError(415, "CUSTOMER_REQUEST_INVALID");
  }
}

function returnPath(value: unknown): string {
  if (value === undefined) return "/track-order";
  if (typeof value !== "string" || value.length > 500 || !value.startsWith("/") ||
      value.startsWith("//") || /[\u0000-\u001f\u007f\\]/.test(value)) {
    throw new CustomerAuthError(400, "CUSTOMER_RETURN_PATH_INVALID");
  }
  const url = new URL(value, "https://return.invalid");
  if (url.origin !== "https://return.invalid" || url.hash ||
      !(/^\/shop\/[a-z0-9][a-z0-9-]*$/.test(url.pathname) || ["/track-order", "/reviews"].includes(url.pathname))) {
    throw new CustomerAuthError(400, "CUSTOMER_RETURN_PATH_INVALID");
  }
  const keys = Array.from(url.searchParams.keys());
  if (new Set(keys).size !== keys.length || keys.some((key) =>
    url.pathname === "/track-order"
      ? !["ref", "reference"].includes(key) || !normalizeTrackingReference(url.searchParams.get(key))
      : key !== "review" || url.searchParams.get(key) !== "true")) {
    throw new CustomerAuthError(400, "CUSTOMER_RETURN_PATH_INVALID");
  }
  if (url.pathname === "/track-order" && keys.length > 1) throw new CustomerAuthError(400, "CUSTOMER_RETURN_PATH_INVALID");
  if (url.pathname === "/track-order" && keys.length === 1) {
    url.searchParams.set(keys[0], normalizeTrackingReference(url.searchParams.get(keys[0]))!);
  }
  return `${url.pathname}${url.search}`;
}

async function readSmallJson(request: Request): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader();
  if (!reader) throw new CustomerAuthError(400, "CUSTOMER_REQUEST_INVALID");
  const parts: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 2_048) { await reader.cancel(); throw new CustomerAuthError(413, "CUSTOMER_REQUEST_TOO_LARGE"); }
      parts.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const part of parts) { bytes.set(part, offset); offset += part.length; }
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid body");
    return value as Record<string, unknown>;
  } catch (error) {
    if (error instanceof CustomerAuthError) throw error;
    throw new CustomerAuthError(400, "CUSTOMER_REQUEST_INVALID");
  } finally { reader.releaseLock(); }
}

function safeError(error: unknown) {
  const status = error instanceof CustomerAuthError ? error.status : 503;
  const code = error instanceof CustomerAuthError ? error.code : "CUSTOMER_AUTH_UNAVAILABLE";
  if (process.env.NODE_ENV === "development" && code === "CUSTOMER_AUTH_HTTPS_REQUIRED") {
    return authJson({ success: false, code,
      error: "Shopify sign-in requires an HTTPS tunnel or staging address. Set SITE_URL to that HTTPS origin, register its /api/customer-account/callback URL in Shopify, and open the app at that address. Localhost callbacks are not supported." }, status);
  }
  return authJson({ success: false, code,
    error: status === 503 ? GENERIC_FAILURE : "We could not start verification. Please refresh the page and try again." }, status);
}

export async function customerLogin(request: Request): Promise<Response> {
  try {
    requireSameOriginJson(request);
    const body = await readSmallJson(request);
    if (Object.keys(body).some((key) => key !== "returnTo")) throw new CustomerAuthError(400, "CUSTOMER_REQUEST_INVALID");
    const destination = returnPath(body.returnTo);
    const config = readConfig();
    const endpoints = await discover(config);
    const pending: PendingLogin = { state: randomBytes(32).toString("base64url"),
      nonce: randomBytes(32).toString("base64url"), verifier: randomBytes(32).toString("base64url"), returnTo: destination };
    const challenge = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pending.verifier));
    const url = new URL(endpoints.authorizationEndpoint);
    url.searchParams.set("client_id", config.clientId);
    url.searchParams.set("scope", "openid email customer-account-api:full");
    url.searchParams.set("response_type", "code");
    url.searchParams.set("redirect_uri", `${config.origin}${CALLBACK_PATH}`);
    url.searchParams.set("state", pending.state);
    url.searchParams.set("nonce", pending.nonce);
    url.searchParams.set("code_challenge", Buffer.from(challenge).toString("base64url"));
    url.searchParams.set("code_challenge_method", "S256");
    const cookie = await seal(config, "pending", pending, PENDING_SECONDS);
    const response = authJson({ success: true, url: url.href });
    setCookie(response, config, "pending", cookie, PENDING_SECONDS);
    return response;
  } catch (error) { return safeError(error); }
}

function sameSecret(left: unknown, right: string) {
  if (typeof left !== "string") return false;
  const a = Buffer.from(left); const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function pendingLogin(request: Request, config: Config): Promise<PendingLogin | null> {
  const value = cookieValue(request, cookieName(config, "pending"));
  const payload = value ? await unseal(config, "pending", value) : null;
  if (!payload || typeof payload.state !== "string" || !/^[\w-]{43}$/.test(payload.state) ||
      typeof payload.nonce !== "string" || !/^[\w-]{43}$/.test(payload.nonce) ||
      typeof payload.verifier !== "string" || !/^[\w-]{43}$/.test(payload.verifier)) return null;
  try {
    return { state: payload.state, nonce: payload.nonce, verifier: payload.verifier, returnTo: returnPath(payload.returnTo) };
  } catch { return null; }
}

function authRedirect(config: Config, path: string) {
  const response = new Response(null, { status: 303, headers: {
    Location: new URL(path, config.origin).href, "Cache-Control": "private, no-store, max-age=0",
    Pragma: "no-cache", "Referrer-Policy": "no-referrer",
  } });
  setCookie(response, config, "pending", "", 0);
  return response;
}

export async function customerCallback(request: Request): Promise<Response> {
  let config: Config;
  try { config = readConfig(); } catch (error) { return safeError(error); }
  let destination = "/track-order";
  let boundToPendingLogin = false;
  try {
    const pending = await pendingLogin(request, config);
    if (pending) destination = pending.returnTo;
    const params = new URL(request.url).searchParams;
    if (!pending || params.getAll("state").length !== 1 ||
        !sameSecret(params.get("state"), pending.state)) unavailable();
    boundToPendingLogin = true;
    if (params.has("error") || params.getAll("code").length !== 1) unavailable();
    const code = params.get("code") || "";
    if (!code || code.length > 2_048 || /[\r\n]/.test(code)) unavailable();
    const endpoints = await discover(config);
    if (params.has("iss") && (params.getAll("iss").length !== 1 || params.get("iss") !== endpoints.issuer)) unavailable();
    const form = new URLSearchParams({ grant_type: "authorization_code", client_id: config.clientId,
      redirect_uri: `${config.origin}${CALLBACK_PATH}`, code, code_verifier: pending.verifier });
    const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "NatureMist-Customer-Verification/1.0" };
    if (config.clientSecret) headers.Authorization = `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")}`;
    const tokens = await fetchJson(endpoints.tokenEndpoint, { method: "POST", headers, body: form });
    if (typeof tokens.access_token !== "string" || !tokens.access_token || tokens.access_token.length > 2_500 ||
        /[\r\n]/.test(tokens.access_token) || typeof tokens.id_token !== "string" || tokens.id_token.length > 16_000 ||
        typeof tokens.expires_in !== "number" || !Number.isFinite(tokens.expires_in) || tokens.expires_in <= 30) unavailable();
    const jwks = await fetchJson(endpoints.jwksUri);
    if (!Array.isArray(jwks.keys) || !jwks.keys.length || jwks.keys.length > 20) unavailable();
    const { payload } = await jwtVerify(tokens.id_token, createLocalJWKSet(jwks as unknown as JSONWebKeySet), {
      algorithms: endpoints.idTokenAlgorithms, issuer: endpoints.issuer, audience: config.clientId,
      requiredClaims: ["exp", "iat", "sub", "nonce"], maxTokenAge: PENDING_SECONDS, clockTolerance: 5,
    });
    if (!sameSecret(payload.nonce, pending.nonce) || typeof payload.sub !== "string" || !payload.sub ||
        (payload.azp !== undefined && payload.azp !== config.clientId) ||
        (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== config.clientId)) unavailable();
    if (payload.at_hash !== undefined) {
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tokens.access_token)));
      if (!sameSecret(payload.at_hash, Buffer.from(digest.slice(0, digest.length / 2)).toString("base64url"))) unavailable();
    }
    const lifetime = Math.min(SESSION_SECONDS, Math.floor(tokens.expires_in) - 30,
      Math.floor(Number(payload.exp) - Date.now() / 1_000));
    if (lifetime <= 0) unavailable();
    const session = await seal(config, "session", { accessToken: tokens.access_token }, lifetime);
    const response = authRedirect(config, destination);
    setCookie(response, config, "session", session, lifetime);
    return response;
  } catch {
    const target = new URL(destination, config.origin);
    target.searchParams.set("authError", "verification_failed");
    const response = authRedirect(config, `${target.pathname}${target.search}`);
    // Unsolicited or mismatched callbacks must not sign out an existing session.
    if (boundToPendingLogin) setCookie(response, config, "session", "", 0);
    return response;
  }
}

export async function customerLogout(request: Request): Promise<Response> {
  try {
    requireSameOriginJson(request);
    const config = readConfig();
    // App logout does not end Shopify SSO. The customer can sign out on the
    // hosted account's Profile page before verifying a different email.
    const response = authJson({ success: true, customerAccountUrl: `https://${config.domain}/account` });
    setCookie(response, config, "session", "", 0);
    setCookie(response, config, "pending", "", 0);
    return response;
  } catch (error) { return safeError(error); }
}

export async function customerAccountQuery<T>(accessToken: string, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  if (!accessToken || accessToken.length > 2_500 || /[\r\n]/.test(accessToken)) throw new CustomerAuthError(401, "CUSTOMER_AUTH_REQUIRED");
  const config = readConfig();
  const endpoints = await discover(config);
  const result = await fetchJson(endpoints.graphqlEndpoint, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: accessToken,
      "User-Agent": "NatureMist-Customer-Verification/1.0" }, body: JSON.stringify({ query, variables }),
  }, 2 * 1024 * 1024);
  if (Array.isArray(result.errors) && result.errors.length) {
    if (result.errors.some((error: unknown) => error && typeof error === "object" &&
      "extensions" in error && (error as { extensions?: { code?: string } }).extensions?.code === "UNAUTHENTICATED")) {
      throw new CustomerAuthError(401, "CUSTOMER_AUTH_REQUIRED");
    }
    unavailable();
  }
  if (!result.data || typeof result.data !== "object" || Array.isArray(result.data)) unavailable();
  return result.data as T;
}
