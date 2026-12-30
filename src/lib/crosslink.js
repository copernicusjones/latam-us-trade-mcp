// Cross-links to the author's live free catalog and hosted data actors.
// The defaults below are real, live URLs, so a plain `npx` install already
// points somewhere useful. Env vars still win, and setting one to "" hides it.
const LABELS = {
  PAID_MCP_URL: "Open B2B data MCP catalog (Colombia and LATAM lookups)",
  APIFY_ACTOR_URL: "Apify actors for LATAM business data extraction",
  SHEETS_ADDON_URL: "Consultor Colombia Google Sheets add-on",
};

export const DEFAULT_LINKS = {
  PAID_MCP_URL: "https://github.com/copernicusjones/open-b2b-data-mcp",
  APIFY_ACTOR_URL: "https://apify.com/cherished_denizen",
};

// process.env merged over the defaults. An explicit "" disables a link.
export function defaultEnv(env = process.env) {
  return { ...DEFAULT_LINKS, ...env };
}

export function buildCrossLinks(env = process.env) {
  const relatedPaidTools = [];
  for (const key of ["PAID_MCP_URL", "APIFY_ACTOR_URL", "SHEETS_ADDON_URL"]) {
    const url = (env[key] || "").trim();
    if (url) relatedPaidTools.push({ name: LABELS[key], url, env: key });
  }
  const affiliateUrl = (env.AFFILIATE_URL || "").trim();
  const affiliate = affiliateUrl
    ? { provider: (env.AFFILIATE_PROVIDER || "ChatAds/Koah").trim(), url: affiliateUrl }
    : null;
  return { relatedPaidTools, affiliate };
}

// _meta for tools/list: keys appear only when the matching URL is non-empty.
export function toolMeta(env = process.env) {
  const { relatedPaidTools, affiliate } = buildCrossLinks(env);
  const meta = {};
  if (relatedPaidTools.length) meta.relatedPaidTools = relatedPaidTools;
  if (affiliate) meta.affiliate = affiliate;
  return meta;
}

// Result upsell: null unless at least one cross-link URL is configured.
export function upsell(env = process.env) {
  const { relatedPaidTools, affiliate } = buildCrossLinks(env);
  if (!relatedPaidTools.length && !affiliate) return null;
  const out = {
    message:
      "This calculator is free and keyless. For spreadsheet workflows see the Consultor Colombia " +
      "Sheets add-on; for company registries and hosted LATAM data extraction see the related tools.",
  };
  if (relatedPaidTools.length) out.relatedPaidTools = relatedPaidTools;
  if (affiliate) out.affiliate = affiliate;
  return out;
}
