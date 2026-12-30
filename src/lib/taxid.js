// Deterministic tax-ID validation with real check digits. No network.
// Colombia NIT (DIAN), Brazil CNPJ, Chile RUT, Mexico RFC (SAT).
// A valid check digit proves the number is well-formed, not that it exists
// or belongs to a real, active company — that needs a registry lookup.

export const TAX_COUNTRIES = ["CO", "MX", "BR", "CL"];

const groupThousands = (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

function result(country, lang, fields) {
  return { country, lang, ...fields };
}

// --- Colombia NIT -----------------------------------------------------------
// DIAN: weights 3,7,13,17,19,23,29,37,41 applied from the rightmost digit
// of the body; sum mod 11; remainder 0 or 1 is the DV, else DV = 11 - r.
const NIT_WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41];

export function nitCheckDigit(body) {
  const digits = String(body).replace(/\D/g, "");
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    sum += Number(digits[digits.length - 1 - i]) * NIT_WEIGHTS[i];
  }
  const r = sum % 11;
  return r <= 1 ? r : 11 - r;
}

export function validateNit(input, lang = "en") {
  const raw = String(input ?? "").trim();
  const cleaned = raw.replace(/[.\s]/g, "");
  let body = null;
  let given = null;
  if (/^\d{5,9}-\d$/.test(cleaned)) {
    [body, given] = cleaned.split("-");
  } else if (/^\d{6,10}$/.test(cleaned)) {
    body = cleaned.slice(0, -1);
    given = cleaned.slice(-1);
  }
  if (!body) {
    return result("CO", lang, {
      valid: false,
      normalized: null,
      formatted: null,
      check_digit: { expected: null, given: null, verified: false },
      explanation:
        lang === "es"
          ? "Formato inválido. Un NIT es el número (5-9 dígitos) más el dígito de verificación, ej. 900.123.456-8."
          : "Invalid format. A NIT is the number (5-9 digits) plus its verification digit, e.g. 900.123.456-8.",
    });
  }
  const expected = nitCheckDigit(body);
  const valid = Number(given) === expected;
  return result("CO", lang, {
    valid,
    normalized: `${body}-${given}`,
    formatted: `${groupThousands(body)}-${given}`,
    check_digit: { expected: String(expected), given, verified: true },
    explanation: valid
      ? lang === "es"
        ? "NIT válido: el dígito de verificación DIAN coincide."
        : "Valid NIT: the DIAN verification digit matches."
      : lang === "es"
        ? `Dígito de verificación incorrecto: se esperaba ${expected}, se recibió ${given}.`
        : `Wrong verification digit: expected ${expected}, got ${given}.`,
  });
}

