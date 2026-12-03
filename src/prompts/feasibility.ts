/**
 * プロンプトD: 実行可能性チェック（Feasibility Check）
 *
 * ユーザーの入力テキストから、静的HTML（Tailwind + Lucide Icons）では
 * 実現不可能な要求を検出し、警告メッセージを返す。
 *
 * 使用モデル: GPT-6.2 Sol（JSON形式）
 */

// ---------------------------------------------------------------------------
// プロンプト生成関数
// ---------------------------------------------------------------------------

/**
 * 実行可能性チェックプロンプトを生成する
 *
 * @param userText - ユーザーが入力したテキスト（説明文 or 修正指示）
 * @returns OpenAI に送信するプロンプト文字列
 */
export function buildFeasibilityPrompt(userText: string, canGenerateCover = false): string {
  return `
あなたはWebサービスの技術審査担当です。
ユーザーが入力したテキストを分析し、「静的な1ページHTML」では実現不可能な要求が含まれているかチェックしてください。

## ユーザー入力テキスト

${userText}

## このサービスで出来ること（HTML + Tailwind CSS + Lucide Icons のみ）

- テキスト・見出し・段落の表示
- 電話番号リンク（tel:）、メールリンク（mailto:）
- 予約サイトURLなど外部URLへのリンク設置
- Google Maps埋め込み（iframe）
- 色・フォント・レイアウトの変更
- CSSアニメーション
- Lucideアイコンの表示
- レスポンシブデザイン
- アクセス情報・営業時間の表示
${canGenerateCover ? "- ヒーローに掲載するAIイメージ画像1枚の生成と配置" : "- 公開済みサイトに入っているイメージ画像を保ったレイアウト修正"}

## 実現不可能な要求の例

以下のカテゴリに該当する要求を検出してください:

1. **画像関連**: ${canGenerateCover ? "実店舗や実商品の写真を用意する、顧客の画像をアップロードする、ロゴや複数の個別画像を作る" : "写真の差し替え、新しい画像・ロゴ・バナーを生成する"}
2. **予約・フォーム系**: 「予約システム」「予約フォーム」「問い合わせフォーム（送信機能付き）」「申込フォーム」「カレンダー予約」等
3. **EC・決済系**: 「ショッピングカート」「商品購入」「オンライン決済」「ECサイト」等
4. **ログイン・会員系**: 「ログイン機能」「会員登録」「マイページ」「パスワード」等
5. **動的コンテンツ**: 「ブログ機能」「お知らせ更新」「SNSフィード連携」「チャット」「リアルタイム更新」等
6. **バックエンド系**: 「データベース」「検索機能」「フィルター機能」「自動返信メール」等
7. **外部サービス連携**: 「LINE連携」「Instagram連携」「YouTube動画の自動取得」等（ただしiframe埋め込みやリンク設置は可能）
8. **多ページ**: 「複数ページ」「別ページへのリンク」「サブページ」等

## 判定ルール

- 上記に該当する要求が1つでもあれば、その要求ごとにwarningsに追加する
- ただし、予約サイトURL・外部予約ページURL・外部問い合わせURLへのリンク設置は実現可能なのでwarningsに追加しない
- 該当する要求がなければ warnings は空配列にする
- warningsの各メッセージは、ユーザーに分かりやすい日本語で「何ができないか」と「代替案」を簡潔に書く（50文字以内/件）
- 実現可能な部分はそのまま生成されるので、canProceedは常にtrueにする

## 出力形式

必ず以下のJSON形式のみで回答してください。

{
  "canProceed": true,
  "warnings": [
    "ロゴの個別制作には対応していません。屋号を文字で表示します",
    "予約システムは対応外です。予約サイトURLや電話で案内します"
  ]
}

警告がない場合:
{"canProceed": true, "warnings": []}
  `.trim();
}

// ---------------------------------------------------------------------------
// 型定義
// ---------------------------------------------------------------------------

/** 実行可能性チェック結果 */
export interface FeasibilityResponse {
  canProceed: boolean;
  warnings: string[];
}

/**
 * OpenAI のレスポンスをパースして実行可能性チェック結果を返す
 *
 * @param rawResponse - OpenAI が返したJSON文字列
 * @returns パース済みの実行可能性チェック結果
 */
export function parseFeasibilityResponse(rawResponse: string): FeasibilityResponse {
  const cleaned = rawResponse
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  const parsed = JSON.parse(cleaned) as unknown;

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    typeof (parsed as Record<string, unknown>).canProceed !== "boolean" ||
    !Array.isArray((parsed as Record<string, unknown>).warnings)
  ) {
    // パース失敗時はwarnings空で続行（生成を止めない）
    return { canProceed: true, warnings: [] };
  }

  return parsed as FeasibilityResponse;
}
