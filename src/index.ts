import { env } from "cloudflare:workers";

import { createMcpAgent } from "@cloudflare/playwright-mcp";

export const PlaywrightMCP = createMcpAgent(env.BROWSER);

type AppEnv = Env & {
  MCP_AUTH_TOKEN?: string;
};

async function matchesBearerToken(request: Request, expectedToken: string): Promise<boolean> {
  const authorization = request.headers.get("Authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match || match[1].length > 4096) return false;

  // Compare fixed-length SHA-256 digests to avoid a simple early-exit string comparison.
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

    let handler: { fetch(request: Request, env: AppEnv, ctx: ExecutionContext): Promise<Response> } | undefined;
    if (pathname === "/sse" || pathname === "/sse/message") {
      handler = PlaywrightMCP.serveSSE("/sse");
    } else if (pathname === "/mcp") {
      handler = PlaywrightMCP.serve("/mcp");
    } else {
      return new Response("Not Found", { status: 404 });
    }

    // Fail closed: never expose browser-control tools if the secret is missing.
    const expectedToken = env.MCP_AUTH_TOKEN;
    if (!expectedToken || expectedToken.length < 32) {
      return new Response("MCP authentication is not configured", { status: 503 });
    }

    if (!(await matchesBearerToken(request, expectedToken))) {
      return new Response("Unauthorized", {
        status: 401,
        headers: { "WWW-Authenticate": "Bearer" },
      });
    }

    return handler.fetch(request, env, ctx);
  },
};
