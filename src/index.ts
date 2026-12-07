
import { env } from 'cloudflare:workers';
import { endpointURLString } from '@cloudflare/playwright';
import { createMcpAgent } from '@cloudflare/playwright-mcp';

// Browser nach 5 Minuten Inaktivität schließen
// @ts-ignore
const browserEndpoint = endpointURLString(env.BROWSER, {
  keepAlive: 300_000,
});

export const PlaywrightMCP = createMcpAgent(browserEndpoint);

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const { pathname } = new URL(request.url);

    switch (pathname) {
      case '/sse':
      case '/sse/message':
        return PlaywrightMCP.serveSSE('/sse').fetch(request, env, ctx);
      case '/mcp':
        return PlaywrightMCP.serve('/mcp').fetch(request, env, ctx);
      default:
        return new Response('Not Found', { status: 404 });
    }
  },
};
