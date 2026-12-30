import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validateTaxId,
  nitCheckDigit,
  rutCheckDigit,
  rfcCheckDigit,
  cnpjCheckDigits,
} from "../src/lib/taxid.js";
import { convertWithRates, ratesForBase } from "../src/lib/fx.js";
import { businessDaysBetween } from "../src/lib/holidays.js";
import { toolMeta, upsell } from "../src/lib/crosslink.js";
import { createMcpHandler, negotiateProtocol } from "../src/lib/mcp.js";
import { createTools } from "../src/tools.js";

test("Brazil CNPJ: known valid, mutated digit invalid, repeated digits invalid", () => {
  assert.equal(validateTaxId("BR", "00.000.000/0001-91").valid, true);
  assert.equal(validateTaxId("BR", "11.222.333/0001-81").valid, true);
  assert.equal(validateTaxId("BR", "00000000000191").valid, true); // unformatted
  const mutated = validateTaxId("BR", "00.000.000/0001-92");
  assert.equal(mutated.valid, false);
  assert.equal(mutated.check_digit.expected, "91");
  assert.equal(validateTaxId("BR", "11.111.111/1111-11").valid, false);
  assert.equal(validateTaxId("BR", "123").valid, false);
  assert.equal(cnpjCheckDigits("000000000001"), "91");
});

test("Chile RUT: K check digit, 0 check digit, formatted and plain", () => {
  assert.equal(rutCheckDigit("6"), "K");
  assert.equal(rutCheckDigit("14"), "0");
  assert.equal(validateTaxId("CL", "6-K").valid, true);
  assert.equal(validateTaxId("CL", "14-0").valid, true);
  assert.equal(validateTaxId("CL", "12.345.678-5").valid, true);
  assert.equal(validateTaxId("CL", "123456785").valid, true);
  assert.equal(validateTaxId("CL", "12.345.678-9").valid, false);
  assert.equal(validateTaxId("CL", "12.345.678-K").check_digit.expected, "5");
});

test("Colombia NIT: computed valid pair, invalid digit, Spanish explanation", () => {
  assert.equal(nitCheckDigit("900123456"), 8);
  assert.equal(validateTaxId("CO", "900.123.456-8").valid, true);
  assert.equal(validateTaxId("CO", "900123456-8").formatted, "900.123.456-8");
  const bad = validateTaxId("CO", "900.123.456-7", "es");
  assert.equal(bad.valid, false);
  assert.equal(bad.check_digit.expected, "8");
  assert.match(bad.explanation, /incorrecto/);
  assert.equal(validateTaxId("CO", "abc").valid, false);
});

test("Mexico RFC: SAT check digit confirmed on known-good example", () => {
  assert.equal(rfcCheckDigit("GODE561231GR"), "8");
  const ok = validateTaxId("MX", "GODE561231GR8");
  assert.equal(ok.valid, true);
  assert.equal(ok.check_digit.verified, true);
  assert.equal(validateTaxId("MX", "gode561231gr8").valid, true); // lowercase accepted
  assert.equal(validateTaxId("MX", "GODE561231GR9").valid, false);
  assert.equal(validateTaxId("MX", "GODE561331GR8").valid, false); // month 13
  assert.equal(validateTaxId("MX", "GODE560230GR8").valid, false); // Feb 30
  assert.equal(validateTaxId("MX", "NOT-AN-RFC").valid, false);
  assert.equal(validateTaxId("MX", "XAXX010101000").valid, true); // generic
});

test("FX conversion math with injected rates (USD cross rates)", () => {
  const rates = { USD: 1, COP: 4000, MXN: 20, EUR: 0.8 };
  assert.deepEqual(convertWithRates(100, "USD", "COP", rates), {
    amount: 100, from: "USD", to: "COP", rate: 4000, converted: 400000,
  });
  const cross = convertWithRates(400000, "COP", "MXN", rates);
  assert.equal(cross.rate, 0.005);
  assert.equal(cross.converted, 2000);
  assert.equal(convertWithRates(50, "eur", "usd", rates).converted, 62.5);
  assert.throws(() => convertWithRates(1, "USD", "XXX", rates), /Unknown currency/);
  const table = ratesForBase("COP", ["USD", "MXN"], rates);
  assert.equal(table.base, "COP");
  assert.equal(table.rates.USD, 0.00025);
});

test("business days across a known holiday (fixture: CO New Year 2026)", () => {
  // 2026-01-01 is a Thursday and a Colombian public holiday.
  const holidays = [{ date: "2026-01-01", localName: "Año Nuevo", name: "New Year's Day" }];
  const r = businessDaysBetween("2025-12-31", "2026-01-05", holidays);
  // Wed 31 business, Thu 1 holiday, Fri 2 business, Sat/Sun weekend, Mon 5 business
  assert.equal(r.total_days, 6);
  assert.equal(r.business_days, 3);
  assert.equal(r.weekend_days, 2);
  assert.equal(r.holidays_skipped.length, 1);
  assert.equal(r.holidays_skipped[0].local_name, "Año Nuevo");
  assert.throws(() => businessDaysBetween("2026-01-05", "2026-01-01", []), /on or after/);
  assert.throws(() => businessDaysBetween("2026-02-30", "2026-03-01", []), /not a real/);
});

test("cross-links stay clean without env, appear with env", () => {
  assert.deepEqual(toolMeta({}), {});
  assert.equal(upsell({}), null);
  const env = { SHEETS_ADDON_URL: "https://example.com/sheets", PAID_MCP_URL: "https://example.com/kyb" };
  const meta = toolMeta(env);
  assert.equal(meta.relatedPaidTools.length, 2);
  assert.match(upsell(env).message, /Consultor Colombia/);
});

test("MCP protocol + bilingual tool call through the handler", async () => {
  assert.equal(negotiateProtocol("2025-03-26"), "2025-03-26");
  assert.equal(negotiateProtocol("bogus"), "2025-06-18");
  const tools = createTools({
    fxService: {
      getRates: async () => ({
        rates: { USD: 1, COP: 4000 },
        source: "fixture",
        updated_at: null,
        fetched_at: "2026-01-01T00:00:00Z",
      }),
    },
    holidayService: { getHolidays: async () => [], getHolidaysForRange: async () => [] },
  });
  const handler = createMcpHandler({
    name: "test", version: "0.0.1", instructions: "hi", tools,
    getToolMeta: () => toolMeta({}), getUpsell: () => upsell({}),
  });
  const list = await handler.handleMessage({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  assert.equal(list.result.tools.length, 6);
  const call = await handler.handleMessage({
    jsonrpc: "2.0", id: 2, method: "tools/call",
    params: { name: "fx_convert", arguments: { amount: 10, from: "USD", to: "COP", lang: "es" } },
  });
  assert.equal(call.result.structuredContent.converted, 40000);
  assert.match(call.result.structuredContent.summary, /tasa/);
  assert.equal(call.result._meta, undefined); // no env, no upsell
  const badLang = await handler.handleMessage({
    jsonrpc: "2.0", id: 3, method: "tools/call",
    params: { name: "validate_tax_id", arguments: { country: "CO", id: "900.123.456-8", lang: "fr" } },
  });
  assert.equal(badLang.result.isError, true);
  const unknown = await handler.handleMessage({ jsonrpc: "2.0", id: 4, method: "resources/list" });
  assert.equal(unknown.error.code, -32601);
});
