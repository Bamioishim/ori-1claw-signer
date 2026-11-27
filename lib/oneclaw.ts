import { recordCall } from "./usage";

const BASE = "https://api.1claw.co";

function humanKey(): string {
  const k = process.env.ONECLAW_API_KEY?.trim();
  if (!k) throw new Error("ONECLAW_API_KEY is not set on the server.");
  if (!k.startsWith("1ck_")) throw new Error("ONECLAW_API_KEY does not look like a human key.");
  return k;
}

function agentKey(): string {
  const k = process.env.ONECLAW_AGENT_API_KEY?.trim();
  if (!k) throw new Error("ONECLAW_AGENT_API_KEY is not set. Run npm run setup.");
  return k;
}

export function agentId(): string {
  const id = process.env.ONECLAW_AGENT_ID?.trim();
  if (!id) throw new Error("ONECLAW_AGENT_ID is not set. Run npm run setup.");
  return id;
}

export function signerAddress(): string | null {
  return process.env.ONECLAW_SIGNER_ADDRESS?.trim() || null;
}

type Json = Record<string, unknown>;

async function api(opts: {
  method?: string;
  path: string;
  body?: unknown;
  token: string;
}): Promise<{ status: number; data: Json }> {
  const method = opts.method || "GET";
  const res = await fetch(BASE + opts.path, {
    method,
    headers: {
      Authorization: `Bearer ${opts.token}`,
      Accept: "application/json",
      ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  recordCall(method, opts.path, res.status);
  const text = await res.text();
  let data: Json = {};
  if (text) {
    try {
      data = JSON.parse(text) as Json;
    } catch {
      data = { raw: text.slice(0, 400) };
    }
  }
  return { status: res.status, data };
}

export async function listVaults() {
  return api({ path: "/v1/vaults", token: humanKey() });
}

export async function listAgents() {
  return api({ path: "/v1/agents", token: humanKey() });
}

export async function getAgent(id: string) {
  return api({ path: `/v1/agents/${id}`, token: humanKey() });
}

export async function updateAgent(id: string, body: Record<string, unknown>) {
  return api({ method: "PATCH", path: `/v1/agents/${id}`, token: humanKey(), body });
}

export async function createAgent(body: Record<string, unknown>) {
  return api({ method: "POST", path: "/v1/agents", token: humanKey(), body });
}

export async function rotateAgentKey(id: string) {
  return api({ method: "POST", path: `/v1/agents/${id}/rotate-key`, token: humanKey(), body: {} });
}

export async function listSigningKeys(id: string) {
  return api({ path: `/v1/agents/${id}/signing-keys`, token: humanKey() });
}

export async function createSigningKey(id: string, chain: "ethereum") {
  return api({
    method: "POST",
    path: `/v1/agents/${id}/signing-keys`,
    token: humanKey(),
    body: { chain },
  });
}

async function agentToken(): Promise<string> {
  const res = await fetch(BASE + "/v1/auth/agent-token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ api_key: agentKey(), agent_id: agentId() }),
    cache: "no-store",
  });
  recordCall("POST", "/v1/auth/agent-token", res.status);
  const data = (await res.json()) as Json;
  const tok = String(data.access_token || data.token || "");
  if (!tok) throw new Error(problem(data, res.status));
  return tok;
}

export async function submitTransaction(body: { chain: string; to: string; value: string }) {
  const token = await agentToken();
  return api({
    method: "POST",
    path: `/v1/agents/${agentId()}/transactions`,
    token,
    body,
  });
}

export function problem(data: Json, status: number): string {
  const detail = data.detail || data.message || data.title || data.error;
  if (typeof detail === "string" && detail.trim()) return detail;
  return `1Claw returned ${status}.`;
}

export function publicFields(agent: Json): Record<string, unknown> {
  return {
    id: agent.id,
    name: agent.name,
    intents_api_enabled: agent.intents_api_enabled,
    tx_to_allowlist: agent.tx_to_allowlist,
    tx_max_value: agent.tx_max_value,
    tx_daily_limit: agent.tx_daily_limit,
    tx_allowed_chains: agent.tx_allowed_chains,
    tx_spent_today: agent.tx_spent_today,
    tx_spent_today_by_chain: agent.tx_spent_today_by_chain,
  };
}
