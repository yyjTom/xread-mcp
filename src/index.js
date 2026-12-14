#!/usr/bin/env node
import { serveStdio } from "@modelcontextprotocol/server/stdio"
import { createServer } from "./server.js"

const key = String(process.env.XREAD_API_KEY || "").trim()
if (!key) {
  console.error("XREAD_API_KEY is missing. Create a key at https://xreadapi.com/dashboard")
  process.exit(1)
}

void serveStdio(() => createServer())
console.error("xread MCP server running on stdio")
