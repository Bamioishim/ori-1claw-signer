import { NextResponse } from "next/server";
import { ethToWei, formatEth } from "@/lib/eth";
import { problem, signerAddress, submitTransaction } from "@/lib/oneclaw";
import { nativeBalance } from "@/lib/rpc";
import { readPending } from "@/lib/token";
import { CHAIN, EXPLORER_TX } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { token?: string };
  if (!body.token) return NextResponse.json({ error: "Missing approval token." }, { status: 400 });
  let pending;
  try {
    pending = readPending(body.token);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Invalid token." }, { status: 400 });
  }

  const address = signerAddress();
  if (!address) return NextResponse.json({ error: "Signer is not configured." }, { status: 400 });

  try {
    const bal = await nativeBalance(address);
    const needed = ethToWei(pending.valueEth);
    const gasRoom = 20_000_000_000_000n;
    if (BigInt(bal.wei) < needed + gasRoom) {
      return NextResponse.json({
        intent: {
          id: pending.id,
          text: pending.text,
          to: pending.to,
          valueEth: pending.valueEth,
          chain: CHAIN,
          status: "failed",
          reason: `Approved, but the wallet only has ${formatEth(bal.eth, 8)} ETH. Fund it on Base Sepolia first — no signature was used.`,
        },
      });
    }
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Balance check failed." }, { status: 502 });
  }

  const { status, data } = await submitTransaction({
    chain: pending.chain,
    to: pending.to,
    value: pending.valueEth,
  });
  if (status >= 400) {
    return NextResponse.json({
      intent: {
        id: pending.id,
        text: pending.text,
        to: pending.to,
        valueEth: pending.valueEth,
        chain: CHAIN,
        status: "failed",
        reason: problem(data, status),
      },
    });
  }
  const txHash = String(data.tx_hash || "");
  return NextResponse.json({
    intent: {
      id: pending.id,
      text: pending.text,
      to: pending.to,
      valueEth: pending.valueEth,
      chain: CHAIN,
      status: String(data.status || "signed"),
      reason: "Human approved. 1Claw signed it. The agent never saw the private key.",
      txHash,
      explorerUrl: txHash ? EXPLORER_TX + txHash : undefined,
      oneClawTxId: data.id,
    },
  });
}
