import { TOOLS, type Ctx } from "./tools";

type Req = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
type Res = { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

const SERVER_INFO = { name: "fieldnotes", version: "0.1.0" };
const INSTRUCTIONS =
  "Fieldnotes is the owner's private journal and idea bank. Apply aliases (resolve_alias) before saving any text that mentions people or organizations. Never approve or publish anything; the owner does that in the web app.";

/** Handle one JSON-RPC message. Returns null for notifications. */
export async function handleRpc(msg: Req, getCtx: () => Promise<Ctx>): Promise<Res | null> {
  const id = msg.id ?? null;
  if (msg.id === undefined) return null; // notification
  const err = (code: number, message: string): Res => ({ jsonrpc: "2.0", id, error: { code, message } });

  switch (msg.method) {
    case "initialize":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "2025-03-26",
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
          instructions: INSTRUCTIONS,
        },
      };
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } };
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === msg.params?.name);
      if (!tool) return err(-32602, `Unknown tool: ${String(msg.params?.name)}`);
      try {
        const out = await tool.run(await getCtx(), (msg.params?.arguments ?? {}) as Record<string, unknown>);
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(out) }] } };
      } catch (e) {
        // Tool failures are reported to the model, not as protocol errors, so it can correct itself.
        return { jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: e instanceof Error ? e.message : "Tool failed" }] } };
      }
    }
    default:
      return err(-32601, `Method not found: ${msg.method}`);
  }
}
