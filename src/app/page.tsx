/* eslint-disable @next/next/no-img-element -- purpose-built WebP sizes for the example media */
"use client";

import { useEffect } from "react";
import "./landing.css";
import UtmCapture from "@/components/UtmCapture";
import { trackEventBeacon, trackXPixelEvent } from "@/lib/utm";

function fireConversionEvent(): void {
  if (typeof window === "undefined") return;
  const gtagFn = (window as unknown as Record<string, unknown>)["gtag"] as ((...args: unknown[]) => void) | undefined;
  if (typeof gtagFn === "function") {
    gtagFn("event", "conversion", {
      send_to: "AW-17822680636/ObktCNO1nvwbELyMwrJC",
      value: 3980.0,
      currency: "JPY",
    });
  }
}

function handleCtaClick(e: React.MouseEvent<HTMLAnchorElement>): void {
  e.preventDefault();
  const href = (e.currentTarget as HTMLAnchorElement).href;
  trackEventBeacon("cta_click");
  trackXPixelEvent(process.env.NEXT_PUBLIC_X_EVENT_PREVIEW_ID, {
    status: "started",
    description: "OnePage-Flash preview CTA",
  });
  fireConversionEvent();
  setTimeout(() => {
    window.location.href = href;
  }, 300);
}

const EXAMPLES = [
  { slug: "flower", category: "フラワーショップ", name: "花と枝 こより", detail: "花束の料金・配達エリア・予約締切", alt: "作業台の季節の花束" },
  { slug: "cafe", category: "喫茶店", name: "喫茶 青時", detail: "看板メニュー・提供時間・席の予約条件", alt: "珈琲と自家製プリン" },
  { slug: "build", category: "工務店", name: "水脈木工と住まい", detail: "施工内容・相談の流れ・対応地域", alt: "木製収納を備えた住宅の改修例" },
];

const FAQ = [
  ["文章がまだまとまっていなくても作れますか？", "はい。メニュー、価格、営業時間など、伝えたいことを箇条書きで入力してください。読み手が探しやすいよう、内容ごとに区切ってホームページに配置します。"],
  ["予約や問い合わせのリンクを載せられますか？", "はい。入力した予約先のURLや電話番号、メールアドレスを掲載できます。お店で既に使っている予約サービスへの案内にも使えます。"],
  ["料金はいつ発生しますか？", "プレビューの作成は無料です。公開を申し込んだときに初期制作費3,980円（税込）をカードでお支払いください。月額480円（税込）は30日間の無料期間後に発生します。"],
  ["どのように公開されますか？", "カード決済を確認後、専用URLでホームページを自動公開します。公開URLは完了画面とメールで確認できます。"],
  ["お支払い方法の変更や解約はできますか？", "はい。契約管理からメールで本人確認のうえ、Stripeでお手続きできます。解約を予約すると、現在の契約期間の終了まで公開されます。"],
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "OnePage-Flash",
  url: "https://oneflash.bantex.jp/",
  serviceType: "1ページのホームページ制作",
  provider: { "@type": "Organization", name: "株式会社バンテックス", url: "https://bantex.jp/" },
  offers: { "@type": "Offer", price: 3980, priceCurrency: "JPY", description: "初期制作費3,980円（税込）、月額480円（税込・初月無料）" },
};

