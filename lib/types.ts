export const CHAIN = "base-sepolia" as const;
export const CHAIN_ID = 84532;
export const RPC_URL = "https://sepolia.base.org";
export const EXPLORER_TX = "https://sepolia.basescan.org/tx/";
export const EXPLORER_ADDR = "https://sepolia.basescan.org/address/";
export const DEAD = "0x000000000000000000000000000000000000dEaD";

export const DEFAULT_POLICY = {
  perTxEth: "0.001",
  dailyEth: "0.003",
  approvalAboveEth: "0.0002",
  allowlist: [{ address: DEAD, label: "burn (demo)" }],
};

export type AllowEntry = { address: string; label: string };

export type Policy = {
  perTxEth: string;
  dailyEth: string;
  approvalAboveEth: string;
  allowlist: AllowEntry[];
};

export type ParsedPay = {
  to: string;
  valueEth: string;
  chain: typeof CHAIN;
  text: string;
};

export type Decision =
  | { verdict: "denied"; reason: string }
  | { verdict: "needs_approval"; reason: string }
  | { verdict: "auto"; reason: string };

export type IntentRecord = {
  id: string;
  at: string;
  text: string;
  to: string;
  valueEth: string;
  chain: string;
  status: "denied" | "pending" | "approved" | "signed" | "failed";
  reason: string;
  txHash?: string;
  explorerUrl?: string;
  token?: string;
};
