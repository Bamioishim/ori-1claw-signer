import { weiToEth } from "./eth";
import { RPC_URL } from "./types";

/** Public Base Sepolia RPC — does not count against the 1Claw quota. */
export async function nativeBalance(address: string): Promise<{ eth: string; wei: string }> {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_getBalance",
      params: [address, "latest"],
    }),
    cache: "no-store",
  });
  const json = (await res.json()) as { result?: string; error?: { message: string } };
  if (!json.result) throw new Error(json.error?.message || "RPC balance failed.");
  const wei = BigInt(json.result);
  return { eth: weiToEth(wei), wei: wei.toString() };
}
