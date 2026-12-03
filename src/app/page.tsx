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

const SAMPLES = [
  { slug: "sample-tax", label: "税理士事務所" },
  { slug: "sample-bloom", label: "美容室" },
  { slug: "sample-karada", label: "整体院" },
  { slug: "sample-komorebi", label: "カフェ" },
  { slug: "sample-shanti", label: "ヨガスタジオ" },
];

const providerJsonLd = {
  "@type": "Organization",
  "name": "株式会社バンテックス",
  "url": "https://bantex.jp/",
};

const offerJsonLd = {
  "@type": "Offer",
  "price": "3980",
  "priceCurrency": "JPY",
  "availability": "https://schema.org/InStock",
  "description": "初期制作3,980円（税込）+ 月額480円/月（税込・初月無料）",
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      "@id": "https://oneflash.bantex.jp/#app",
      "name": "OnePage-Flash",
      "applicationCategory": "WebApplication",
      "description": "HP制作を格安で始めたい方向け。6つの質問に答えるだけで、AIが文章とデザインを作成する1ページホームページ制作サービス。初期3,980円（税込）+ 月額480円（税込・初月無料）。",
      "url": "https://oneflash.bantex.jp",
      "operatingSystem": "Web",
      "keywords": "HP制作 格安, ホームページ 激安, ホームページ制作 格安, 安いホームページ制作, AIホームページ制作",
      "offers": offerJsonLd,
      "provider": providerJsonLd,
      "featureList": [
        "AIによるホームページ自動生成",
        "6つの質問から文章とデザインを作成",
        "イメージ画像を使った1ページ制作",
        "プレビュー確認後の決済",
        "サーバー・SSL込み",
        "月2回の修正込み",
      ],
    },
    {
      "@type": "Service",
      "@id": "https://oneflash.bantex.jp/#cheap-homepage-service",
      "name": "HP制作 格安3,980円 OnePage-Flash",
      "serviceType": "格安ホームページ制作",
      "description": "ホームページ制作を激安価格で試したい小規模事業者向けの、1ページ構成のAIホームページ制作サービスです。",
      "areaServed": "JP",
      "provider": providerJsonLd,
      "offers": offerJsonLd,
    },
    {
      "@type": "FAQPage",
      "@id": "https://oneflash.bantex.jp/#faq",
      "mainEntity": [
        {
          "@type": "Question",
          "name": "HP制作を格安で依頼するといくらですか？",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "OnePage-Flashは初期制作費3,980円（税込）と月額480円（税込・初月無料）で、AIが作るイメージ画像を利用できる1ページのホームページ制作を提供します。"
          }
        },
        {
          "@type": "Question",
          "name": "ホームページの仕上がりを見てから購入できますか？",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "はい。6つの質問に答えると無料でプレビューを作成し、内容を確認してから決済へ進めます。"
          }
        },
        {
          "@type": "Question",
          "name": "格安ホームページ制作の対象範囲は何ですか？",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "1ページ構成で、発行URLで公開します。イメージ画像を使えます。独自ドメインや複数の下層ページは対象外です。"
          }
        },
        {
          "@type": "Question",
          "name": "スマホだけでもホームページを作れますか？",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "はい。屋号、サービス内容、強み、連絡先などをスマホから入力すると、AIが文章とデザインを組み立てます。"
          }
        }
      ]
    },
  ],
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
    <main className="opf-landing">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <UtmCapture trackPageView />
  <header className="top">
    <div className="shell top-inner">
      <a className="brand" href="#home" aria-label="OnePage-Flash ホーム">
        <b aria-hidden="true">ϟ</b><span>OnePage<span className="brand-flash">-Flash</span></span>
      </a>
      <nav aria-label="メニュー">
        <a href="#samples">完成見本</a><a href="#flow">作り方</a><a href="#pricing">料金</a>
      </nav>
      <a className="action compact" href="/create" onClick={handleCtaClick}>無料で試す <span aria-hidden="true">↗</span></a>
    </div>
  </header>

    <section className="hero" id="home" data-section="hero">
      <div className="shell hero-grid">
        <div className="hero-copy">
          <p className="kicker"><i aria-hidden="true"></i> お店・個人事業のホームページ制作</p>
          <h1><span className="keep">お店のHPを、</span><span className="keep">見てから公開。</span></h1>
          <p className="hero-lead">6つの質問から、AIが<span className="keep">文章とデザイン</span>を作成。 <span className="keep">仕上がりは無料で確認できます。</span></p>
          <div className="hero-price">
            <div><span>初期制作費</span><strong className="keep">3,980<small>円</small></strong></div>
            <div><span>月額・初月無料</span><strong className="keep">480<small>円</small></strong></div>
            <small>税込</small>
          </div>
          <div className="hero-actions">
            <a className="action primary" href="/create" onClick={handleCtaClick}>無料でプレビューを作る <span aria-hidden="true">↗</span></a>
            <a className="text-link" href="#samples">完成見本を見る <span aria-hidden="true">↓</span></a>
          </div>
          <p className="micro">お支払いは、仕上がりを確認してから。</p>
        </div>

        <figure className="art">
          <div className="art-label"><span><i aria-hidden="true"></i> 生成サイトの完成イメージ</span><span>PC・スマホ対応</span></div>
          <div className="art-stage">
            <div className="desktop-window">
              <div className="window-strip" aria-hidden="true"><span className="window-dots"></span><span>花屋 こより</span></div>
              <div className="mini-site">
                <div className="mini-logo">花屋 こより <span>季節の花を、暮らしに。</span></div>
                <div className="mini-hero">
                  <div className="mini-copy"><p><span className="sample-phrase">花のある</span><span className="sample-phrase">毎日を。</span></p><span>お問い合わせ</span></div>
                  <img src="/refresh/flower-480.webp" srcSet="/refresh/flower-480.webp 480w, /refresh/flower-940.webp 940w" sizes="(max-width: 900px) 45vw, 345px" width="940" height="627" alt="窓辺の花屋に置かれた季節の花束" fetchPriority="high" decoding="async" />
                </div>
                <div className="mini-services"><b>できること</b><span>季節の花束</span><span>贈りもの</span><span>店舗装花</span></div>
              </div>
            </div>
            <div className="phone-window" aria-hidden="true">
              <div className="phone-camera"></div>
              <div className="phone-logo">花屋 こより</div>
              <p><span className="sample-phrase">花のある</span><span className="sample-phrase">毎日を。</span></p>
              <span>お問い合わせ</span>
              <img src="/refresh/flower-480.webp" width="480" height="320" alt="" decoding="async" />
              <div className="phone-footer">季節の花束 · 贈りもの</div>
            </div>
          </div>
          <figcaption>花屋 こより <span>／ 小売店のデザイン見本</span></figcaption>
        </figure>
      </div>
    </section>

    <section className="section shell" id="samples" aria-labelledby="samples-title">
      <div className="section-head">
        <div><p className="eyebrow">完成見本</p><h2 id="samples-title">1ページで、お店の雰囲気まで。</h2></div>
        <p>写真の使い方と文字の見せ方を業種に合わせた例です。リンクから実際のページを開けます。</p>
      </div>
      <div className="samples">
        <a className="sample-card flower-card" href="/refresh/flower.html">
          <div className="sample-art">
            <div className="sample-type"><span>花屋 こより</span><strong>花のある<br />毎日を。</strong></div>
            <img src="/refresh/flower-480.webp" srcSet="/refresh/flower-480.webp 480w, /refresh/flower-940.webp 940w" sizes="(max-width: 690px) 53vw, 340px" width="940" height="627" loading="lazy" decoding="async" alt="花屋のデザインに使った花束" />
          </div>
          <div className="sample-caption"><span><small>小売店</small><b>花屋 こより</b></span><span className="sample-arrow" aria-hidden="true">↗</span></div>
        </a>
        <a className="sample-card cafe-card" href="/refresh/cafe.html">
          <div className="sample-art">
            <div className="sample-type"><span>喫茶 月窓</span><strong>コーヒーと、<br />ひと休み。</strong></div>
            <img src="/refresh/cafe-480.webp" srcSet="/refresh/cafe-480.webp 480w, /refresh/cafe-940.webp 940w" sizes="(max-width: 690px) 53vw, 340px" width="940" height="627" loading="lazy" decoding="async" alt="喫茶店のデザインに使ったコーヒーとトースト" />
          </div>
          <div className="sample-caption"><span><small>飲食店</small><b>喫茶 月窓</b></span><span className="sample-arrow" aria-hidden="true">↗</span></div>
        </a>
      </div>
      <div className="legacy-examples">
        <p>これまでの制作例</p>
        <div>
          {SAMPLES.map(({ slug, label }) => (
            <a key={slug} href={`https://sites.oneflash.net/s/${slug}`} target="_blank" rel="noopener noreferrer">{label} ↗</a>
          ))}
        </div>
      </div>
    </section>

    <section className="section flow" id="flow" aria-labelledby="flow-title">
      <div className="shell">
        <p className="eyebrow">公開までの流れ</p>
        <h2 id="flow-title">スマホから、3ステップ。</h2>
        <ol className="flow-list">
          <li><span>01</span><h3>6つの質問に答える</h3><p>屋号やサービス、連絡先などを入力します。</p></li>
          <li><span>02</span><h3>完成イメージを確認</h3><p>AIが作った文章とデザインを、PC・スマホ表示で確認できます。</p></li>
          <li><span>03</span><h3>決済して公開</h3><p>お支払い後、公開URLと修正用リンクをメールでお届けします。</p></li>
        </ol>
      </div>
    </section>

    <section className="section shell" id="pricing" aria-labelledby="pricing-title">
      <div className="price-panel">
        <div>
          <p className="eyebrow">料金</p>
          <h2 id="pricing-title">無料で試す。<br />気に入ったら公開。</h2>
          <p>発行されたURLで、スマホ対応の1ページを公開できます。</p>
        </div>
        <div>
          <div className="price-lines"><span>初期制作費</span><strong>3,980円<small> 税込</small></strong></div>
          <div className="price-lines"><span>月額・初月無料</span><strong>480円<small> 税込</small></strong></div>
          <p className="price-details">サーバー・SSL込み ／ 月2回の修正込み</p>
          <a className="action primary" href="/create" onClick={handleCtaClick}>無料でプレビューを作る <span aria-hidden="true">↗</span></a>
        </div>
      </div>
    </section>

    <section className="section shell questions" id="faq" aria-labelledby="faq-title">
      <h2 id="faq-title">よくある質問</h2>
      <div>
        <details><summary>試すだけなら料金はかかりますか？</summary><p>プレビューまで無料です。公開する場合に初期制作費がかかります。</p></details>
        <details><summary>どんなホームページが作れますか？</summary><p>お店の紹介、サービス、問い合わせ先をまとめた、スマホ対応の1ページです。業種に合う装飾用のイメージ画像を添えて作成できます。</p></details>
        <details><summary>公開後に内容を直せますか？</summary><p>公開通知メールの修正用リンクから、月2回まで修正できます。</p></details>
      </div>
    </section>

  <footer className="footer">
    <div className="shell footer-inner">
      <a className="brand" href="#home"><b aria-hidden="true">ϟ</b><span>OnePage<span className="brand-flash">-Flash</span></span></a>
      <div><a href="/edit">購入済サイトの修正 ↗</a><a href="https://lin.ee/5b8JT4C">LINE相談 ↗</a><a href="/legal/terms">利用規約</a><a href="/legal/privacy">プライバシーポリシー</a><a href="/legal/tokushoho">特定商取引法に基づく表記</a><span>© 株式会社バンテックス</span></div>
    </div>
  </footer>

    </main>
  );
}
