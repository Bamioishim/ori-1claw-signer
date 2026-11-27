import { NextResponse } from "next/server";
import { formatEth } from "@/lib/eth";
import { signerAddress } from "@/lib/oneclaw";
import { nativeBalance } from "@/lib/rpc";
import { serverPolicy, spentTodayFromEnv } from "@/lib/snapshot";
import { callsThisProcess } from "@/lib/usage";
import { CHAIN, CHAIN_ID, EXPLORER_ADDR } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const address = signerAddress();
  const policy = serverPolicy();
  let balance = { eth: "0", wei: "0" };
  let balanceError: string | null = null;
  if (address) {
    try {
      balance = await nativeBalance(address);
    } catch (e) {
      balanceError = e instanceof Error ? e.message : "Could not read balance.";
    }
  }
  return NextResponse.json({
    chain: CHAIN,
    chainId: CHAIN_ID,
    address,
    explorerAddress: address ? EXPLORER_ADDR + address : null,
    balanceEth: formatEth(balance.eth, 8),
    balanceWei: balance.wei,
    balanceError,
    policy,
    spentTodayEth: spentTodayFromEnv(),
    configured: Boolean(process.env.ONECLAW_AGENT_ID && process.env.ONECLAW_AGENT_API_KEY),
    faucet: "https://www.alchemy.com/faucets/base-sepolia",
    faucetAlt: "https://faucet.quicknode.com/base/sepolia",
    oneClawCallsThisProcess: callsThisProcess(),
  });
}
