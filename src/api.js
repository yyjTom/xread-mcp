const DEFAULT_BASE = "https://api.xreadapi.com"

export function createClient(env = process.env) {
  const apiKey = String(env.XREAD_API_KEY || "").trim()
  const base = String(env.XREAD_API_BASE || DEFAULT_BASE).trim().replace(/\/$/, "")
  return { apiKey, base }
}

export async function xreadGet(client, path, params = {}, fetchImpl = globalThis.fetch) {
  if (!client.apiKey) {
    return {
      ok: false,
      status: 401,
      body: {
        error: "unauthorized",
        message: "Set XREAD_API_KEY to a key from https://xreadapi.com/dashboard. A live key starts with xr_live_.",
      },
    }
  }
  const url = new URL(path, `${client.base}/`)
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value))
  }
  let response
  try {
    response = await fetchImpl(url, {
      headers: {
        accept: "application/json",
        "X-API-Key": client.apiKey,
      },
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    return {
      ok: false,
      status: 0,
      body: {
        error: "network",
        message: "Xread did not respond. A request that never left this machine was not charged.",
      },
    }
  }
  const body = await response.json().catch(() => ({
    error: "bad_response",
    message: "Xread returned a response that was not JSON.",
  }))
  return { ok: response.ok, status: response.status, body }
}

export function redactAccount(body) {
  const record = body && typeof body === "object" ? body : {}
  const keys = Array.isArray(record.keys)
    ? record.keys.map((key) => ({
        id: key?.id ?? null,
        key_prefix: key?.key_prefix ?? null,
        created_at: key?.created_at ?? null,
      }))
    : []
  return {
    credits: record.credits ?? null,
    email: record.email ?? null,
    plan: record.plan ?? null,
    subscription_status: record.subscription_status ?? null,
    used_this_month: record.used_this_month ?? null,
    stats: record.stats ?? null,
    keys,
    buy_credits: "https://xreadapi.com/dashboard",
  }
}
