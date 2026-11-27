import { CHAIN } from "./types";

const ADDR = /^0x[a-fA-F0-9]{40}$/;

export function isAddress(s: string): boolean {
  return ADDR.test(s);
}

export function normAddress(s: string): string {
  return s.toLowerCase();
}

export function shortAddr(s: string): string {
  if (!isAddress(s)) return s;
  return s.slice(0, 6) + "…" + s.slice(-4);
}

/** Compare ETH decimal strings without floating error. */
export function cmpEth(a: string, b: string): number {
  const [aw, af] = split(a);
  const [bw, bf] = split(b);
  if (aw !== bw) return aw < bw ? -1 : 1;
  if (af === bf) return 0;
  return af < bf ? -1 : 1;
}

export function addEth(a: string, b: string): string {
  const [aw, af] = split(a);
  const [bw, bf] = split(b);
  let frac = BigInt(af) + BigInt(bf);
  let whole = aw + bw;
  const base = 10n ** 18n;
  if (frac >= base) {
    whole += 1n;
    frac -= base;
  }
  return format(whole, frac);
}

export function parseEth(s: string): string | null {
  const t = s.trim().replace(/_/g, "");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const [w, f = ""] = t.split(".");
  if (f.length > 18) return null;
  const frac = (f + "0".repeat(18)).slice(0, 18);
  return format(BigInt(w), BigInt(frac));
}

export function weiToEth(wei: bigint): string {
  const base = 10n ** 18n;
  return format(wei / base, wei % base);
}

export function ethToWei(eth: string): bigint {
  const [w, f] = split(eth);
  return w * (10n ** 18n) + f;
}

export function formatEth(eth: string, maxFrac = 6): string {
  const [w, f] = split(eth);
  let frac = f.toString().padStart(18, "0").replace(/0+$/, "");
  if (frac.length > maxFrac) frac = frac.slice(0, maxFrac).replace(/0+$/, "");
  return frac ? `${w}.${frac}` : `${w}`;
}

export function explorerFor(hash: string): string {
  return `https://sepolia.basescan.org/tx/${hash}`;
}

export { CHAIN };

function split(eth: string): [bigint, bigint] {
  const n = parseEth(eth);
  if (!n) return [0n, 0n];
  const [w, f = "0"] = n.split(".");
  return [BigInt(w), BigInt((f + "0".repeat(18)).slice(0, 18))];
}

function format(whole: bigint, frac: bigint): string {
  const f = frac.toString().padStart(18, "0").replace(/0+$/, "");
  return f ? `${whole}.${f}` : `${whole}`;
}