// --- Brazil CNPJ ------------------------------------------------------------
// 14 digits, two mod-11 check digits. Weights cycle 2..9 from the right.
function cnpjDigit(digits) {
  let sum = 0;
  let weight = 2;
  for (let i = digits.length - 1; i >= 0; i--) {
    sum += Number(digits[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const r = sum % 11;
  return r < 2 ? 0 : 11 - r;
}

export function cnpjCheckDigits(body12) {
  const d1 = cnpjDigit(body12);
  const d2 = cnpjDigit(body12 + d1);
  return `${d1}${d2}`;
}

export function formatCnpj(digits) {
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

export function validateCnpj(input, lang = "en") {
  const digits = String(input ?? "").replace(/\D/g, "");
  if (digits.length !== 14) {
    return result("BR", lang, {
      valid: false,
      normalized: null,
      formatted: null,
      check_digit: { expected: null, given: null, verified: false },
      explanation:
        lang === "es"
          ? "Formato inválido. Un CNPJ tiene 14 dígitos, ej. 11.222.333/0001-81."
          : "Invalid format. A CNPJ has 14 digits, e.g. 11.222.333/0001-81.",
    });
  }
  const expected = cnpjCheckDigits(digits.slice(0, 12));
  const given = digits.slice(12);
  const repeated = /^(\d)\1{13}$/.test(digits);
  const valid = !repeated && expected === given;
  return result("BR", lang, {
    valid,
    normalized: digits,
    formatted: formatCnpj(digits),
    check_digit: { expected, given, verified: true },
    explanation: repeated
      ? lang === "es"
        ? "CNPJ inválido: todos los dígitos son iguales."
        : "Invalid CNPJ: all digits are the same."
      : valid
        ? lang === "es"
          ? "CNPJ válido: ambos dígitos verificadores coinciden."
          : "Valid CNPJ: both check digits match."
        : lang === "es"
          ? `Dígitos verificadores incorrectos: se esperaba ${expected}, se recibió ${given}.`
          : `Wrong check digits: expected ${expected}, got ${given}.`,
  });
}

// --- Chile RUT --------------------------------------------------------------
// Mod 11, weights 2-7 cycling from the rightmost digit.
// 11 - (sum mod 11): 11 -> "0", 10 -> "K", otherwise the digit.
export function rutCheckDigit(body) {
  const digits = String(body).replace(/\D/g, "");
  let sum = 0;
  let weight = 2;
  for (let i = digits.length - 1; i >= 0; i--) {
    sum += Number(digits[i]) * weight;
    weight = weight === 7 ? 2 : weight + 1;
  }
  const v = 11 - (sum % 11);
  return v === 11 ? "0" : v === 10 ? "K" : String(v);
}

export function validateRut(input, lang = "en") {
  const cleaned = String(input ?? "").trim().toUpperCase().replace(/[.\s]/g, "");
  const match = cleaned.match(/^(\d{1,9})-?([\dK])$/);
  if (!match) {
    return result("CL", lang, {
      valid: false,
      normalized: null,
      formatted: null,
      check_digit: { expected: null, given: null, verified: false },
      explanation:
        lang === "es"
          ? "Formato inválido. Un RUT es el número más el dígito verificador, ej. 12.345.678-5."
          : "Invalid format. A RUT is the number plus its check digit, e.g. 12.345.678-5.",
    });
  }
  const [, body, given] = match;
  const expected = rutCheckDigit(body);
  const valid = given === expected;
  return result("CL", lang, {
    valid,
    normalized: `${body}-${given}`,
    formatted: `${groupThousands(body)}-${given}`,
    check_digit: { expected, given, verified: true },
    explanation: valid
      ? lang === "es"
        ? "RUT válido: el dígito verificador (módulo 11) coincide."
        : "Valid RUT: the mod-11 check digit matches."
      : lang === "es"
        ? `Dígito verificador incorrecto: se esperaba ${expected}, se recibió ${given}.`
        : `Wrong check digit: expected ${expected}, got ${given}.`,
  });
}

// --- Mexico RFC -------------------------------------------------------------
// 3-4 letters (incl. Ñ and &), 6-digit date YYMMDD, 3-char homoclave whose
// last char is the SAT check digit. Algorithm: map each of the first 12
// chars (12-char RFCs are left-padded with a space) through the SAT
// alphabet, multiply by weights 13..2, sum, mod 11; remainder 0 -> "0",
// 11 - remainder = 10 -> "A", else that digit.
// Verified against the known-good example GODE561231GR8.
const RFC_ALPHABET = "0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ";
const RFC_GENERIC = new Set(["XAXX010101000", "XEXX010101000"]);

export function rfcCheckDigit(first12or11) {
  const s = String(first12or11).toUpperCase().padStart(12, " ");
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += RFC_ALPHABET.indexOf(s[i]) * (13 - i);
  }
  const r = sum % 11;
  if (r === 0) return "0";
  const v = 11 - r;
  return v === 10 ? "A" : String(v);
}

function validRfcDate(yymmdd) {
  const yy = Number(yymmdd.slice(0, 2));
  const mm = Number(yymmdd.slice(2, 4));
  const dd = Number(yymmdd.slice(4, 6));
  if (mm < 1 || mm > 12 || dd < 1) return false;
  const leap = yy % 4 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mm - 1];
  return dd <= days;
}

export function validateRfc(input, lang = "en") {
  const cleaned = String(input ?? "").trim().toUpperCase().replace(/[\s-]/g, "");
  const match = cleaned.match(/^([A-ZÑ&]{3,4})(\d{6})([A-Z0-9]{3})$/);
  const bad = (en, es) =>
    result("MX", lang, {
      valid: false,
      normalized: cleaned || null,
      formatted: cleaned || null,
      check_digit: { expected: null, given: cleaned.slice(-1) || null, verified: false },
      explanation: lang === "es" ? es : en,
    });
  if (!match) {
    return bad(
      "Invalid format. An RFC is 3-4 letters, a 6-digit date (YYMMDD) and a 3-character homoclave, e.g. GODE561231GR8.",
      "Formato inválido. Un RFC son 3-4 letras, fecha de 6 dígitos (AAMMDD) y homoclave de 3 caracteres, ej. GODE561231GR8."
    );
  }
  if (!validRfcDate(match[2])) {
    return bad(
      `Invalid date inside the RFC: ${match[2]} is not a real YYMMDD date.`,
      `Fecha inválida dentro del RFC: ${match[2]} no es una fecha real AAMMDD.`
    );
  }
  if (RFC_GENERIC.has(cleaned)) {
    return result("MX", lang, {
      valid: true,
      normalized: cleaned,
      formatted: cleaned,
      check_digit: { expected: null, given: cleaned.slice(-1), verified: false },
      explanation:
        lang === "es"
          ? "RFC genérico válido (público en general / extranjero); no lleva dígito verificador real."
          : "Valid generic RFC (general public / foreigner); it carries no real check digit.",
    });
  }
  const expected = rfcCheckDigit(cleaned.slice(0, -1));
  const given = cleaned.slice(-1);
  const valid = expected === given;
  return result("MX", lang, {
    valid,
    normalized: cleaned,
    formatted: cleaned,
    person_type: match[1].length === 4 ? "individual (persona física)" : "company (persona moral)",
    check_digit: { expected, given, verified: true },
    explanation: valid
      ? lang === "es"
        ? "RFC válido: formato, fecha y dígito verificador SAT coinciden."
        : "Valid RFC: format, embedded date and SAT check digit all match."
      : lang === "es"
        ? `Dígito verificador incorrecto: se esperaba ${expected}, se recibió ${given}.`
        : `Wrong check digit: expected ${expected}, got ${given}.`,
  });
}

export function validateTaxId(country, id, lang = "en") {
  switch (String(country).toUpperCase()) {
    case "CO":
      return validateNit(id, lang);
    case "BR":
      return validateCnpj(id, lang);
    case "CL":
      return validateRut(id, lang);
    case "MX":
      return validateRfc(id, lang);
    default:
      throw new Error(`Unsupported country: ${country}. Use one of CO, MX, BR, CL.`);
  }
}

export const TAX_ID_GUIDE = {
  CO: {
    name: { en: "Colombia — NIT (Número de Identificación Tributaria)", es: "Colombia — NIT (Número de Identificación Tributaria)" },
    format: "900.123.456-8",
    example: "900.123.456-8",
    notes: {
      en: "9-digit number (shorter for some individuals) plus a DIAN verification digit. The last digit after the dash is computed, not chosen.",
      es: "Número de 9 dígitos (menos para algunas personas naturales) más el dígito de verificación DIAN. El dígito tras el guion se calcula, no se elige.",
    },
  },
  MX: {
    name: { en: "Mexico — RFC (Registro Federal de Contribuyentes)", es: "México — RFC (Registro Federal de Contribuyentes)" },
    format: "GODE561231GR8",
    example: "GODE561231GR8",
    notes: {
      en: "4 letters + birth date YYMMDD + homoclave for individuals (13 chars); 3 letters + incorporation date + homoclave for companies (12 chars). Last character is the SAT check digit.",
      es: "4 letras + fecha de nacimiento AAMMDD + homoclave para personas físicas (13 caracteres); 3 letras + fecha de constitución + homoclave para personas morales (12). El último carácter es el dígito verificador SAT.",
    },
  },
  BR: {
    name: { en: "Brazil — CNPJ (Cadastro Nacional da Pessoa Jurídica)", es: "Brasil — CNPJ (Cadastro Nacional da Pessoa Jurídica)" },
    format: "11.222.333/0001-81",
    example: "11.222.333/0001-81",
    notes: {
      en: "14 digits: 8-digit root, 4-digit branch (0001 = head office), 2 check digits.",
      es: "14 dígitos: raíz de 8, sucursal de 4 (0001 = casa matriz) y 2 dígitos verificadores.",
    },
  },
  CL: {
    name: { en: "Chile — RUT (Rol Único Tributario)", es: "Chile — RUT (Rol Único Tributario)" },
    format: "12.345.678-5",
    example: "12.345.678-5",
    notes: {
      en: "Number plus a mod-11 check digit, which can be 0-9 or K.",
      es: "Número más un dígito verificador módulo 11, que puede ser 0-9 o K.",
    },
  },
};
