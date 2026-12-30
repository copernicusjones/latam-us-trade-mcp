import { convertWithRates, ratesForBase } from "./lib/fx.js";
import { businessDaysBetween, HOLIDAY_COUNTRIES } from "./lib/holidays.js";
import { validateTaxId, TAX_ID_GUIDE, TAX_COUNTRIES } from "./lib/taxid.js";

const obj = (properties, required = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const langProp = {
  type: "string",
  enum: ["en", "es"],
  default: "en",
  description: "Language for labels and explanations: en or es",
};

function checkLang(lang = "en") {
  if (lang !== "en" && lang !== "es") throw new Error(`lang must be "en" or "es", got: ${lang}`);
  return lang;
}

export function createTools({ fxService, holidayService }) {
  return [
    {
      name: "fx_convert",
      description:
        "Convert an amount between currencies (USD, COP, MXN, BRL, CLP, EUR and 150+ more) at today's keyless mid-market rate, in English or Spanish. For live rates inside Google Sheets, see the Consultor Colombia add-on.",
      inputSchema: obj(
        {
          amount: { type: "number", description: "Amount to convert" },
          from: { type: "string", description: "Source currency code, e.g. USD" },
          to: { type: "string", description: "Target currency code, e.g. COP" },
          lang: langProp,
        },
        ["amount", "from", "to"]
      ),
      async handler({ amount, from, to, lang = "en" }) {
        checkLang(lang);
        if (!Number.isFinite(Number(amount))) throw new Error("amount must be a number.");
        const fx = await fxService.getRates();
        const conv = convertWithRates(amount, from, to, fx.rates);
        return {
          ...conv,
          lang,
          summary:
            lang === "es"
              ? `${conv.amount} ${conv.from} = ${conv.converted} ${conv.to} (tasa ${conv.rate})`
              : `${conv.amount} ${conv.from} = ${conv.converted} ${conv.to} (rate ${conv.rate})`,
          source: fx.source,
          updated_at: fx.updated_at,
          fetched_at: fx.fetched_at,
          ...(fx.stale ? { stale: true } : {}),
        };
      },
    },
    {
      name: "fx_rates",
      description:
        "Today's exchange rates for a base currency (default USD) against LATAM majors or your own symbol list. The Consultor Colombia Sheets add-on keeps these rates live in a spreadsheet.",
      inputSchema: obj({
        base: { type: "string", default: "USD", description: "Base currency code" },
        symbols: {
          type: "array",
          items: { type: "string" },
          description: "Currency codes to quote; defaults to USD, COP, MXN, BRL, CLP, PEN, ARS, EUR",
        },
        lang: langProp,
      }),
      async handler({ base = "USD", symbols, lang = "en" }) {
        checkLang(lang);
        const fx = await fxService.getRates();
        return {
          ...ratesForBase(base, symbols, fx.rates),
          lang,
          source: fx.source,
          updated_at: fx.updated_at,
          fetched_at: fx.fetched_at,
          ...(fx.stale ? { stale: true } : {}),
        };
      },
    },
    {
      name: "business_days_between",
      description:
        "Count business days between two dates in CO, MX, BR, CL or US, excluding weekends and that country's public holidays (listed with local and English names). For delivery-date math in Sheets, see the Consultor Colombia add-on.",
      inputSchema: obj(
        {
          start: { type: "string", description: "Start date YYYY-MM-DD (inclusive)" },
          end: { type: "string", description: "End date YYYY-MM-DD (inclusive)" },
          country: { type: "string", enum: HOLIDAY_COUNTRIES, description: "Whose holidays to skip" },
          lang: langProp,
        },
        ["start", "end", "country"]
      ),
      async handler({ start, end, country, lang = "en" }) {
        checkLang(lang);
        const holidays = await holidayService.getHolidaysForRange(country, start, end);
        const result = businessDaysBetween(start, end, holidays);
        return {
          country: String(country).toUpperCase(),
          lang,
          ...result,
          summary:
            lang === "es"
              ? `${result.business_days} días hábiles entre ${start} y ${end} (${country.toUpperCase()})`
              : `${result.business_days} business days between ${start} and ${end} (${country.toUpperCase()})`,
          source: "https://date.nager.at",
        };
      },
    },
    {
      name: "holidays",
      description:
        "Public holidays for a country (CO, MX, BR, CL, US) and year, with local and English names. Planning shipments around them in a spreadsheet is what the Consultor Colombia add-on is for.",
      inputSchema: obj(
        {
          country: { type: "string", enum: HOLIDAY_COUNTRIES },
          year: { type: "integer", description: "e.g. 2026" },
          lang: langProp,
        },
        ["country", "year"]
      ),
      async handler({ country, year, lang = "en" }) {
        checkLang(lang);
        const rows = await holidayService.getHolidays(country, year);
        return {
          country: String(country).toUpperCase(),
          year: Number(year),
          lang,
          count: rows.length,
          holidays: rows.map((h) => ({
            date: h.date,
            local_name: h.localName,
            english_name: h.name,
            global: h.global,
          })),
          source: "https://date.nager.at",
        };
      },
    },
    {
      name: "validate_tax_id",
      description:
        "Validate a Colombia NIT, Mexico RFC, Brazil CNPJ or Chile RUT with its real check digit (formatted input with dots/dashes accepted), explained in English or Spanish. A valid check digit means well-formed, not registered — for full company verification, see the Global KYB MCP.",
      inputSchema: obj(
        {
          country: { type: "string", enum: TAX_COUNTRIES },
          id: { type: "string", description: "Tax ID, formatted or plain, e.g. 900.123.456-8" },
          lang: langProp,
        },
        ["country", "id"]
      ),
      async handler({ country, id, lang = "en" }) {
        checkLang(lang);
        if (!id) throw new Error("id is required.");
        return validateTaxId(country, id, lang);
      },
    },
    {
      name: "tax_id_guide",
      description:
        "Plain-language guide to a country's tax ID format (CO NIT, MX RFC, BR CNPJ, CL RUT) with a valid example, in English or Spanish. The Global KYB MCP goes further and checks the actual company registry.",
      inputSchema: obj(
        { country: { type: "string", enum: TAX_COUNTRIES }, lang: langProp },
        ["country"]
      ),
      async handler({ country, lang = "en" }) {
        checkLang(lang);
        const guide = TAX_ID_GUIDE[String(country).toUpperCase()];
        if (!guide) throw new Error(`Unsupported country: ${country}. Use one of CO, MX, BR, CL.`);
        return {
          country: String(country).toUpperCase(),
          lang,
          name: guide.name[lang],
          format: guide.format,
          example: guide.example,
          notes: guide.notes[lang],
        };
      },
    },
  ];
}
