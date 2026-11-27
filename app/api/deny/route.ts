import { NextResponse } from "next/server";
import { readPending } from "@/lib/token";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { token?: string };
  if (!body.token) return NextResponse.json({ error: "Missing approval token." }, { status: 400 });
  try {
    const pending = readPending(body.token);
    return NextResponse.json({
      intent: {
        id: pending.id,
        text: pending.text,
        to: pending.to,
        valueEth: pending.valueEth,
        chain: pending.chain,
        status: "denied",
        reason: "A human denied this intent. 1Claw was not asked to sign.",
      },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Invalid token." }, { status: 400 });
  }
}
