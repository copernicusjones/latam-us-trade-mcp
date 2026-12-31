# mcp-latam-us-trade-calc

Free bilingual (English/Spanish) MCP server for US–LATAM trade math: currency conversion, business days, public holidays, and tax-ID validation with real check digits for Colombia, Mexico, Brazil and Chile.

No API key. No signup. Zero dependencies, Node >= 18.

Data sources (keyless, fetched live, cached):

- **FX**: `https://open.er-api.com/v6/latest/USD` — daily mid-market rates, converted via USD cross rates.
- **Holidays**: `https://date.nager.at` — public holidays with local and English names.
- **Tax IDs**: computed locally, no network — DIAN (NIT), SAT (RFC), CNPJ and RUT check-digit algorithms.

## Tools

| Tool | What it does |
|---|---|
| `fx_convert` | Convert an amount between currencies (USD, COP, MXN, BRL, CLP, EUR, 150+ more) |
| `fx_rates` | Today's rates for a base currency against LATAM majors or your own list |
| `business_days_between` | Business days between two dates in CO/MX/BR/CL/US, skipping weekends and public holidays (listed) |
| `holidays` | Public holidays for a country and year, local + English names |
| `validate_tax_id` | Validate a CO NIT, MX RFC, BR CNPJ or CL RUT check digit; formatted input accepted |
| `tax_id_guide` | Plain-language format guide with a valid example per country |

Every tool takes `lang: "en" | "es"` — labels, summaries and explanations switch language; numbers and codes stay identical.

Example asks: "Convert 500 USD to Colombian pesos", "¿Cuántos días hábiles hay entre el 1 y el 31 de enero en Colombia?", "Is NIT 900.123.456-8 valid?", "Valida este CNPJ: 11.222.333/0001-81".

Note: a valid check digit means the tax ID is **well-formed**, not that the company exists or is active. Registry verification is what the paid Global KYB MCP does; spreadsheet workflows are what the Consultor Colombia Google Sheets add-on is for.

## Install

Install from the existing public GitHub repository. The npm package name returned HTTP 404 at review time; do not use `npx` until an actual release is verified. Requires Node 18+ and Git, no npm install or API key.

```bash
git clone https://github.com/copernicusjones/latam-us-trade-mcp.git
cd latam-us-trade-mcp
node --version
node --test test/unit.test.js
```

Use the **absolute path** to the cloned `src/index.js` in the MCP config below (replace `ABSOLUTE_PATH`). This is a local stdio server; start it through your MCP client, then inspect its Tools list.

**Claude Desktop** (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "latam-us-trade-calc": {
      "command": "node",
      "args": ["ABSOLUTE_PATH/latam-us-trade-mcp/src/index.js"]
    }
  }
}
```

**Cursor** (`.cursor/mcp.json`) — same shape:

```json
{
  "mcpServers": {
    "latam-us-trade-calc": {
      "command": "node",
      "args": ["ABSOLUTE_PATH/latam-us-trade-mcp/src/index.js"]
    }
  }
}
```

**VS Code** (`.vscode/mcp.json`):

```json
{
  "servers": {
    "latam-us-trade-calc": {
      "type": "stdio",
      "command": "node",
      "args": ["ABSOLUTE_PATH/latam-us-trade-mcp/src/index.js"]
    }
  }
}
```

## Cross-links (pre-wired)

This calculator is free and needs no key. Two live links ship as defaults, so a local install provides the documented links:

- [Open B2B data MCP catalog](https://github.com/copernicusjones/open-b2b-data-mcp) — free, MIT-licensed data servers, including Colombia and LATAM lookups
- [Hosted Apify actors](https://apify.com/cherished_denizen) — LATAM business data extraction you can run on demand

They appear in tool metadata (`_meta.relatedPaidTools`) and as a light result upsell. Override or blank any of them with env vars; the links are separate from the calculator itself.

| Env var | Default | Purpose |
|---|---|---|
| `PAID_MCP_URL` | `https://github.com/copernicusjones/open-b2b-data-mcp` | Data catalog cross-link |
| `APIFY_ACTOR_URL` | `https://apify.com/cherished_denizen` | Apify actor cross-link |
| `SHEETS_ADDON_URL` | unset | Consultor Colombia Sheets add-on |
| `AFFILIATE_URL` | unset | Affiliate link (ChatAds / Koah / direct) |
| `AFFILIATE_PROVIDER` | `ChatAds/Koah` | Affiliate label |

Set any var to an empty string to drop that link entirely (fully silent install).

## Development

```bash
npm test   # unit tests (known tax-ID vectors, FX math, business days) + live stdio test
npm start  # run the MCP server on stdio
```

## Registry submission notes

- **GitHub**: push this folder as its own repo (MIT). Add topics: `mcp`, `mcp-server`, `latam`, `colombia`, `kyb`, `currency-conversion`.
- **npm**: not currently verified as published; the GitHub checkout path above is the supported default. Do not switch instructions until a registry release is verified.
- **Smithery**: `smithery.yaml` is included; connect the GitHub repo at smithery.ai.
- **mcp.so / Glama**: submit the GitHub repo URL; both index the README and tool list automatically.
- **Official MCP registry**: `server.json` is included. Before submitting, set `name` to your registry namespace (e.g. `io.github.<username>/mcp-latam-us-trade-calc`) and publish the npm package first.

## License

MIT