export default function HomePage() {
  useEffect(() => {
    const sid = localStorage.getItem("_bx_sid") || crypto.randomUUID();
    localStorage.setItem("_bx_sid", sid);
    const dt = window.innerWidth < 768 ? "mobile" : "desktop";
    const ref = document.referrer || "";
    const sent: Record<string, boolean> = {};

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const secId = entry.target.getAttribute("data-section") || entry.target.id;
        if (!secId || sent[secId]) return;
        sent[secId] = true;
        const blob = new Blob([JSON.stringify({
          session_id: sid,
          service_key: "onepage-flash",
          section_id: secId,
          device_type: dt,
          referrer: ref,
        })], { type: "application/json" });
        navigator.sendBeacon("https://bantex-ads-dashboard.onrender.com/api/track/scroll", blob);
      });
    }, { threshold: 0.3 });

    document.querySelectorAll("section[id]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="opf-landing" id="top">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <UtmCapture trackPageView />
      <header className="opf-header">
        <div className="opf-shell opf-nav">
          <a className="opf-logo" href="#top" aria-label="OnePage-Flash トップ"><span className="opf-mark" aria-hidden="true"><i></i><i></i></span>OnePage-Flash</a>
          <nav className="opf-menu" aria-label="ページ内メニュー"><a href="#examples">作例</a><a href="#steps">作り方</a><a href="#pricing">料金</a></nav>
          <a className="opf-btn opf-nav-btn" href="/create" onClick={handleCtaClick}>無料で試す <span aria-hidden="true">↗</span></a>
        </div>
      </header>
      <main>
        <section className="opf-hero" aria-labelledby="opf-title" id="hero">
          <div className="opf-shell opf-hero-grid">
            <div className="opf-hero-copy">
              <p className="opf-overline">お店・小さな事業のホームページ制作</p>
              <h1 id="opf-title"><span className="opf-keep">あなたのお店の</span><span className="opf-keep">いいところが、</span><span className="opf-keep opf-highlight">きちんと伝わる。</span></h1>
              <p className="opf-lead"><span className="opf-keep">メニューも、営業時間も、</span><span className="opf-keep">はじめての方への案内も。</span></p>
              <p className="opf-lead opf-lead-continuation"><span className="opf-keep">6つの質問から、</span><span className="opf-keep">お店のホームページを</span><span className="opf-keep">1ページに仕立てます。</span></p>
              <div className="opf-actions"><a className="opf-btn opf-primary" href="/create" onClick={handleCtaClick}>無料でプレビューを作る <span aria-hidden="true">↗</span></a><a className="opf-text-link" href="#examples">仕上がりを見る <span aria-hidden="true">↓</span></a></div>
              <p className="opf-preview-note"><span className="opf-keep">カード決済後、</span><span className="opf-keep">ホームページを自動公開</span></p>
            </div>
            <figure className="opf-showcase">
              <a href="/refresh/flower.html" className="opf-work-link" aria-label="花と枝 こよりの制作例を開く">
                <span className="opf-desktop"><span className="opf-window" aria-hidden="true"><i></i><i></i><i></i></span><picture><source media="(max-width: 699px)" srcSet="/refresh/flower-preview-540.webp"/><img src="/refresh/flower-preview-1120.webp" width="1120" height="680" alt="花店のホームページのパソコン表示" fetchPriority="high"/></picture></span>
                <span className="opf-phone"><img src="/refresh/flower-preview-phone.webp" width="288" height="520" alt="同じホームページのスマートフォン表示"/></span>
              </a>
              <figcaption>制作例 <span className="opf-keep">花と枝 こより</span></figcaption>
            </figure>
          </div>
        </section>
        <section className="opf-section" id="examples" aria-labelledby="opf-examples-heading">
          <div className="opf-shell">
            <div className="opf-section-intro"><h2 id="opf-examples-heading"><span className="opf-keep">お店ごとの魅力を、</span><span className="opf-keep">ページに。</span></h2><p>3つの作例で、入力した情報がどこに載るか確認できます。作例はすべて架空の事業です。</p></div>
            <div className="opf-examples">
              {EXAMPLES.map((example) => <article className="opf-example" key={example.slug}>
                <a className="opf-example-link" href={`/refresh/${example.slug}.html`}>
                  <img src={`/refresh/${example.slug}-studio-480.webp`} srcSet={`/refresh/${example.slug}-studio-480.webp 480w, /refresh/${example.slug}-studio-1200.webp 1200w`} sizes="(max-width: 699px) 90vw, 30vw" width="480" height="320" alt={example.alt} loading="lazy" decoding="async"/>
                  <div className="opf-example-data"><div><p className="opf-category">{example.category}</p><h3 className="opf-keep">{example.name}</h3></div><span className="opf-example-arrow" aria-hidden="true">↗</span></div>
                </a>
                <p className="opf-example-detail">{example.detail.split("・").map((detail, index) => <span className="opf-keep" key={detail}>{detail}{index < 2 ? "・" : ""}</span>)}</p>
              </article>)}
            </div>
          </div>
        </section>
        <section className="opf-section opf-content" id="steps" aria-labelledby="opf-steps-heading">
          <div className="opf-shell opf-steps-grid">
            <div><h2 id="opf-steps-heading"><span className="opf-keep">伝えたいことを</span><span className="opf-keep">書くところから。</span></h2><p className="opf-section-copy">箇条書きのメモも、読み手が探しやすいように整理します。</p></div>
            <ol className="opf-steps">
              <li><h3>お店の情報を入力</h3><p>屋号、キャッチコピー、サービス内容、問い合わせ先、好みの雰囲気、メールアドレスを入力します。</p></li>
              <li><h3>無料プレビューで確認</h3><p>文章・構成・イメージ画像が組み合わさったページを、パソコンとスマートフォンの表示で確認できます。</p></li>
              <li><h3>カードで支払い、そのまま公開</h3><p>仕上がりを確認して申し込むと、Stripeのカード決済に進めます。お支払いの確認後、公開URLを画面とメールでお知らせします。</p></li>
            </ol>
          </div>
        </section>
        <section className="opf-section opf-price" id="pricing" aria-labelledby="opf-price-heading">
          <div className="opf-shell opf-price-grid">
            <div><h2 id="opf-price-heading"><span className="opf-keep">仕上がりを見て、</span><span className="opf-keep">公開を決める。</span></h2><p className="opf-section-copy">プレビューは無料です。月額利用料は30日間の無料期間後に自動更新されます。お支払い方法の変更や解約は契約管理からお手続きできます。</p></div>
            <div className="opf-price-table">
              <dl><div><dt>初期制作費</dt><dd><span className="opf-amount">3,980<small>円</small></span><span>税込</span></dd></div><div><dt>月額利用料</dt><dd><span className="opf-amount">480<small>円</small></span><span>税込・初月無料</span></dd></div></dl>
              <a className="opf-btn opf-primary" href="/create" onClick={handleCtaClick}>無料でプレビューを作る <span aria-hidden="true">↗</span></a>
            </div>
          </div>
        </section>
        <section className="opf-section opf-faq" id="faq" aria-labelledby="opf-faq-heading">
          <div className="opf-shell opf-faq-grid"><h2 id="opf-faq-heading">よくある質問</h2><div>{FAQ.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div></div>
        </section>
      </main>
      <footer className="opf-footer"><div className="opf-shell"><a className="opf-logo" href="#top">OnePage-Flash</a><nav aria-label="サイト情報"><a href="/manage">ご契約の管理</a><a href="/legal/terms">利用規約</a><a href="/legal/privacy">プライバシーポリシー</a><a href="/legal/tokushoho">特定商取引法に基づく表記</a></nav><small>株式会社バンテックス</small></div></footer>
    </div>
  );
}
