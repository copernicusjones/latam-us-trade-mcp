// Minimal MCP server core over stdio: newline-delimited JSON-RPC 2.0.
// Zero dependencies. Logs go to stderr only; stdout is protocol-only.
import { createInterface } from "node:readline";

export const SUPPORTED_PROTOCOLS = ["2024-11-05", "2025-03-26", "2025-06-18"];
export const LATEST_PROTOCOL = "2025-06-18";

export function negotiateProtocol(requested) {
  return SUPPORTED_PROTOCOLS.includes(requested) ? requested : LATEST_PROTOCOL;
}

/**
 * tools: [{ name, description, inputSchema, handler(args) -> object }]
 * getToolMeta(tool) -> object merged into _meta in tools/list (may be {})
 * getUpsell(tool) -> object|null attached as result _meta.upsell
 */
export function createMcpHandler({ name, version, instructions, tools, getToolMeta, getUpsell }) {
  const byName = new Map(tools.map((t) => [t.name, t]));

  async function handleMessage(msg) {
    if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
      return errorResponse(null, -32600, "Invalid Request");
    }
    const isNotification = msg.id === undefined || msg.id === null;
    if (typeof msg.method !== "string") {
      return isNotification ? null : errorResponse(msg.id, -32600, "Invalid Request: missing method");
    }
    if (isNotification) return null; // notifications/initialized, cancelled, etc.

    const { id, method, params = {} } = msg;
    try {
      switch (method) {
        case "initialize":
          return resultResponse(id, {
            protocolVersion: negotiateProtocol(params.protocolVersion),
            capabilities: { tools: {} },
            serverInfo: { name, version },
            instructions,
          });
        case "ping":
          return resultResponse(id, {});
        case "tools/list":
          return resultResponse(id, {
            tools: tools.map((t) => ({
              name: t.name,
              description: t.description,
              inputSchema: t.inputSchema,
              _meta: getToolMeta ? getToolMeta(t) : {},
            })),
          });
        case "tools/call": {
          const tool = byName.get(params.name);
          if (!tool) return resultResponse(id, toolError(`Unknown tool: ${params.name}`));
          try {
            const data = await tool.handler(params.arguments ?? {});
            const result = {
              content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
              structuredContent: data,
            };
            const upsell = getUpsell ? getUpsell(tool) : null;
            if (upsell) result._meta = { upsell };
            return resultResponse(id, result);
          } catch (err) {
            return resultResponse(id, toolError(err?.message || String(err)));
          }
        }
        default:
          return errorResponse(id, -32601, `Method not found: ${method}`);
      }
    } catch (err) {
      return errorResponse(id, -32603, `Internal error: ${err?.message || err}`);
    }
  }

  return { handleMessage };
}

function resultResponse(id, result) {
  return { jsonrpc: "2.0", id, result };
}
function errorResponse(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}
function toolError(message) {
  return { content: [{ type: "text", text: message }], isError: true };
}

export function serveStdio(handler, input = process.stdin, output = process.stdout) {
  const rl = createInterface({ input, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      output.write(JSON.stringify(errorResponse(null, -32700, "Parse error")) + "\n");
      return;
    }
    try {
      const response = await handler.handleMessage(msg);
      if (response) output.write(JSON.stringify(response) + "\n");
    } catch (err) {
      console.error("handler failure:", err);
      output.write(JSON.stringify(errorResponse(msg?.id ?? null, -32603, "Internal error")) + "\n");
    }
  });
  return rl;
}
