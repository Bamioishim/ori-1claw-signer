import { NextResponse } from "next/server";
import { isAddress, parseEth } from "@/lib/eth";
import { agentId, problem, updateAgent } from "@/lib/oneclaw";
import { DEFAULT_POLICY, type Policy } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Partial<Policy>;
  const perTxEth = parseEth(String(body.perTxEth || "")) || DEFAULT_POLICY.perTxEth;
  const dailyEth = parseEth(String(body.dailyEth || "")) || DEFAULT_POLICY.dailyEth;
  const approvalAboveEth = parseEth(String(body.approvalAboveEth || "")) || DEFAULT_POLICY.approvalAboveEth;
  const allowlist = (body.allowlist || []).filter((e) => e && isAddress(e.address));
  if (!allowlist.length) {
    return NextResponse.json({ error: "Allowlist cannot be empty — that would let the agent pay anyone." }, { status: 400 });
  }

  const { status, data } = await updateAgent(agentId(), {
    intents_api_enabled: true,
    tx_allowed_chains: ["base-sepolia"],
    tx_to_allowlist: allowlist.map((e) => e.address),
    tx_max_value: perTxEth,
    tx_daily_limit: dailyEth,
  });

  if (status >= 400 && status !== 202) {
    return NextResponse.json({ error: problem(data, status) }, { status });
  }

  // Tightening guardrails should apply immediately. A 202 means 1Claw queued a widening.
  const queued = status === 202;
  return NextResponse.json({
    ok: true,
    queued,
    message: queued
      ? "1Claw queued this policy change for approval (it may be treated as widening a guardrail)."
      : "Saved to the 1Claw agent. Allowlist, per-tx cap and daily cap are now enforced by 1Claw, not just this UI.",
    policy: { perTxEth, dailyEth, approvalAboveEth, allowlist },
    // Caller should also persist APPROVAL_THRESHOLD_ETH locally; we cannot mutate host env here.
    envHint: {
      ONECLAW_ALLOWLIST: allowlist.map((e) => e.address).join(","),
      ONECLAW_PER_TX_ETH: perTxEth,
      ONECLAW_DAILY_ETH: dailyEth,
      APPROVAL_THRESHOLD_ETH: approvalAboveEth,
    },
  });
}
