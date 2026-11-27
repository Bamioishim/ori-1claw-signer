import { NextResponse } from "next/server";
import { ethToWei, formatEth } from "@/lib/eth";
import { submitTransaction, problem, signerAddress } from "@/lib/oneclaw";
import { parsePayment } from "@/lib/parse";
import { decide, stricter } from "@/lib/policy";
import { nativeBalance } from "@/lib/rpc";
import { serverPolicy, spentTodayFromEnv } from "@/lib/snapshot";
import { signPending } from "@/lib/token";
import { CHAIN, EXPLORER_TX, type Policy } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { text?: string; policy?: Policy; autoSign?: boolean };
  const text = (body.text || "").trim();
  const policy = body.policy ? stricter(serverPolicy(), body.policy) : serverPolicy();
  const parsed = parsePayment(text, policy.allowlist);
  if ("error" in parsed) {
    return NextResponse.json({
      intent: { text, status: "denied", reason: parsed.error },
    });
  }

  const spentTodayEth = spentTodayFromEnv();
  const decision = decide({ policy, to: parsed.to, valueEth: parsed.valueEth, spentTodayEth });

  if (decision.verdict === "denied") {
    return NextResponse.json({
      parsed,
      decision,
      intent: {
        text,
        to: parsed.to,
        valueEth: parsed.valueEth,
        chain: CHAIN,
        status: "denied",
        reason: decision.reason,
      },
    });
  }

  if (decision.verdict === "needs_approval") {
    const { id, token } = signPending(parsed, spentTodayEth);
    return NextResponse.json({
      parsed,
      decision,
      intent: {
        id,
        text,
        to: parsed.to,
        valueEth: parsed.valueEth,
        chain: CHAIN,
        status: "pending",
        reason: decision.reason,
        token,
      },
    });
  }

  // Auto path: only sign when funded, and never on mainnet.
  const address = signerAddress();
  if (!address) {
    return NextResponse.json({
      parsed,
      decision,
      intent: {
        text,
        to: parsed.to,
        valueEth: parsed.valueEth,
        chain: CHAIN,
        status: "failed",
        reason: "No 1Claw signer address yet. Run npm run setup.",
      },
    }, { status: 400 });
  }

  let bal;
  try {
    bal = await nativeBalance(address);
  } catch (e) {
    return NextResponse.json({
      parsed,
      decision,
      intent: {
        text,
        to: parsed.to,
        valueEth: parsed.valueEth,
        chain: CHAIN,
        status: "failed",
        reason: e instanceof Error ? e.message : "Could not read testnet balance.",
      },
    }, { status: 502 });
  }

  const needed = ethToWei(parsed.valueEth);
  // leave a little gas room: 0.00002 ETH
  const gasRoom = 20_000_000_000_000n;
  if (BigInt(bal.wei) < needed + gasRoom) {
    return NextResponse.json({
      parsed,
      decision,
      intent: {
        text,
        to: parsed.to,
        valueEth: parsed.valueEth,
        chain: CHAIN,
        status: "failed",
        reason: `Wallet has ${formatEth(bal.eth, 8)} ETH on Base Sepolia, which is not enough to send ${parsed.valueEth} ETH plus gas. Fund the 1Claw signer from a Base Sepolia faucet first — no signature was used.`,
      },
      balanceEth: formatEth(bal.eth, 8),
    });
  }

  if (body.autoSign === false) {
    return NextResponse.json({
      parsed,
      decision,
      intent: {
        text,
        to: parsed.to,
        valueEth: parsed.valueEth,
        chain: CHAIN,
        status: "approved",
        reason: "Policy passed. Signing was skipped (dry run).",
      },
    });
  }

  try {
    const { status, data } = await submitTransaction({
      chain: CHAIN,
      to: parsed.to,
      value: parsed.valueEth,
    });
    if (status >= 400) {
      return NextResponse.json({
        parsed,
        decision,
        intent: {
          text,
          to: parsed.to,
          valueEth: parsed.valueEth,
          chain: CHAIN,
          status: "failed",
          reason: problem(data, status),
        },
      });
    }
    const txHash = String(data.tx_hash || "");
    return NextResponse.json({
      parsed,
      decision,
      intent: {
        text,
        to: parsed.to,
        valueEth: parsed.valueEth,
        chain: CHAIN,
        status: String(data.status || "signed"),
        reason: "1Claw signed this on Base Sepolia. The agent never saw the private key.",
        txHash,
        explorerUrl: txHash ? EXPLORER_TX + txHash : undefined,
        oneClawTxId: data.id,
      },
    });
  } catch (e) {
    return NextResponse.json({
      parsed,
      decision,
      intent: {
        text,
        to: parsed.to,
        valueEth: parsed.valueEth,
        chain: CHAIN,
        status: "failed",
        reason: e instanceof Error ? e.message : "Submit failed.",
      },
    }, { status: 502 });
  }
}
