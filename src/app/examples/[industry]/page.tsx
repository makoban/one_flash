/* eslint-disable @next/next/no-img-element -- the example photographs have purpose-built sizes */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import StructuredData from "@/components/StructuredData";
import UtmCapture from "@/components/UtmCapture";
import { industryGuides, industrySlugs, type IndustrySlug } from "@/lib/industry-guides";
import { TRIAL_DAYS, initialPrice, monthlyPrice } from "@/lib/oneflash-offer";
import { BRAND, OPERATOR, ORIGIN, publicPageMetadata } from "@/lib/seo";
import { phraseHtml } from "@/lib/site-content";
import { SITE_EXAMPLES } from "@/lib/site-examples";
import { PreviewLink } from "./PreviewLink";
import "../../landing.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return industrySlugs.map((industry) => ({ industry }));
}

type Props = { params: Promise<{ industry: string }> };

async function getIndustry({ params }: Props): Promise<IndustrySlug> {
  const { industry } = await params;
  const slug = industrySlugs.find((candidate) => candidate === industry);
  if (!slug) notFound();
  return slug;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const slug = await getIndustry(props);
  const guide = industryGuides[slug];
  return publicPageMetadata(
    `/examples/${slug}`,
    `${guide.searchTitle ?? guide.title}｜${BRAND}`,
    guide.searchDescription ?? guide.introduction,
    {
      url: `/refresh/${slug}-studio-1200.webp`,
      width: 1200,
      height: 800,
      alt: SITE_EXAMPLES[slug].photoAlt,
    },
  );
}

function GuideText({ text }: { text: string }) {
  return <span dangerouslySetInnerHTML={{ __html: phraseHtml(text, 14) }} />;
}

export default async function IndustryExample(props: Props) {
  const slug = await getIndustry(props);
  const guide = industryGuides[slug];
  const example = SITE_EXAMPLES[slug];
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: BRAND, item: `${ORIGIN}/` },
      { "@type": "ListItem", position: 2, name: guide.title, item: `${ORIGIN}/examples/${slug}` },
    ],
  };

  return (
    <div className="opf-landing">
      <StructuredData data={breadcrumb} />
      <UtmCapture trackPageView />
      <header className="opf-header">
        <div className="opf-shell opf-nav">
          <Link className="opf-logo" href="/" aria-label="OnePage-Flash トップ"><span className="opf-mark" aria-hidden="true"><i></i><i></i></span>{BRAND}</Link>
          <PreviewLink className="opf-btn opf-nav-btn">無料で試す <span aria-hidden="true">↗</span></PreviewLink>
        </div>
      </header>

      <main className="opf-shell opf-guide">
        <nav className="opf-guide-breadcrumb" aria-label="パンくずリスト">
          <Link href="/">{BRAND}</Link><span aria-hidden="true">／</span><span aria-current="page">{guide.title}</span>
        </nav>

        <div className="opf-guide-intro">
          <div>
            <h1>{guide.title.split(/(?<=・)/u).map((part) => <GuideText key={part} text={part} />)}</h1>
            <p><GuideText text={guide.introduction} /></p>
            <a className="opf-btn" href={`/refresh/${slug}.html`}>完成ページを見る <span aria-hidden="true">↗</span></a>
          </div>
          <figure>
            <img
              src={`/refresh/${slug}-studio-480.webp`}
              srcSet={`/refresh/${slug}-studio-480.webp 480w, /refresh/${slug}-studio-1200.webp 1200w`}
              sizes="(max-width: 699px) calc(100vw - 32px), (max-width: 1350px) 42vw, 550px"
              width="1200"
              height="800"
              alt={example.photoAlt}
              fetchPriority="high"
            />
            <figcaption>架空の事業「{example.name}」の作例・AI生成のイメージ画像</figcaption>
          </figure>
        </div>

        <div className="opf-guide-body">
          <section>
            <h2>ホームページに載せたい情報</h2>
            <dl className="opf-guide-checklist">
              {guide.checklist.map(({ title, detail }) => (
                <div key={title}><dt>{title}</dt><dd><GuideText text={detail} /></dd></div>
              ))}
            </dl>
          </section>

          <section className="opf-guide-sample">
            <h2>フォームに書く内容の例</h2>
            <ul>{guide.sampleInput.map((line) => <li key={line}><GuideText text={line} /></li>)}</ul>
            <p><GuideText text={guide.result} /></p>
            <a className="opf-guide-link" href={`/refresh/${slug}.html`}>「{example.name}」のホームページを見る <span aria-hidden="true">↗</span></a>
          </section>

          {guide.caseStudy && (
            <section>
              <h2>{guide.caseStudy.title}</h2>
              <p><GuideText text={guide.caseStudy.introduction} /></p>
              <dl className="opf-guide-checklist">
                {guide.caseStudy.points.map(({ title, detail }) => (
                  <div key={title}><dt>{title}</dt><dd><GuideText text={detail} /></dd></div>
                ))}
              </dl>
              <div className="opf-guide-sample opf-guide-case">
                <h3>記入例（架空の工事）</h3>
                <ul>{guide.caseStudy.sample.map((line) => <li key={line}><GuideText text={line} /></li>)}</ul>
                <p><GuideText text={guide.caseStudy.note} /></p>
                <PreviewLink className="opf-guide-link">無料プレビューで試す <span aria-hidden="true">↗</span></PreviewLink>
              </div>
            </section>
          )}

          <section>
            <h2>公開したページをお客さまに届ける</h2>
            <p><GuideText text={guide.afterPublish} /></p>
          </section>
        </div>

        <section className="opf-guide-next">
          <div>
            <h2>自分のお店のページを試す</h2>
            <p>6つの質問に答えると、文章とイメージ画像が入ったプレビューを無料で確認できます。公開は<span className="opf-keep">初期{initialPrice}・月額{monthlyPrice}</span>（税込）。月額利用料は最初の{TRIAL_DAYS}日間が無料です。</p>
          </div>
          <div className="opf-guide-actions">
            <PreviewLink className="opf-btn opf-primary">無料でプレビューを作る <span aria-hidden="true">↗</span></PreviewLink>
            <Link href="/#pricing">料金と公開の流れを見る</Link>
          </div>
        </section>

        <nav className="opf-guide-more" aria-label="ほかの業種のホームページ制作例">
          {industrySlugs.filter((item) => item !== slug).map((item) => (
            <a className="opf-guide-link" key={item} href={`/examples/${item}`}>{industryGuides[item].title} <span aria-hidden="true">↗</span></a>
          ))}
        </nav>
      </main>

      <footer className="opf-footer">
        <div className="opf-shell">
          <Link className="opf-logo" href="/">{BRAND}</Link>
          <nav aria-label="サイト情報"><a href="/legal/terms">利用規約</a><a href="/legal/privacy">プライバシーポリシー</a><a href="/legal/tokushoho">特定商取引法に基づく表記</a></nav>
          <small>{OPERATOR}</small>
        </div>
      </footer>
    </div>
  );
}
