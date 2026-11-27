import type { Decision, Policy } from "./types";
import { addEth, cmpEth, parseEth } from "./eth";
import { inAllowlist } from "./parse";

export function stricter(a: Policy, b: Policy): Policy {
  const per = pickMin(a.perTxEth, b.perTxEth);
  const daily = pickMin(a.dailyEth, b.dailyEth);
  const appr = pickMin(a.approvalAboveEth, b.approvalAboveEth);
  const map = new Map<string, { address: string; label: string }>();
  for (const e of a.allowlist) map.set(e.address.toLowerCase(), e);
  const allowlist = b.allowlist
    .filter((e) => map.has(e.address.toLowerCase()))
    .map((e) => ({ address: e.address, label: e.label || map.get(e.address.toLowerCase())!.label }));
  // If client allowlist is empty, keep server snapshot (fail closed only if both empty).
  return {
    perTxEth: per,
    dailyEth: daily,
    approvalAboveEth: appr,
    allowlist: allowlist.length ? allowlist : a.allowlist,
  };
}

export function decide(opts: {
  policy: Policy;
  to: string;
  valueEth: string;
  spentTodayEth: string;
}): Decision {
  const { policy, to, valueEth, spentTodayEth } = opts;
  const value = parseEth(valueEth);
  if (!value || value === "0") return { verdict: "denied", reason: "Amount is not a valid ETH value." };
  if (!inAllowlist(to, policy.allowlist)) {
    return { verdict: "denied", reason: "Recipient is not on the allowlist. 1Claw will not sign this." };
  }
  if (cmpEth(value, policy.perTxEth) > 0) {
    return { verdict: "denied", reason: `Over the per-transaction cap of ${policy.perTxEth} ETH.` };
  }
  const next = addEth(spentTodayEth, value);
  if (cmpEth(next, policy.dailyEth) > 0) {
    return { verdict: "denied", reason: `That would pass the daily cap of ${policy.dailyEth} ETH (${spentTodayEth} already used today).` };
  }
  if (cmpEth(value, policy.approvalAboveEth) > 0) {
    return {
      verdict: "needs_approval",
      reason: `Above the ${policy.approvalAboveEth} ETH approval threshold. A human has to approve before 1Claw will sign.`,
    };
  }
  return { verdict: "auto", reason: "Inside the allowlist, per-tx cap, daily cap, and approval threshold." };
}

function pickMin(a: string, b: string): string {
  const pa = parseEth(a) || a;
  const pb = parseEth(b) || b;
  return cmpEth(pa, pb) <= 0 ? pa : pb;
}
