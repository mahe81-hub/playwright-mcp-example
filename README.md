# Cloudflare Playwright MCP – secured example

This repository runs Cloudflare's Playwright MCP server on a Cloudflare Worker. It exposes browser-control tools, so **do not deploy it without authentication**.

## Security model

- Every MCP endpoint (`/mcp`, `/sse`, and `/sse/message`) requires an HTTP header:
  `Authorization: Bearer <MCP_AUTH_TOKEN>`.
- If the Worker secret is missing, the Worker fails closed with HTTP 503. Invalid or missing credentials receive HTTP 401.
- Never put the token in a URL, source file, Git commit, screenshot, or chat message.
- This token protects access to the MCP server. It does **not** restrict which websites the browser can visit. Browser hostname guardrails are a separate control and are not configured by this example yet.

## Install

Requires Node.js 18 or newer.

The repository currently has no committed `package-lock.json`. On the first setup, run:

```bash
npm install
```

This creates `package-lock.json`. Review and commit that generated lock file. After the lock file is committed, use `npm ci` for clean, reproducible installs.

Then run the type/build check:

```bash
npm run build
```

## Configure and deploy

Before deployment, verify the Cloudflare account's Browser Run plan, usage limits, and possible charges. This repository does not guarantee that browser usage is free.

1. Deploy the Worker once. Without the secret, its MCP endpoints remain unavailable (HTTP 503).
2. Set a long, unique secret using the Cloudflare CLI:

   ```bash
   npx wrangler secret put MCP_AUTH_TOKEN
   ```

   Enter the secret only into the CLI prompt. Do not commit it.
3. The secret update deploys the Worker. Confirm that an unauthenticated request receives HTTP 401 (or 503 if the secret is not configured) before connecting any client.
4. Configure the MCP client to send the static HTTP header `Authorization` with value `Bearer <your-secret>`. Do not paste the secret into a public issue or this README.

Deployment and Browser Run may incur charges depending on the Cloudflare account and usage. Do not deploy until the account's billing and limits have been checked.

## Claude remote connector

Use the Worker URL as the remote MCP server URL and configure the required static header in the connector's authentication/header settings. The exact supported transport and header setup must be tested with the selected Claude client before relying on it. Do not disable authentication to make a connection test pass.

## Remaining security work

The current `createMcpAgent` wrapper accepts only its documented vision/capabilities options and converts the Browser Run binding into a CDP endpoint. It does not expose the Browser Run `guardrails` launch option. Therefore this example cannot currently enforce a hostname allowlist through the wrapper, and no hostname restriction should be assumed. A reviewed wrapper fork or different integration is required before using this browser with untrusted sites.

The available browser automation tools can navigate and interact with pages. This example does not provide a verified read-only tool mode, per-user permissions, or rate limiting. The bearer token is a shared credential, not individual user identity.

This example adds an authentication gate, but it does not yet impose a browser hostname allowlist, per-user authorization, or rate limiting. Treat the browser as capable of actions on websites. Do not connect it to sensitive accounts or allow unattended actions until those controls and the end-to-end behavior have been independently reviewed.

## Routes

- `/mcp` – Streamable HTTP MCP endpoint.
- `/sse` and `/sse/message` – SSE MCP endpoints.
