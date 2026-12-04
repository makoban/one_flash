"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import ConversionTracker from "@/components/ConversionTracker";
import "../transaction.css";

type Status = "checking" | "awaiting_payment" | "publishing" | "complete" | "unavailable" | "inactive" | "retry";
interface SiteStatus { status: Status; publicUrl?: string; siteName?: string }

function CompleteContent() {
  const sessionId = useSearchParams().get("session_id");
  const [result, setResult] = useState<SiteStatus>({ status: "checking" });
  const [timedOut, setTimedOut] = useState(false);
  const [recheck, setRecheck] = useState(0);

  useEffect(() => {
    if (!sessionId) return;
    const controller = new AbortController();
    let next: ReturnType<typeof setTimeout>;
    let count = 0;
    async function check() {
      const params = new URLSearchParams({ session_id: sessionId ?? "" });
      let current: SiteStatus = { status: "retry" };
      try {
        const response = await fetch(`/api/check-site-status?${params}`, { signal: controller.signal, cache: "no-store" });
        current = await response.json() as SiteStatus;
      } catch { /* The next check can recover from a temporary connection issue. */ }
      if (controller.signal.aborted) return;
      setResult(current);
      if (current.status === "complete") {
        try { sessionStorage.removeItem("oneflash-checkout-preview"); } catch { /* Storage is optional. */ }
      }
      if (["complete", "unavailable", "inactive"].includes(current.status)) return;
      if (++count >= 60) setTimedOut(true);
      else next = setTimeout(check, 5000);
    }
    void check();
    return () => { controller.abort(); clearTimeout(next); };
  }, [sessionId, recheck]);

  const status = sessionId ? result.status : "unavailable";
  const paid = status === "publishing" || status === "complete";
  const complete = status === "complete" && result.publicUrl;
  const title = complete ? "ホームページを公開しました" : status === "publishing" ? "お支払いを確認しました" :
    status === "inactive" ? "現在サイトは非公開です" : status === "unavailable" ? "お申し込みを確認できません" : "お申し込み状況を確認しています";

  return <main className="opf-transaction"><div className="opf-transaction-card">
    {complete && <ConversionTracker />}
    <Link href="/" className="opf-transaction-brand">OnePage-Flash</Link>
    <h1>{title}</h1>
    {complete ? <>
      {result.siteName && <p>{result.siteName}</p>}
      <a href={result.publicUrl} className="opf-transaction-url">{result.publicUrl}</a>
      <p>公開URLと修正用リンクを、ご登録のメールアドレスにお送りします。</p>
    </> : timedOut ? <p>確認に時間がかかっています。お支払い済みの場合は、公開後にメールでご案内します。</p> :
      <p role="status">{status === "publishing" ? "ページを公開しています。状況は自動で更新されます。" :
        status === "inactive" ? "ご契約の状態は契約管理からご確認いただけます。" :
        status === "unavailable" ? "お支払い後はStripeの完了画面からお戻りください。" : "決済の結果を確認中です。この画面は自動で更新されます。"}</p>}
    {paid && <p>初期制作費 <strong>3,980円（税込）</strong>。月額利用料 <strong>480円（税込）</strong>は初回の無料期間終了後に発生します。</p>}
    <div className="opf-transaction-actions">
      {complete && <a href={result.publicUrl} className="opf-transaction-primary">公開したホームページを開く</a>}
      {timedOut && !complete && <button type="button" className="opf-transaction-primary" onClick={() => { setTimedOut(false); setRecheck((value) => value + 1); }}>状況をもう一度確認する</button>}
      <a className="opf-transaction-secondary" href="/manage">ご契約を管理する</a>
    </div>
    <a className="opf-transaction-support" href="mailto:info@bantex.jp">お困りの場合のお問い合わせ</a>
  </div></main>;
}

export default function CompletePage() {
  return <Suspense fallback={<main className="opf-transaction"><p>読み込み中です。</p></main>}><CompleteContent /></Suspense>;
}
