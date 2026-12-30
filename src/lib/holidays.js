// Public holidays from the keyless Nager.Date API, plus pure business-day
// math. Cached per country/year for the life of the process.

export const HOLIDAY_COUNTRIES = ["CO", "MX", "BR", "CL", "US"];
export const holidaysUrl = (year, country) =>
  `https://date.nager.at/api/v3/PublicHolidays/${year}/${country}`;

const DAY_MS = 24 * 60 * 60 * 1000;

export function parseDate(value, label = "date") {
  const m = String(value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) throw new Error(`${label} must be YYYY-MM-DD, got: ${value}`);
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (
    date.getUTCFullYear() !== Number(m[1]) ||
    date.getUTCMonth() !== Number(m[2]) - 1 ||
    date.getUTCDate() !== Number(m[3])
  ) {
    throw new Error(`${label} is not a real calendar date: ${value}`);
  }
  return date;
}

export const isoDay = (date) => date.toISOString().slice(0, 10);

// Pure: count business days in [start, end] inclusive, excluding weekends
// and the given holidays ([{date, localName, name}]).
export function businessDaysBetween(start, end, holidays = []) {
  const startDate = parseDate(start, "start");
  const endDate = parseDate(end, "end");
  if (endDate < startDate) throw new Error("end must be on or after start.");
  const totalDays = Math.round((endDate - startDate) / DAY_MS) + 1;
  if (totalDays > 366 * 5) throw new Error("Range too large: keep it under 5 years.");
  const holidayByDate = new Map(holidays.map((h) => [h.date, h]));
  let businessDays = 0;
  let weekendDays = 0;
  const holidaysSkipped = [];
  for (let t = startDate.getTime(); t <= endDate.getTime(); t += DAY_MS) {
    const day = new Date(t);
    const dow = day.getUTCDay();
    const iso = isoDay(day);
    if (dow === 0 || dow === 6) {
      weekendDays++;
    } else if (holidayByDate.has(iso)) {
      const h = holidayByDate.get(iso);
      holidaysSkipped.push({ date: iso, local_name: h.localName, english_name: h.name });
    } else {
      businessDays++;
    }
  }
  return {
    start,
    end,
    total_days: totalDays,
    business_days: businessDays,
    weekend_days: weekendDays,
    holidays_skipped: holidaysSkipped,
  };
}

export function createHolidayService({ fetchImpl = fetch } = {}) {
  const cache = new Map(); // "CO-2026" -> holidays array

  async function getHolidays(country, year) {
    const cc = String(country).toUpperCase();
    if (!HOLIDAY_COUNTRIES.includes(cc)) {
      throw new Error(`Unsupported country: ${country}. Use one of ${HOLIDAY_COUNTRIES.join(", ")}.`);
    }
    const y = Number(year);
    if (!Number.isInteger(y) || y < 2000 || y > 2100) {
      throw new Error(`year must be an integer between 2000 and 2100, got: ${year}`);
    }
    const key = `${cc}-${y}`;
    if (cache.has(key)) return cache.get(key);
    const url = holidaysUrl(y, cc);
    const res = await fetchImpl(url, {
      headers: { "user-agent": "mcp-latam-us-trade-calc/0.1.0" },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
    const json = await res.json();
    if (!Array.isArray(json)) throw new Error(`Holiday source returned an unexpected payload for ${key}`);
    cache.set(key, json);
    return json;
  }

  async function getHolidaysForRange(country, start, end) {
    const startYear = parseDate(start, "start").getUTCFullYear();
    const endYear = parseDate(end, "end").getUTCFullYear();
    const all = [];
    for (let y = startYear; y <= endYear; y++) {
      all.push(...(await getHolidays(country, y)));
    }
    return all;
  }

  return { getHolidays, getHolidaysForRange };
}
