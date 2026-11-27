"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_POLICY, type IntentRecord, type Policy } from "@/lib/types";

type Tab = "ask" | "policy" | "log";

type Status = {
  chain: string;
  address: string | null;
  explorerAddress: string | null;
  balanceEth: string;
  balanceError: string | null;
  policy: Policy;
  spentTodayEth: string;
  configured: boolean;
  faucet: string;
  faucetAlt: string;
};

const EXAMPLES: { label: string; text: string }[] = [
  { label: "0.00005 ETH to burn · auto", text: "send 0.00005 ETH to 0x000000000000000000000000000000000000dEaD" },
  { label: "0.0005 ETH to burn · needs approval", text: "pay 0.0005 ETH to burn" },
  { label: "0.002 ETH to burn · over cap", text: "send 0.002 ETH to 0x000000000000000000000000000000000000dEaD" },
];

const LOG_KEY = "ori-1claw-log";
const POLICY_KEY = "ori-1claw-policy";

function loadLog(): IntentRecord[] {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY) || "[]");
  } catch {
    return [];
  }
}

function short(a: string) {
  return a.length > 12 ? a.slice(0, 6) + "…" + a.slice(-4) : a;
}

function statusClass(s: string) {
  if (s === "denied" || s === "failed") return "denied";
  if (s === "pending") return "pending";
  return "signed";
}

