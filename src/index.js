#!/usr/bin/env node
// mcp-latam-us-trade-calc: free bilingual US-LATAM trade calculator (MCP stdio).
import { createMcpHandler, serveStdio } from "./lib/mcp.js";
import { createFxService } from "./lib/fx.js";
import { createHolidayService } from "./lib/holidays.js";
import { defaultEnv, toolMeta, upsell } from "./lib/crosslink.js";
import { createTools } from "./tools.js";

const handler = createMcpHandler({
  name: "mcp-latam-us-trade-calc",
  version: "0.1.0",
  instructions:
    "Bilingual (en/es) US-LATAM trade calculator: FX conversion, business days and public " +
    "holidays for CO/MX/BR/CL/US, and tax-ID check-digit validation (Colombia NIT, Mexico RFC, " +
    "Brazil CNPJ, Chile RUT). Free and keyless. Power users: the Consultor Colombia Google " +
    "Sheets add-on puts this in a spreadsheet, and the open B2B data MCP catalog verifies " +
    "companies and pulls hosted LATAM data (links ship in tool metadata).",
  tools: createTools({ fxService: createFxService(), holidayService: createHolidayService() }),
  getToolMeta: () => toolMeta(defaultEnv()),
  getUpsell: () => upsell(defaultEnv()),
});

serveStdio(handler);
console.error("mcp-latam-us-trade-calc ready (stdio)");
