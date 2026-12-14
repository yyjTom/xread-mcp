import { McpServer } from "@modelcontextprotocol/server"
import * as z from "zod/v4"
import { createClient, redactAccount, xreadGet } from "./api.js"

const CREDIT = "Costs 1 Xread credit when the provider returns a page, including an empty page. A provider error is not charged. A 402 means the key is valid and the balance is 0: buy credits at https://xreadapi.com/dashboard."

const username = z
  .string()
  .regex(/^[A-Za-z0-9_]{1,15}$/)
  .describe("X username, 1 to 15 letters, numbers, or underscores, without @")

const cursor = z
  .string()
  .min(1)
  .max(2000)
  .optional()
  .describe("Cursor from the previous response. The next page costs another credit.")

const tweetId = z.string().regex(/^\d{1,22}$/).describe("Numeric public post id")

function asText(result, extra) {
  const payload = extra ? { ...result.body, ...extra } : result.body
  const text = JSON.stringify(payload)
  if (result.ok) return { content: [{ type: "text", text }] }
  const hint = result.status === 402 ? " Buy credits at https://xreadapi.com/dashboard." : ""
  return { content: [{ type: "text", text: `${text}${hint}` }], isError: true }
}

export function createServer({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const client = createClient(env)
  const get = (path, params) => xreadGet(client, path, params, fetchImpl)
  const server = new McpServer({
    name: "xread",
    version: "0.1.0",
    instructions:
      "Xread reads public posts and profiles on X. It cannot post, like, follow, repost, or send messages. xread-account is free. Every other tool costs 1 credit per successful call. Pass cursor to read the next page. Usernames have no @. Docs: https://xreadapi.com/docs",
  })

  server.registerTool(
    "xread-account",
    {
      description:
        "Show the credit balance, plan, and key prefixes for the configured Xread key. Free. Does not return the full API key.",
      inputSchema: z.object({}),
    },
    async () => {
      const result = await get("/v1/me")
      if (!result.ok) return asText(result)
      return { content: [{ type: "text", text: JSON.stringify(redactAccount(result.body)) }] }
    },
  )

  server.registerTool(
    "xread-search-posts",
    {
      description: `Search public posts on X. ${CREDIT}`,
      inputSchema: z.object({
        query: z.string().trim().min(1).max(500).describe("Search text, 500 characters or fewer"),
        type: z.enum(["Latest", "Top"]).optional().describe("Latest or Top. Defaults to Latest."),
        cursor,
      }),
    },
    async ({ query, type, cursor: page }) => asText(await get("/v1/tweets/search", { query, type: type || "Latest", cursor: page })),
  )

  server.registerTool(
    "xread-get-post",
    {
      description: `Read one public post by id. ${CREDIT}`,
      inputSchema: z.object({ id: tweetId }),
    },
    async ({ id }) => asText(await get(`/v1/tweets/${id}`)),
  )

  server.registerTool(
    "xread-post-replies",
    {
      description: `Read public replies to one post. ${CREDIT}`,
      inputSchema: z.object({ id: tweetId, cursor }),
    },
    async ({ id, cursor: page }) => asText(await get(`/v1/tweets/${id}/replies`, { cursor: page })),
  )

  server.registerTool(
    "xread-post-thread",
    {
      description: `Read a public post and the thread under it. ${CREDIT}`,
      inputSchema: z.object({ id: tweetId, cursor }),
    },
    async ({ id, cursor: page }) => asText(await get(`/v1/tweets/${id}/thread`, { cursor: page })),
  )

  server.registerTool(
    "xread-get-profile",
    {
      description: `Read one public profile. ${CREDIT}`,
      inputSchema: z.object({ username }),
    },
    async ({ username: name }) => asText(await get(`/v1/users/${encodeURIComponent(name)}`)),
  )

  server.registerTool(
    "xread-user-posts",
    {
      description: `Read the public posts of one account. ${CREDIT}`,
      inputSchema: z.object({ username, cursor }),
    },
    async ({ username: name, cursor: page }) => asText(await get(`/v1/users/${encodeURIComponent(name)}/tweets`, { cursor: page })),
  )

  server.registerTool(
    "xread-followers",
    {
      description: `Read one page of public followers. ${CREDIT}`,
      inputSchema: z.object({ username, cursor }),
    },
    async ({ username: name, cursor: page }) => asText(await get(`/v1/users/${encodeURIComponent(name)}/followers`, { cursor: page })),
  )

  server.registerTool(
    "xread-following",
    {
      description: `Read one page of public accounts this user follows. ${CREDIT}`,
      inputSchema: z.object({ username, cursor }),
    },
    async ({ username: name, cursor: page }) => asText(await get(`/v1/users/${encodeURIComponent(name)}/following`, { cursor: page })),
  )

  server.registerTool(
    "xread-check-follow",
    {
      description: `Check whether one public account follows another. ${CREDIT}`,
      inputSchema: z.object({
        user: username.describe("The account that might be following"),
        follows: username.describe("The account that might be followed"),
      }),
    },
    async ({ user, follows }) => asText(await get("/v1/follow", { user, follows })),
  )

  server.registerTool(
    "xread-trends",
    {
      description: `Read current public trends for one country. ${CREDIT}`,
      inputSchema: z.object({
        country: z
          .string()
          .regex(/^[A-Za-z]{2,40}$/)
          .optional()
          .describe("Country name with no spaces, such as UnitedStates. Defaults to UnitedStates."),
      }),
    },
    async ({ country }) => asText(await get("/v1/trends", { country: country || "UnitedStates" })),
  )

  return server
}
