# Connect your AI to Luzora

Point Claude, ChatGPT, Cursor or any MCP app at Luzora. It can read your tasks and draft new ones, and nothing is added until you approve it.

Luzora speaks **MCP** (Model Context Protocol), the open standard AI apps use to reach other tools. Connect once, then ask your AI to plan in plain words.

## Before you start

- A Luzora account. Reading works on every plan, and so does [giving your AI a few tasks](/docs/mcp/assign-tasks). Drafting tasks needs [Pro](/docs/get-started/plans).
- An AI app that supports remote MCP servers.

## Luzora's MCP address

Every AI app connects to the same address:

```copy
https://app.luzora.app/mcp
```

You sign in to your own Luzora account when the app asks, so the address is safe to share. You'll also find it in the web app under **Settings**, **Integrations**. Luzora is also [listed on Glama](https://glama.ai/mcp/connectors/app.luzora.app/luzora).

## Luzora's logo

Some apps ask you to add a logo when you connect Luzora. Download it here and upload it there.

:::download /assets/brand-kit/logos/luzora-logo-128.png
**Luzora logo**, PNG, 128 × 128
:::

## Connect your app

:::tabs
@tab Claude
1. In Claude, open **Settings**, then **Connectors**.
2. Choose **Add custom connector** and name it **Luzora**.
3. Paste the address above.
4. Sign in to Luzora when Claude asks, and approve access.
@tab ChatGPT
1. In ChatGPT, open **Settings**, then **Connectors**, then **Create**. This needs developer mode.
2. Name it **Luzora** and add the [Luzora logo](#luzora-39-s-logo).
3. Paste the address above.
4. Sign in to Luzora when ChatGPT asks, and approve access.
@tab Cursor
1. Add an HTTP MCP server named `luzora`.
2. Use the address above as its URL.
3. Sign in to Luzora when Cursor opens your browser.

```json
{
  "mcpServers": {
    "luzora": { "url": "https://app.luzora.app/mcp" }
  }
}
```
@tab Other apps
Any app that supports remote MCP servers over HTTP works:

1. Add an HTTP MCP server named `luzora`.
2. Use the address above.
3. Sign in to Luzora when the app opens your browser.
:::

## Check that it works

:::steps
### Find Luzora in your app
Open your app's list of connectors or MCP servers and check that Luzora is connected.

### Ask a question that only reads
```prompt
What's left on my Luzora list today? Don't change anything.
```

### Check the answer
Your AI should call Luzora and list today's tasks. If it says it can't reach Luzora, sign in again from the app's connector settings.
:::

## See and remove connected apps

In the web app, open **Settings**, **Integrations**. You'll see each connected app, when it was last used, and whether it can add tasks directly. Disconnect any app at any time.

An app stays connected when you log out of Luzora in your browser. You don't need to reconnect to get new features either: your AI can ask Luzora what it can do.

## Next

:::cards
- [What your AI can do](/docs/mcp/what-ai-can-do) Read, draft and, if you allow it, act.
- [Give tasks to your AI](/docs/mcp/assign-tasks) It does the work and hands it back to you.
- [Prompts to try](/docs/mcp/prompts) Copy a prompt and paste it into your AI.
:::

Source: https://www.luzora.app/docs/mcp/connect