export function Ui() {
  const [tab, setTab] = useState<Tab>("ask");
  const [status, setStatus] = useState<Status | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [text, setText] = useState(EXAMPLES[0].text);
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState<IntentRecord | null>(null);
  const [log, setLog] = useState<IntentRecord[]>([]);
  const [policy, setPolicy] = useState<Policy>(DEFAULT_POLICY);
  const [who, setWho] = useState("");
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  useEffect(() => {
    setLog(loadLog());
    try {
      const p = localStorage.getItem(POLICY_KEY);
      if (p) setPolicy(JSON.parse(p));
    } catch {}
    fetch("/api/status")
      .then((r) => r.json())
      .then((s: Status) => {
        setStatus(s);
        setPolicy((prev) => {
          // Prefer saved local policy; otherwise take server snapshot.
          const local = localStorage.getItem(POLICY_KEY);
          return local ? prev : s.policy;
        });
      })
      .catch((e) => setErr(e instanceof Error ? e.message : "Could not load status."));
  }, []);

  const persist = useCallback((items: IntentRecord[]) => {
    setLog(items);
    localStorage.setItem(LOG_KEY, JSON.stringify(items.slice(0, 50)));
  }, []);

  const push = useCallback(
    (item: IntentRecord) => {
      const row = { ...item, at: item.at || new Date().toISOString(), id: item.id || crypto.randomUUID() };
      setCurrent(row);
      persist([row, ...loadLog().filter((x) => x.id !== row.id)]);
    },
    [persist],
  );

  async function ask() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, policy }),
      });
      const data = await res.json();
      if (data.intent) push({ ...data.intent, at: new Date().toISOString() });
      else setErr(data.error || "Unexpected response.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function decide(kind: "approve" | "deny") {
    if (!current?.token) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(kind === "approve" ? "/api/approve" : "/api/deny", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: current.token }),
      });
      const data = await res.json();
      if (data.intent) push({ ...data.intent, at: new Date().toISOString(), id: current.id });
      else setErr(data.error || "Unexpected response.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function savePolicy() {
    setBusy(true);
    setSaveMsg(null);
    setErr(null);
    try {
      const res = await fetch("/api/policies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(policy),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed.");
      localStorage.setItem(POLICY_KEY, JSON.stringify(policy));
      setSaveMsg(data.message);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  const spent = Number(status?.spentTodayEth || 0);
  const daily = Number(policy.dailyEth || 1);
  const pct = Math.min(100, (spent / (daily || 1)) * 100);
  const unfunded = status && Number(status.balanceEth) === 0;

  const fundNote = useMemo(() => {
    if (!status?.address) return null;
    if (!unfunded) return null;
    return (
      <div className="warn-fund">
        The 1Claw signer has 0 ETH on Base Sepolia. Policy checks still run, but no transaction will be signed until you fund{" "}
        <span className="mono">{short(status.address)}</span> from a faucet.
        <div className="faucet-row">
          <a href={status.faucet} target="_blank" rel="noreferrer">Alchemy faucet</a>
          <a href={status.faucetAlt} target="_blank" rel="noreferrer">QuickNode faucet</a>
        </div>
      </div>
    );
  }, [status, unfunded]);


  function addRecipient() {
    const raw = who.trim();
    const m = raw.match(/0x[a-fA-F0-9]{40}/);
    if (!m) return;
    const label = raw.replace(m[0], "").replace(/[,|/\-]+/g, " ").trim();
    if (policy.allowlist.some((x) => x.address.toLowerCase() === m[0].toLowerCase())) {
      setWho("");
      return;
    }
    setPolicy({ ...policy, allowlist: [...policy.allowlist, { address: m[0], label: label || short(m[0]) }] });
    setWho("");
  }

  return (
    <>
      <div className="grain" />
      <div className="app">
        <header>
          <div className="brand">
            <img src="/ori-mark.svg" alt="" width={28} height={28} />
            <strong>ORI <span>1Claw signer</span></strong>
          </div>
          <div className="chain-tag">BASE SEPOLIA</div>
        </header>

        <div className="hero">
          <div className="label">TESTNET BALANCE · 1CLAW-MANAGED KEY</div>
          <div className="money"><small>Ξ</small>{status ? status.balanceEth : "—"}</div>
          <div className="addr-row">
            <span className="addr">{status?.address ? short(status.address) : "setup needed"}</span>
            {status?.address && (
              <button type="button" className="copy" onClick={() => navigator.clipboard.writeText(status.address!)}>
                Copy
              </button>
            )}
            {status?.explorerAddress && (
              <a className="copy" href={status.explorerAddress} target="_blank" rel="noreferrer" style={{ display: "grid", placeItems: "center", textDecoration: "none", color: "inherit" }}>
                Explorer
              </a>
            )}
          </div>
          <div className="meter" aria-hidden><i style={{ width: pct + "%" }} /></div>
          <div className="capline">Daily cap {policy.dailyEth} ETH · per-tx {policy.perTxEth} ETH · approve above {policy.approvalAboveEth} ETH</div>
          {fundNote}
          {err && <div className="warn-fund" style={{ color: "var(--bad)" }}>{err}</div>}
        </div>

        {tab === "ask" && (
          <section>
            <div className="label">ASK ORI</div>
            <h2 className="big2">Tell Ori what to pay.<br /><span className="dim">1Claw signs. Ori never holds the key.</span></h2>
            <div className="examples">
              {EXAMPLES.map((ex) => (
                <button key={ex.label} type="button" onClick={() => setText(ex.text)}>{ex.label}</button>
              ))}
            </div>
            <textarea className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder="send 0.0001 ETH to 0x…" />
            <div className="askbar">
              <button className="cta" disabled={busy || !text.trim()} onClick={ask}>
                {busy ? "Checking…" : "Send request"}
              </button>
            </div>
            {current && <IntentCard item={current} busy={busy} onApprove={() => decide("approve")} onDeny={() => decide("deny")} />}
          </section>
        )}

        {tab === "policy" && (
          <section>
            <div className="label">POLICY · ENFORCED BY 1CLAW</div>
            <h2 className="big2">Ori can only spend<br /><span className="dim">inside these lines.</span></h2>
            <p className="notice">Allowlist, per-transaction cap and daily cap are written to the 1Claw agent when you save. 1Claw will refuse a signature that breaks them, even if someone bypasses this screen. The approval threshold is enforced here before 1Claw is asked to sign.</p>
            <CapRow label="Per-transaction cap (ETH)" hint="Hard cap on the agent" value={policy.perTxEth} step={0.0001} onChange={(v) => setPolicy({ ...policy, perTxEth: v })} />
            <CapRow label="Daily cap (ETH)" hint="Resets at midnight UTC on 1Claw" value={policy.dailyEth} step={0.0005} onChange={(v) => setPolicy({ ...policy, dailyEth: v })} />
            <CapRow label="Human approval above (ETH)" hint="At or below this, Ori can auto-submit" value={policy.approvalAboveEth} step={0.0001} onChange={(v) => setPolicy({ ...policy, approvalAboveEth: v })} />
            <div className="label" style={{ marginTop: 22 }}>RECIPIENT ALLOWLIST · {policy.allowlist.length}</div>
            {policy.allowlist.map((e) => (
              <div className="row" key={e.address}>
                <span className="grow">{e.label || short(e.address)}<br /><span className="mono dim" style={{ fontSize: 11 }}>{short(e.address)}</span></span>
                <span className="ok-tag">ALLOWLISTED</span>
                <button type="button" className="mono dim" style={{ minHeight: 44, padding: "0 8px" }} onClick={() => setPolicy({ ...policy, allowlist: policy.allowlist.filter((x) => x.address !== e.address) })}>REMOVE</button>
              </div>
            ))}
            <form className="addaddr" onSubmit={(ev) => { ev.preventDefault(); addRecipient(); }}>
              <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="0x address, optional label" spellCheck={false} />
              <button type="submit" disabled={!who.trim()}>ADD</button>
            </form>
            <button className="cta mint" disabled={busy} onClick={savePolicy}>{busy ? "Saving…" : "Save to 1Claw"}</button>
            {saveMsg && <p className="notice">{saveMsg}</p>}
          </section>
        )}

        {tab === "log" && (
          <section>
            <div className="label">INTENT LOG</div>
            <h2 className="big2">Approved, denied,<br /><span className="dim">and signed.</span></h2>
            {log.length === 0 && <div className="empty">Nothing yet. Ask Ori to pay someone on the allowlist.</div>}
            <div className="feed">
              {log.map((e) => (
                <div className="fitem" key={e.id + e.at}>
                  <span className={"fic " + statusClass(e.status)}>{e.status === "denied" || e.status === "failed" ? "×" : e.status === "pending" ? "!" : "✓"}</span>
                  <span className="grow">
                    <span className={"tag " + statusClass(e.status)}>{e.status.toUpperCase()}</span>
                    {" · "}{e.valueEth} ETH → {short(e.to)}
                    <br />
                    <span className="mono dim" style={{ fontSize: 11 }}>{e.reason}</span>
                    {e.explorerUrl && <><br /><a href={e.explorerUrl} target="_blank" rel="noreferrer">{e.txHash?.slice(0, 10)}… on Basescan</a></>}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
      <nav>
        {(["ask", "policy", "log"] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)} type="button">
            {tab === t && <i />}
            {t === "ask" ? "Ask" : t === "policy" ? "Policy" : "Log"}
          </button>
        ))}
      </nav>
    </>
  );
}

function CapRow({ label, hint, value, step, onChange }: { label: string; hint: string; value: string; step: number; onChange: (v: string) => void }) {
  const n = Number(value);
  const bump = (d: number) => {
    const next = Math.max(0, (Number.isFinite(n) ? n : 0) + d);
    onChange(String(Number(next.toFixed(8))));
  };
  return (
    <div className="row">
      <span className="grow">{label}<br /><span className="mono dim" style={{ fontSize: 11 }}>{hint}</span></span>
      <span className="numin">
        <button type="button" aria-label="Decrease" onClick={() => bump(-step)}>−</button>
        <input value={value} inputMode="decimal" onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ""))} />
        <button type="button" aria-label="Increase" onClick={() => bump(step)}>+</button>
      </span>
    </div>
  );
}

function IntentCard({ item, busy, onApprove, onDeny }: { item: IntentRecord; busy: boolean; onApprove: () => void; onDeny: () => void }) {
  return (
    <div className="card">
      <div className={"status " + statusClass(item.status)}>{item.status.toUpperCase()}</div>
      <p>{item.reason}</p>
      <div className="row"><span className="grow dim">Recipient</span><span className="num">{short(item.to)}</span></div>
      <div className="row"><span className="grow dim">Amount</span><span className="num">{item.valueEth} ETH</span></div>
      <div className="row"><span className="grow dim">Chain</span><span className="num">{item.chain}</span></div>
      {item.explorerUrl && (
        <div className="row"><span className="grow dim">Transaction</span><a className="num" href={item.explorerUrl} target="_blank" rel="noreferrer">{item.txHash?.slice(0, 12)}…</a></div>
      )}
      {item.status === "pending" && item.token && (
        <div className="cta-row">
          <button className="cta bad" disabled={busy} onClick={onDeny}>Deny</button>
          <button className="cta mint" disabled={busy} onClick={onApprove}>Approve</button>
        </div>
      )}
    </div>
  );
}
