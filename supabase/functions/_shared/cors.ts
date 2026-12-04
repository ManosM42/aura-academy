
// supabase/functions/_shared/cors.ts
//
// Dynamic CORS handling for all Edge Functions.
// Reflects any valid HTTP/HTTPS page origin.
// Authentication and authorization remain enforced independently.

const ALLOW_HEADERS = [
  "authorization",
  "apikey",
  "x-client-info",
  "content-type",
  "accept",
  "accept-language",
  "x-supabase-api-version",
  "x-retry-count",
  "traceparent",
  "tracestate",
  "baggage",
].join(", ");

const ALLOW_METHODS = "GET, POST, PUT, DELETE, OPTIONS";

/**
 * Validates an HTTP/HTTPS origin and returns its canonical origin.
 *
 * Accepts:
 *   https://theauramethod.site
 *   https://preview.example.com
 *   http://localhost:5173
 *   http://anything.sslip.io
 *
 * Rejects:
 *   null
 *   FTP
 *   URLs containing paths, queries or credentials.
 */
function getValidOrigin(origin: string | null): string | null {
  if (!origin || origin === "null") return null;

  try {
    const url = new URL(origin);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    if (url.username || url.password) {
      return null;
    }

    // An Origin must contain only scheme + host + port.
    // Reject paths, queries, fragments and non-canonical origins.
    if (url.origin !== origin.toLowerCase()) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Any valid HTTP/HTTPS origin is accepted.
 * This is CORS policy, NOT authentication.
 */
export function isAllowedOrigin(origin: string | null): origin is string {
  return getValidOrigin(origin) !== null;
}

/**
 * Builds CORS headers for the requesting page.
 */
export function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": ALLOW_HEADERS,
    "Access-Control-Allow-Methods": ALLOW_METHODS,
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };

  const validOrigin = getValidOrigin(origin);

  if (validOrigin) {
    headers["Access-Control-Allow-Origin"] = validOrigin;
  }

  return headers;
}

/**
 * Handles OPTIONS preflight requests.
 */
export function preflight(req: Request): Response | null {
  if (req.method !== "OPTIONS") return null;

  const origin = req.headers.get("Origin");

  if (!isAllowedOrigin(origin)) {
    return new Response(null, {
      status: 403,
      headers: { Vary: "Origin" },
    });
  }

  return new Response(null, {
    status: 204,
    headers: corsHeaders(origin),
  });
}

/**
 * JSON response with CORS headers, including error responses.
 */
export function json(
  body: unknown,
  status: number,
  origin: string | null,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json",
      ...extraHeaders,
    },
  });
}

/**
 * Wraps a handler:
 * - Automatically answers OPTIONS.
 * - Adds CORS headers to every response.
 * - Makes thrown errors readable as JSON.
 */
export function withCors(
  handler: (req: Request, origin: string | null) => Promise<Response> | Response,
): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    const pre = preflight(req);
    if (pre) return pre;

    const origin = req.headers.get("Origin");

    try {
      const res = await handler(req, origin);

      const headers = new Headers(res.headers);

      for (const [key, value] of Object.entries(corsHeaders(origin))) {
        if (!headers.has(key)) {
          headers.set(key, value);
        }
      }

      return new Response(res.body, {
        status: res.status,
        headers,
      });
    } catch (err) {
      console.error("[edge function error]", err);

      return json(
        { error: "Internal server error" },
        500,
        origin,
      );
    }
  };
}
