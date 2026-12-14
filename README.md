# Xread MCP

Read-only MCP server for [Xread](https://xreadapi.com), a paid API for public posts and profiles on X. It cannot post, like, follow, repost, or send messages.

Install from this repository, or follow the same steps at [xreadapi.com/docs/mcp](https://xreadapi.com/docs/mcp). The docs overview links to that page.

A successful tool call costs **1 credit**, the same as one HTTP call. `xread-account` is free and only returns the balance and key prefixes, never the full key. Credits are bought at [the dashboard](https://xreadapi.com/dashboard). Packs start at $1.

## 1. Create a key

Sign in with Google at [xreadapi.com](https://xreadapi.com). A new account starts with 10 credits. On the dashboard, create a key. It is 51 characters and starts with `xr_live_`.

Put that key in the host config below. Do not paste it into a chat, and do not commit it.

## 2. Install

Requires Node.js 20 or newer.

```bash
git clone https://github.com/yyjTom/xread-mcp.git
cd xread-mcp
npm install
```

The launch command is `node src/index.js`, run from the cloned directory. The sections below use that command with an absolute path.

Check it before connecting a host. This should print one line to the terminal and then wait. Stop it with Ctrl+C.

```bash
# macOS / Linux
XREAD_API_KEY=xr_live_your_key node src/index.js

# Windows PowerShell
$env:XREAD_API_KEY="xr_live_your_key"; node src/index.js
```

Expected line: `xread MCP server running on stdio`

## 3. Connect a host

Replace `C:/path/to/xread-mcp` with the folder you cloned. Keep the key in `env`. The server reads `XREAD_API_KEY` and sends it as the `X-API-Key` header.

### Cursor

Create `.cursor/mcp.json` in the project where you want the tools, or add the same block in Cursor Settings → MCP.

```json
{
  "mcpServers": {
    "xread": {
      "command": "node",
      "args": ["C:/path/to/xread-mcp/src/index.js"],
      "env": {
        "XREAD_API_KEY": "xr_live_your_key"
      }
    }
  }
}
```

Reload MCP servers. In Agent chat, ask: "Search the latest public posts about OpenAI and show the credit balance first."

### Claude Code

From any directory:

```bash
claude mcp add xread -- node C:/path/to/xread-mcp/src/index.js
```

Then set `XREAD_API_KEY` in the environment Claude Code inherits, or use `claude mcp add` with env in the desktop config. Run `/mcp` and confirm `xread` lists 11 tools.

### Claude Desktop

Edit the config file:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "xread": {
      "command": "node",
      "args": ["C:/path/to/xread-mcp/src/index.js"],
      "env": {
        "XREAD_API_KEY": "xr_live_your_key"
      }
    }
  }
}
```

Restart Claude Desktop.

### VS Code (Copilot)

Create `.vscode/mcp.json`:

```json
{
  "servers": {
    "xread": {
      "type": "stdio",
      "command": "node",
      "args": ["C:/path/to/xread-mcp/src/index.js"],
      "env": {
        "XREAD_API_KEY": "xr_live_your_key"
      }
    }
  }
}
```

## Tools

| Tool | What it reads | Credit |
| --- | --- | --- |
| `xread-account` | Balance, plan, key prefixes | free |
| `xread-search-posts` | Public posts for a query (`Latest` or `Top`) | 1 |
| `xread-get-post` | One public post by id | 1 |
| `xread-post-replies` | Replies to one post | 1 |
| `xread-post-thread` | A post and its thread | 1 |
| `xread-get-profile` | One public profile | 1 |
| `xread-user-posts` | Posts by one account | 1 |
| `xread-followers` | One page of followers | 1 |
| `xread-following` | One page of following | 1 |
| `xread-check-follow` | Whether one account follows another | 1 |
| `xread-trends` | Trends for a country, default `UnitedStates` | 1 |

Paged tools take `cursor` from the previous JSON. Each extra page is another credit. Usernames are 1–15 letters, numbers, or underscores, with no `@`.

A provider failure comes back as a tool error and is not charged. HTTP 402 means the balance is empty.

Optional: `XREAD_API_BASE` overrides the API origin. The default is `https://api.xreadapi.com`.

## Call the API without MCP

The same read, with no extra packages:

```python
import json, os, urllib.parse, urllib.request

key = os.environ["XREAD_API_KEY"]
query = urllib.parse.urlencode({"query": "openai", "type": "Latest"})
request = urllib.request.Request(
    "https://api.xreadapi.com/v1/tweets/search?" + query,
    headers={"X-API-Key": key},
)
with urllib.request.urlopen(request, timeout=30) as response:
    print(json.load(response))
```

Parameter tables for every route: [xreadapi.com/docs](https://xreadapi.com/docs).

## Develop

```bash
npm test
```
