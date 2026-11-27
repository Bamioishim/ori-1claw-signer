import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import type { ParsedPay } from "./types";

function secret(): string {
  const s = process.env.INTENT_SECRET?.trim();
  if (!s) throw new Error("INTENT_SECRET is not set. Run npm run setup.");
  return s;
}

export type PendingPayload = ParsedPay & { id: string; spentTodayEth: string; exp: number };

export function signPending(pay: ParsedPay, spentTodayEth: string): { id: string; token: string } {
  const id = randomUUID();
  const payload: PendingPayload = {
    ...pay,
    id,
    spentTodayEth,
    exp: Date.now() + 30 * 60 * 1000,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = createHmac("sha256", secret()).update(body).digest("base64url");
  return { id, token: `${body}.${mac}` };
}

export function readPending(token: string): PendingPayload {
  const [body, mac] = token.split(".");
  if (!body || !mac) throw new Error("That approval token is not valid.");
  const expected = createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new Error("That approval token is not valid.");
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as PendingPayload;
  if (payload.exp < Date.now()) throw new Error("That approval request expired. Ask again.");
  return payload;
}
