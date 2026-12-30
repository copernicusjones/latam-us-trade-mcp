import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const entry = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "index.js");

// Live test: spawn the real server, speak MCP over stdio, hit the real FX
// and holiday endpoints. Fails plainly if a source is down.
test("live stdio session: initialize, tools/list, fx_convert, holidays, validate_tax_id", async () => {
  const proc = spawn(process.execPath, [entry], { stdio: ["pipe", "pipe", "pipe"] });
  const pending = new Map();
  let buffer = "";
  proc.stdout.on("data", (chunk) => {
    buffer += chunk;
    let idx;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      pending.get(msg.id)?.(msg);
      pending.delete(msg.id);
    }
  });
  let nextId = 1;
  const request = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 60000);
      pending.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });

  try {
    const init = await request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "live-test", version: "0" },
    });
    assert.equal(init.result.serverInfo.name, "mcp-latam-us-trade-calc");
    assert.equal(init.result.protocolVersion, "2024-11-05"); // echoes supported version
    proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

    const list = await request("tools/list");
    assert.deepEqual(
      list.result.tools.map((t) => t.name).sort(),
      ["business_days_between", "fx_convert", "fx_rates", "holidays", "tax_id_guide", "validate_tax_id"]
    );

    const fx = await request("tools/call", {
      name: "fx_convert",
      arguments: { amount: 100, from: "USD", to: "COP", lang: "es" },
    });
    assert.notEqual(fx.result.isError, true, fx.result.content?.[0]?.text);
    const fxData = fx.result.structuredContent;
    assert.ok(fxData.rate > 1000 && fxData.rate < 10000, `COP rate looks wrong: ${fxData.rate}`);
    assert.equal(fxData.converted, Math.round(100 * fxData.rate * 100) / 100);
    console.log(`live FX: 100 USD = ${fxData.converted} COP (rate ${fxData.rate}, updated ${fxData.updated_at})`);

    const hol = await request("tools/call", {
      name: "holidays",
      arguments: { country: "CO", year: 2026 },
    });
    assert.notEqual(hol.result.isError, true, hol.result.content?.[0]?.text);
    assert.ok(hol.result.structuredContent.count >= 15);
    assert.equal(hol.result.structuredContent.holidays[0].date, "2026-01-01");

    const biz = await request("tools/call", {
      name: "business_days_between",
      arguments: { start: "2025-12-31", end: "2026-01-05", country: "CO" },
    });
    assert.notEqual(biz.result.isError, true, biz.result.content?.[0]?.text);
    assert.equal(biz.result.structuredContent.business_days, 3);
    assert.equal(biz.result.structuredContent.holidays_skipped[0].english_name, "New Year's Day");

    const tax = await request("tools/call", {
      name: "validate_tax_id",
      arguments: { country: "MX", id: "GODE561231GR8" },
    });
    assert.equal(tax.result.structuredContent.valid, true);
  } finally {
    proc.kill();
  }
});
