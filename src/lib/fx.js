// Keyless FX rates from open.er-api.com (USD base, daily). Conversions go
// through USD cross rates. Cached in memory for 1 hour.

export const FX_URL = "https://open.er-api.com/v6/latest/USD";

const round = (x, places) => Math.round(x * 10 ** places) / 10 ** places;

// Pure conversion given a USD-based rate table. Exported for unit tests.
export function convertWithRates(amount, from, to, rates) {
  const f = String(from).toUpperCase();
  const t = String(to).toUpperCase();
  if (!rates || !(f in rates)) throw new Error(`Unknown currency code: ${f}`);
  if (!(t in rates)) throw new Error(`Unknown currency code: ${t}`);
  const rate = rates[t] / rates[f];
  return {
    amount: Number(amount),
    from: f,
    to: t,
    rate: round(rate, 8),
    converted: round(Number(amount) * rate, 2),
  };
}

export function ratesForBase(base, symbols, rates) {
  const b = String(base || "USD").toUpperCase();
  if (!(b in rates)) throw new Error(`Unknown currency code: ${b}`);
  const wanted = symbols?.length
    ? symbols.map((s) => String(s).toUpperCase())
    : ["USD", "COP", "MXN", "BRL", "CLP", "PEN", "ARS", "EUR"];
  const out = {};
  for (const s of wanted) {
    if (!(s in rates)) throw new Error(`Unknown currency code: ${s}`);
    out[s] = round(rates[s] / rates[b], 8);
  }
  return { base: b, rates: out };
}

export function createFxService({ fetchImpl = fetch, now = Date.now, ttlMs = 60 * 60 * 1000 } = {}) {
  let cache = null;

  async function load() {
    const res = await fetchImpl(FX_URL, {
      headers: { "user-agent": "mcp-latam-us-trade-calc/0.1.0" },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${FX_URL}`);
    const json = await res.json();
    if (json.result !== "success" || !json.rates) {
      throw new Error(`FX source returned an unexpected payload: ${json.result || "no result"}`);
    }
    return {
      rates: json.rates,
      source: FX_URL,
      updated_at: json.time_last_update_utc || null,
      fetched_at: new Date(now()).toISOString(),
    };
  }

  async function getRates() {
    if (cache && now() - cache.at < ttlMs) return cache.value;
    try {
      const value = await load();
      cache = { at: now(), value };
      return value;
    } catch (err) {
      if (cache) return { ...cache.value, stale: true, stale_reason: err.message };
      throw err;
    }
  }

  return { getRates };
}
