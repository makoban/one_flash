import type { Metadata } from "next";
import { CURRENCY, INITIAL_FEE, MONTHLY_FEE, TRIAL_DAYS, initialPrice, monthlyPrice } from "./oneflash-offer";

export const ORIGIN = "https://oneflash.bantex.jp";
export const BRAND = "OnePage-Flash";
export const OPERATOR = "株式会社バンテックス";

interface SocialImage {
  url: string;
  width: number;
  height: number;
  alt: string;
}

export function publicPageMetadata(path: string, title: string, description: string, image: SocialImage): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: { index: true, follow: true, "max-image-preview": "large" },
    openGraph: {
      type: "website",
      url: path,
      title,
      description,
      images: [image],
      siteName: BRAND,
      locale: "ja_JP",
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export const homeTitle = `お店の格安ホームページ制作｜初期${initialPrice}・無料プレビュー｜${BRAND}`;
export const homeDescription = `お店や個人事業のホームページを1ページで。6つの質問から文章とイメージ画像を用意します。プレビュー無料。公開は初期${initialPrice}、月額${monthlyPrice}（税込・最初の${TRIAL_DAYS}日間は月額無料）。内容を確認してカード決済すると自動公開できます。`;
export const homeMetadata = publicPageMetadata("/", homeTitle, homeDescription, {
  url: "/refresh/hero-impact-og.jpg",
  width: 1200,
  height: 675,
  alt: "OnePage-Flashのチラシと花店「花と枝 こより」のホームページ制作例",
});

const organizationId = `${ORIGIN}/#organization`;

export const homeStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": organizationId,
      name: OPERATOR,
      url: "https://bantex.jp/",
    },
    {
      "@type": "WebSite",
      "@id": `${ORIGIN}/#website`,
      name: BRAND,
      url: `${ORIGIN}/`,
      inLanguage: "ja",
      publisher: { "@id": organizationId },
    },
    {
      "@type": "Service",
      "@id": `${ORIGIN}/#service`,
      name: BRAND,
      url: `${ORIGIN}/`,
      description: homeDescription,
      serviceType: "店舗・個人事業向けの1ページホームページ制作・公開",
      provider: { "@id": organizationId },
      areaServed: "JP",
      offers: {
        "@type": "Offer",
        url: `${ORIGIN}/#pricing`,
        description: `プレビュー無料。公開には初期制作費と月額利用契約が必要です。月額料金の無料期間は${TRIAL_DAYS}日間です。`,
        priceSpecification: [
          {
            "@type": "UnitPriceSpecification",
            name: "初期制作費（公開時に一度）",
            price: INITIAL_FEE,
            priceCurrency: CURRENCY.toUpperCase(),
            valueAddedTaxIncluded: true,
          },
          {
            "@type": "UnitPriceSpecification",
            name: `月額利用料（${TRIAL_DAYS}日間の無料期間後）`,
            price: MONTHLY_FEE,
            priceCurrency: CURRENCY.toUpperCase(),
            valueAddedTaxIncluded: true,
            referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "MON" },
          },
        ],
      },
    },
  ],
};
