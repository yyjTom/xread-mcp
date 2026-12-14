import assert from "node:assert/strict"
import { once } from "node:events"
import { spawn } from "node:child_process"
import { fileURLToPath } from "node:url"
import { Client, InMemoryTransport } from "@modelcontextprotocol/client"
import { createServer } from "../src/server.js"

const root = fileURLToPath(new URL("..", import.meta.url))

function textOf(result) {
  const block = result.content?.find((item) => item.type === "text")
  return block?.text ?? ""
}

async function withClient(fetchImpl, env, run) {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  const server = createServer({ env, fetchImpl })
  const client = new Client({ name: "xread-test", version: "0.0.0" })
  await server.connect(serverTransport)
  await client.connect(clientTransport)
  try {
    return await run(client)
  } finally {
    await client.close()
  }
}

function fakeFetch(handler) {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init })
    const outcome = await handler(url, init)
    return new Response(JSON.stringify(outcome.body), { status: outcome.status })
  }
  return { calls, fetchImpl }
}

const env = { XREAD_API_KEY: "xr_live_test_key", XREAD_API_BASE: "https://api.xreadapi.com" }

const { calls, fetchImpl } = fakeFetch(async (url) => {
  const href = String(url)
  if (href.endsWith("/v1/me")) {
    return {
      status: 200,
      body: {
        credits: 9,
        email: "dev@example.com",
        plan: null,
        keys: [{ id: "key_1", key_prefix: "xr_live_tes", api_key: "xr_live_full_secret", created_at: 1 }],
      },
    }
  }
  if (href.includes("/v1/tweets/search")) {
    return { status: 200, body: { data: [{ id: "1", text: "hello" }], cursor: "next", credits_charged: 1, credits_remaining: 8 } }
  }
  if (href.includes("/v1/trends")) {
    return { status: 402, body: { error: "insufficient_credits", message: "This account has no credits left.", credits_remaining: 0 } }
  }
  return { status: 500, body: { error: "unexpected", message: href } }
})

const listed = await withClient(fetchImpl, env, (client) => client.listTools())
const names = listed.tools.map((tool) => tool.name).sort()
assert.deepEqual(names, [
  "xread-account",
  "xread-check-follow",
  "xread-followers",
  "xread-following",
  "xread-get-post",
  "xread-get-profile",
  "xread-post-replies",
  "xread-post-thread",
  "xread-search-posts",
  "xread-trends",
  "xread-user-posts",
])

const account = await withClient(fetchImpl, env, (client) => client.callTool({ name: "xread-account", arguments: {} }))
const accountText = textOf(account)
assert.equal(account.isError, undefined)
assert.match(accountText, /"credits":9/)
assert.doesNotMatch(accountText, /xr_live_full_secret/)
assert.equal(calls[0].init.headers["X-API-Key"], "xr_live_test_key")

const search = await withClient(fetchImpl, env, (client) =>
  client.callTool({ name: "xread-search-posts", arguments: { query: "openai", type: "Top", cursor: "page-1" } }),
)
assert.match(textOf(search), /"text":"hello"/)
const searchUrl = new URL(calls.at(-1).url)
assert.equal(searchUrl.pathname, "/v1/tweets/search")
assert.equal(searchUrl.searchParams.get("query"), "openai")
assert.equal(searchUrl.searchParams.get("type"), "Top")
assert.equal(searchUrl.searchParams.get("cursor"), "page-1")

const broke = await withClient(fetchImpl, env, (client) =>
  client.callTool({ name: "xread-get-profile", arguments: { username: "has space" } }),
)
assert.equal(broke.isError, true)
assert.match(textOf(broke), /Invalid arguments/)

const before = calls.length
const unpaid = await withClient(fetchImpl, env, (client) => client.callTool({ name: "xread-trends", arguments: {} }))
assert.equal(unpaid.isError, true)
assert.match(textOf(unpaid), /xreadapi.com\/dashboard/)
assert.equal(new URL(calls.at(-1).url).searchParams.get("country"), "UnitedStates")

const missed = await withClient(fetchImpl, { XREAD_API_BASE: "https://api.xreadapi.com" }, (client) =>
  client.callTool({ name: "xread-account", arguments: {} }),
)
assert.equal(missed.isError, true)
assert.match(textOf(missed), /XREAD_API_KEY/)
assert.equal(calls.length, before + 1)

const child = spawn(process.execPath, ["src/index.js"], {
  cwd: root,
  env: { ...process.env, XREAD_API_KEY: "" },
  stdio: ["ignore", "pipe", "pipe"],
})
const [code] = await once(child, "exit")
assert.equal(code, 1)

const { StdioClientTransport } = await import("@modelcontextprotocol/client/stdio")
const stdio = new Client({ name: "xread-stdio", version: "0.0.0" })
await stdio.connect(new StdioClientTransport({
  command: process.execPath,
  args: ["src/index.js"],
  cwd: root,
  env: { ...process.env, XREAD_API_KEY: "xr_live_test_key" },
}))
const remote = await stdio.listTools()
assert.equal(remote.tools.length, 11)
await stdio.close()

console.log("mcp tests passed")
