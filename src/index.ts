import { env } from 'cloudflare:workers';
import { createMcpAgent } from '@cloudflare/playwright-mcp';

export const PlaywrightMCP = createMcpAgent(env.BROWSER);

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const { pathname } = new URL(request.url);

    if (pathname === '/browser-check') {
      try {
        const session = await env.BROWSER.launch();

        const response = await session.webSocket.fetch(
          'https://browser-binding.invalid',
          { headers: { Upgrade: 'websocket' } }
        );

        if (!response.webSocket) {
          await env.BROWSER.closeSession(session.sessionId);
          return Response.json({
            ok: false,
            stage: 'websocket',
            status: response.status
          });
        }

        response.webSocket.accept();
        response.webSocket.close();
        await env.BROWSER.closeSession(session.sessionId);

        return Response.json({
          ok: true,
          result: 'Browser und WebSocket funktionieren'
        });
      } catch (error) {
        return Response.json({
          ok: false,
          error: String(error)
        });
      }
    }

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
