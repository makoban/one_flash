import type { Metadata } from "next";
import Link from "next/link";
import UtmCapture from "@/components/UtmCapture";
import { industryGuides, industrySlugs } from "@/lib/industry-guides";
import { BRAND, OPERATOR } from "@/lib/seo";
import { PreviewLink } from "./examples/[industry]/PreviewLink";
import "./landing.css";

export const metadata: Metadata = { title: `ページが見つかりません｜${BRAND}` };

/** 存在しないURLの案内。訪問数に混ざらないよう、ここでは page_view を送らない */
export default function NotFound() {
  return (
    <div className="opf-landing opf-missing">
      <UtmCapture />
      <header className="opf-header">
        <div className="opf-shell opf-nav">
          <Link className="opf-logo" href="/" aria-label="OnePage-Flash トップ"><span className="opf-mark" aria-hidden="true"><i></i><i></i></span>{BRAND}</Link>
          <PreviewLink className="opf-btn opf-nav-btn">無料で試す <span aria-hidden="true">↗</span></PreviewLink>
        </div>
      </header>

      <main className="opf-shell opf-guide">
        <div className="opf-guide-intro">
          <div>
            <h1><span className="opf-keep">ページが</span><span className="opf-keep">見つかりません</span></h1>
            <p>URLに誤りがあるか、ページがなくなった可能性があります。トップページから、作例や料金をご覧いただけます。</p>
            <Link className="opf-btn" href="/">トップページを開く <span aria-hidden="true">↗</span></Link>
          </div>
        </div>

        <section className="opf-guide-next">
          <div>
            <h2><span className="opf-keep">お店のページを</span><span className="opf-keep">無料で試す</span></h2>
            <p>6つの質問に答えると、文章とイメージ画像が入ったプレビューを確認できます。</p>
          </div>
          <div className="opf-guide-actions">
            <PreviewLink className="opf-btn opf-primary">無料でプレビューを作る <span aria-hidden="true">↗</span></PreviewLink>
            <Link href="/#pricing">料金と公開の流れを見る</Link>
          </div>
        </section>

        <nav className="opf-guide-more" aria-label="業種別のホームページ制作例">
          {industrySlugs.map((slug) => (
            <a className="opf-guide-link" key={slug} href={`/examples/${slug}`}>{industryGuides[slug].label}の制作例 <span aria-hidden="true">↗</span></a>
          ))}
        </nav>
      </main>

      <footer className="opf-footer">
        <div className="opf-shell">
          <Link className="opf-logo" href="/">{BRAND}</Link>
          <nav aria-label="サイト情報"><a href="/manage">ご契約の管理</a><a href="/legal/terms">利用規約</a><a href="/legal/privacy">プライバシーポリシー</a><a href="/legal/tokushoho">特定商取引法に基づく表記</a></nav>
          <small>{OPERATOR}</small>
        </div>
      </footer>
    </div>
  );
}
