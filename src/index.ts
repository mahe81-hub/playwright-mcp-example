import { env } from "cloudflare:workers";

import { createMcpAgent } from "@cloudflare/playwright-mcp";

export const PlaywrightMCP = createMcpAgent(env.BROWSER);

type AppEnv = Env & {
  MCP_AUTH_TOKEN?: string;
};

async function hasValidBearerToken(request: Request, expectedToken: string): Promise<boolean> {
  const authorization = request.headers.get("Authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match || match[1].length > 4096) return false;

  const encoder = new TextEncoder();
  const [providedDigest, expectedDigest] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(match[1])),
    crypto.subtle.digest("SHA-256", encoder.encode(expectedToken)),
  ]);

  const provided = new Uint8Array(providedDigest);
  const expected = new Uint8Array(expectedDigest);
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= provided[index] ^ expected[index];
  }
  return difference === 0;
}

export default {
  async fetch(request: Request, env: AppEnv, ctx: ExecutionContext): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname !== "/sse" && pathname !== "/sse/message" && pathname !== "/mcp") {
      return new Response("Not Found", { status: 404 });
    }

    // Fail closed: never expose browser-control tools if the secret is missing or weak.
    const expectedToken = env.MCP_AUTH_TOKEN;
    if (!expectedToken || expectedToken.length < 32) {
      return new Response("MCP authentication is not configured", { status: 503 });
    }

    if (!(await hasValidBearerToken(request, expectedToken))) {
      return new Response("Unauthorized", {
        status: 401,
        headers: { "WWW-Authenticate": "Bearer" },
      });
    }

    // Match Cloudflare's documented route-to-handler mapping after authentication.
    if (pathname === "/sse" || pathname === "/sse/message") {
      return PlaywrightMCP.serveSSE("/sse").fetch(request, env, ctx);
    }
    return PlaywrightMCP.serve("/mcp").fetch(request, env, ctx);
  },
};
