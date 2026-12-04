"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function ManageContract({ access }: { access: boolean }) {
  const [email, setEmail] = useState("");
  const [hasAccess, setHasAccess] = useState(access);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/billing-portal", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(hasAccess ? { open: true } : { email }),
      });
      const result = await response.json() as { url?: string; error?: string };
      if (!response.ok) {
        if (response.status === 410) setHasAccess(false);
        throw new Error(result.error ?? "時間を置いてもう一度お試しください。");
      }
      if (result.url) window.location.assign(result.url);
      else setMessage("対象のご契約がある場合は、契約管理用のリンクをメールでお送りします。");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "時間を置いてもう一度お試しください。");
    } finally {
      setBusy(false);
    }
  }

  return <main className="opf-transaction">
    <div className="opf-transaction-card">
      <Link href="/" className="opf-transaction-brand">OnePage-Flash</Link>
      <h1>ご契約の管理</h1>
      <p>請求履歴の確認、お支払い方法の変更、月額契約の解約はStripeの契約管理画面でお手続きいただけます。</p>
      <form onSubmit={submit}>
        {!hasAccess && <label>お申し込み時のメールアドレス
          <input type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>}
        <button className="opf-transaction-primary" type="submit" disabled={busy}>{busy ? "処理中…" : hasAccess ? "Stripeの契約管理を開く" : "契約管理のリンクを受け取る"}</button>
      </form>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      {hasAccess && <button type="button" className="opf-transaction-secondary" onClick={() => setHasAccess(false)}>確認メールを送り直す</button>}
      <a className="opf-transaction-support" href="mailto:info@bantex.jp">お困りの場合のお問い合わせ</a>
    </div>
  </main>;
}
