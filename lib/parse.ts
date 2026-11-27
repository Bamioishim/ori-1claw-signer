import { CHAIN, DEAD, type AllowEntry, type ParsedPay } from "./types";
import { isAddress, normAddress, parseEth } from "./eth";

const DEAD_NAMES = new Set(["dead", "burn", "burner", "zero dead", "the burn address"]);

/**
 * Deterministic parser — no LLM, no 1Claw calls.
 * Understands forms like:
 *   send 0.0001 ETH to 0xabc...
 *   pay 0.001 to burn
 *   transfer 0.00005 base sepolia eth to 0x...
 *   send 0.0001 to mom   (if "mom" is an allowlist label)
 */
export function parsePayment(text: string, allowlist: AllowEntry[]): ParsedPay | { error: string } {
  const raw = text.trim();
  if (!raw) return { error: "Type what Ori should pay, for example: send 0.0001 ETH to 0x0000…dEaD." };

  const lower = raw.toLowerCase();
  if (/\b(mainnet|ethereum mainnet|base mainnet)\b/.test(lower) && !/sepolia/.test(lower)) {
    return { error: "This demo only pays on Base Sepolia. Mainnet is disabled." };
  }

  const addrMatch = raw.match(/0x[a-fA-F0-9]{40}/);
  let to: string | null = addrMatch ? addrMatch[0] : null;

  if (!to) {
    // label after to/onto/address
    const labelHit = lower.match(/\b(?:to|onto|address)\s+([a-z0-9][a-z0-9 ._-]{1,40})$/i)
      || lower.match(/\b(?:to|onto)\s+([a-z0-9][a-z0-9 ._-]{1,40})\b/i);
    const candidate = (labelHit?.[1] || "").trim().replace(/[.,!?]+$/, "");
    if (candidate) {
      if (DEAD_NAMES.has(candidate)) to = DEAD;
      else {
        const hit = allowlist.find((e) => e.label.trim().toLowerCase() === candidate);
        if (hit && isAddress(hit.address)) to = hit.address;
      }
    }
  }

  if (!to || !isAddress(to)) {
    return { error: "I need a 0x recipient, or a name that is already on your allowlist (try “to burn”)." };
  }

  // amount: 0.0001 eth / 1e-4 eth / 100000 wei
  let valueEth: string | null = null;
  const weiHit = lower.match(/\b(\d+)\s*wei\b/);
  if (weiHit) {
    valueEth = formatWei(BigInt(weiHit[1]));
  } else {
    const sci = lower.match(/\b(\d+(?:\.\d+)?)e-(\d+)\s*(?:eth)?\b/);
    const plain = lower.match(/\b(\d+(?:\.\d+)?)\s*(?:eth|Ξ)?\b/)
      || lower.match(/\b(?:send|pay|transfer|give)\s+(\d+(?:\.\d+)?)\b/);
    const n = sci ? sciToDec(sci[1], Number(sci[2])) : plain?.[1];
    if (n) valueEth = parseEth(n);
  }

  if (!valueEth || valueEth === "0") {
    return { error: "I need an amount in ETH, for example 0.0001 ETH." };
  }

  return { to, valueEth, chain: CHAIN, text: raw };
}

function sciToDec(coeff: string, exp: number): string {
  const [w, f = ""] = coeff.split(".");
  const digits = (w + f).replace(/^0+/, "") || "0";
  const zeros = exp - f.length;
  if (zeros >= 0) return "0." + "0".repeat(zeros) + digits;
  return parseEth(coeff) || "0";
}

function formatWei(wei: bigint): string {
  const base = 10n ** 18n;
  const w = wei / base;
  const f = wei % base;
  const frac = f.toString().padStart(18, "0").replace(/0+$/, "");
  return frac ? `${w}.${frac}` : `${w}`;
}

export function inAllowlist(to: string, allowlist: AllowEntry[]): boolean {
  const n = normAddress(to);
  return allowlist.some((e) => isAddress(e.address) && normAddress(e.address) === n);
}
