import { DEFAULT_POLICY, type Policy } from "./types";
import { isAddress, parseEth } from "./eth";

export function serverPolicy(): Policy {
  const allow = (process.env.ONECLAW_ALLOWLIST || "")
    .split(",")
    .map((s) => s.trim())
    .filter(isAddress)
    .map((address) => ({ address, label: labelFor(address) }));
  return {
    perTxEth: parseEth(process.env.ONECLAW_PER_TX_ETH || DEFAULT_POLICY.perTxEth) || DEFAULT_POLICY.perTxEth,
    dailyEth: parseEth(process.env.ONECLAW_DAILY_ETH || DEFAULT_POLICY.dailyEth) || DEFAULT_POLICY.dailyEth,
    approvalAboveEth: parseEth(process.env.APPROVAL_THRESHOLD_ETH || DEFAULT_POLICY.approvalAboveEth) || DEFAULT_POLICY.approvalAboveEth,
    allowlist: allow.length ? allow : DEFAULT_POLICY.allowlist,
  };
}

function labelFor(address: string): string {
  const dead = "0x000000000000000000000000000000000000dead";
  if (address.toLowerCase() === dead) return "burn (demo)";
  return address.slice(0, 6) + "…" + address.slice(-4);
}

export function spentTodayFromEnv(): string {
  return process.env.ONECLAW_SPENT_TODAY_ETH?.trim() || "0";
}
