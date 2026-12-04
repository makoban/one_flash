import { industryGuides, industrySlugs } from "@/lib/industry-guides";
import { TRIAL_DAYS, initialPrice, monthlyPrice } from "@/lib/oneflash-offer";
import { BRAND, OPERATOR, ORIGIN } from "@/lib/seo";

export const dynamic = "force-static";

export function GET() {
  const examples = industrySlugs.map((slug) => (
    `- [${industryGuides[slug].title}](${ORIGIN}/examples/${slug}): 掲載する内容、入力例、架空の事業の完成ページ。`
  )).join("\n");
  const content = `# ${BRAND}

> お店や個人事業向けの1ページホームページ制作サービス。運営は${OPERATOR}です。

## 制作と公開

- 6つの質問に答えると、入力内容をもとに文章、構成、AIによるイメージ画像を用意します。メニュー、価格、営業時間、対応地域、予約リンク、電話番号などを掲載できます。
- プレビューは無料です。仕上がりを確認して公開を申し込むと、Stripeのカード決済後に専用URLで自動公開します。公開URLは完了画面とメールで通知されます。
- 公開時の初期制作費は${initialPrice}、月額利用料は${monthlyPrice}です。いずれも税込です。公開には月額利用契約が必要で、月額利用料の最初の${TRIAL_DAYS}日間は無料です。

## 業種別の作例

${examples}

## 公式情報

- [サービス概要・料金](${ORIGIN}/)
- [無料プレビューを作る](${ORIGIN}/create)
- [支払い方法の変更・解約](${ORIGIN}/manage)
- [特定商取引法に基づく表記](${ORIGIN}/legal/tokushoho)
- [${OPERATOR}](https://bantex.jp/)
`;
  return new Response(content, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
