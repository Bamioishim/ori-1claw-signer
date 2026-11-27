# ORI · 1Claw signer

A spend-capped agent wallet in the spirit of [ORI](https://ori-preview.vercel.app). You ask Ori to pay someone in plain language. **[1Claw](https://1claw.co) Intents** signs the transaction inside an HSM-backed vault. The agent never sees, stores, or logs a private key.

Built for the [1Claw Creator Contest](https://contest.1claw.co/) as a public, cloneable demo on **Base Sepolia only**. There is no mainnet path in this repo.

## Live demo

Public production app: [https://ori-1claw.vercel.app](https://ori-1claw.vercel.app) (Vercel project `ori-1claw`). Base Sepolia only. No custom domain.

## What 1Claw does here

| 1Claw piece | How this app uses it |
| --- | --- |
| **Vault** | Holds the agent's signing key in the org's `__agent-keys` vault. The key is generated in 1Claw's HSM and is never returned to this app. |
| **Agent** | A single 1Claw agent identity (free tier allows one) with `intents_api_enabled: true`. The app authenticates as that agent with a scoped `ocv_` key, then exchanges it for a short-lived JWT. |
| **Intents API** | `POST /v1/agents/{id}/transactions` on `chain: "base-sepolia"`. 1Claw builds, signs, and broadcasts. The app receives a `tx_hash`, not a key. |
| **Guardrails** | Saved on the agent itself: `tx_allowed_chains: ["base-sepolia"]`, `tx_to_allowlist`, `tx_max_value` (per-transaction cap), `tx_daily_limit` (daily cap, midnight UTC). 1Claw returns 403 before signing if a request breaks them. |
| **Human approval** | Amounts above the approval threshold are parked in this UI. A person must tap Approve before the app calls Intents. Deny never hits 1Claw. |

The UI also mirrors those rules so you can see why something was allowed or refused, and keeps a log of approved, denied, and signed intents.

## Setup

1. Create a free 1Claw account at [1claw.co](https://1claw.co) (no card needed) and mint a human API key (`1ck_…`).
2. Copy `.env.example` to `.env.local` and set `ONECLAW_API_KEY`, **or** export it in your shell. Do not commit the real key.
3. Install and run setup (this talks to the 1Claw API a handful of times: list vaults, list agents, list/create a signing key, patch guardrails, and rotate or create an agent key if you do not already have one):

```bash
npm install
npm run setup
```

Setup reuses the existing free-tier vault and agent when they are already there. It prints the public signer address and faucet links. It never prints API keys.

4. Fund that address with **Base Sepolia ETH** (testnet only):

- [Alchemy Base Sepolia faucet](https://www.alchemy.com/faucets/base-sepolia)
- [QuickNode Base Sepolia faucet](https://faucet.quicknode.com/base/sepolia)
- [VibeKast API](https://www.vibekast.xyz) (`POST /api/v2/faucet` with `{"wallet":"0x…"}`) — no login, about 0.0001 ETH. Use a send amount under that so gas still fits (the default auto example is 0.00005 ETH).

5. Start the app:

```bash
npm run dev
```

Open [http://localhost:3450](http://localhost:3450). Try:

- `send 0.00005 ETH to 0x000000000000000000000000000000000000dEaD` — inside the default caps, so it can auto-sign once the wallet is funded.
- `pay 0.0005 ETH to burn` — above the default 0.0002 ETH approval threshold, so it waits for a human.
- `send 0.002 ETH to 0x0000…dEaD` — over the default 0.001 ETH per-transaction cap, so 1Claw (and this UI) deny it.

Default policy: allowlist is the burn address, per-tx cap `0.001` ETH, daily cap `0.003` ETH, approval above `0.0002` ETH.

## Security notes

- Private keys never enter this codebase, the browser, or server logs.
- `.env.local` is gitignored. Do not paste keys into the README, issues, or commit messages.
- The free 1Claw plan is limited (including a small monthly Intents signature allowance). The app checks the public Base Sepolia RPC for balance first and **will not call Intents** if the wallet cannot cover value plus a small gas buffer.
- This is a demo. Anyone who can reach a deployment that has the server env set can submit intents within the saved policy. Keep previews private, or unfund the signer when you are done.

## Stack

Next.js 15 (App Router), React 19, 1Claw REST API (`https://api.1claw.co`). Brand and policy language are reused from ORI; this is a **new** repository, not the NEAR ORI submission.

## License

MIT
