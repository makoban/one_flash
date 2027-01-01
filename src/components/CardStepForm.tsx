/**
 * CardStepForm コンポーネント
 *
 * 6問のチャット風カードUIフォーム。
 * 1問ずつカード形式でフェードインアニメーションとともに表示する。
 *
 * 質問構成:
 *   Q1: 屋号・事業名 (siteName)
 *   Q2: キャッチコピー (catchphrase)
 *   Q3: 伝えたいこと (description)
 *   Q4: 問い合わせ先 (contactInfo)
 *   Q5: サイトの雰囲気 (colorTheme)
 *   Q6: メールアドレス (公開用のサブドメインは自動設定)
 */

"use client";

import { useState, useEffect, useRef } from "react";
import { SITE_THEMES } from "@/lib/site-themes";
import type { SiteFormData } from "@/lib/site-form";
import { reachableStep, readFormDraft, saveFormDraft } from "@/lib/form-draft";
import { trackEvent } from "@/lib/utm";

// ---------------------------------------------------------------------------
// 定数
// ---------------------------------------------------------------------------

const TOTAL_STEPS = 6;

const COLOR_THEMES: Array<{
  value: SiteFormData["colorTheme"];
  label: string;
  description: string;
  recommend: string;
}> = [
  { value: "clean-light", label: "クリーンライト", description: "白基調の清潔感あるデザイン", recommend: "クリニック・薬局・歯科・整体院" },
  { value: "royal-navy", label: "ロイヤルネイビー", description: "紺×ゴールドの格式高いデザイン", recommend: "病院・弁護士・税理士・コンサル" },
  { value: "bloom-pink", label: "ブルームピンク", description: "華やかで目を引くグラデーション", recommend: "ネイルサロン・エステ・フラワーショップ" },
  { value: "soft-blossom", label: "ソフトブロッサム", description: "やさしいピンクのナチュラルデザイン", recommend: "美容室・リラクゼーション・ヨガ教室" },
  { value: "sunset-cafe", label: "サンセットカフェ", description: "温かみのあるオレンジ系グラデーション", recommend: "カフェ・ベーカリー・雑貨屋・パン教室" },
  { value: "dark-dining", label: "ダークダイニング", description: "高級感のあるダーク×ゴールド", recommend: "レストラン・バー・寿司屋・焼肉店" },
  { value: "trust-blue", label: "トラストブルー", description: "知性と信頼を伝えるストライプ装飾", recommend: "弁護士・司法書士・会計事務所" },
  { value: "modern-minimal", label: "モダンミニマル", description: "無駄のないシャープな白基調デザイン", recommend: "税理士・行政書士・社労士・FP" },
  { value: "pop-school", label: "ポップスクール", description: "楽しさが伝わるカラフルデザイン", recommend: "英会話教室・学習塾・ピアノ教室・ダンス教室" },
  { value: "blueprint", label: "ブループリント", description: "設計図モチーフの堅実なデザイン", recommend: "工務店・リフォーム・建築設計・不動産" },
  { value: "free-wave", label: "フリーウェーブ", description: "自由で個性的なウェーブデザイン", recommend: "デザイナー・フリーランス・写真家・ハンドメイド" },
  { value: "executive", label: "エグゼクティブ", description: "洗練されたプレミアムデザイン", recommend: "コンサルタント・経営者・士業全般・IT企業" },
];

type StepGuide = {
  title: string;
  body: string;
};

const STEP_GUIDES: Record<number, StepGuide> = {
  1: {
    title: "まずは屋号からで大丈夫です",
    body: "まだ文章が固まっていなくても、無料プレビューで完成イメージを確認できます。",
  },
  2: {
    title: "お店の特徴をひとことで",
    body: "ここに入力したキャッチコピーを、ホームページの見出しに使います。",
  },
  3: {
    title: "思いつく内容をそのまま書いてください",
    body: "長くても箇条書きでも大丈夫です。AIが見やすい1ページに整理します。",
  },
  4: {
    title: "予約や問い合わせ先をまとめます",
    body: "電話、メール、SNS、予約URLなど、載せたい連絡先を自由に入れてください。",
  },
  5: {
    title: "雰囲気を選ぶだけで見た目が変わります",
    body: "業種に近いものを選べば、色や空気感をAIが合わせて作成します。",
  },
  6: {
    title: "ここまで無料でプレビュー作成できます",
    body: "完成URLと修正リンクを送るため、受け取れるメールアドレスを入力してください。",
  },
};

/** サブドメインを自動生成する（ランダム8文字） */
function generateSubdomain(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < 8; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return `site-${result}`;
}

// ---------------------------------------------------------------------------
// 型定義
// ---------------------------------------------------------------------------

interface CardStepFormProps {
  onSubmit: (formData: SiteFormData) => Promise<void>;
  isSubmitting: boolean;
  onFirstInteraction?: () => void;
  isAdmin?: boolean;
  initialData?: SiteFormData | null;
  /** 生成前の確認で断られた理由 */
  rejection?: string | null;
}

type FormErrors = Partial<Record<keyof SiteFormData, string>>;

// 生成前の確認の対象。屋号と問い合わせ先は、ここで初めて確認される
const REVIEWED_ANSWERS = [
  { step: 1, label: "屋号・事業名" },
  { step: 2, label: "キャッチコピー" },
  { step: 3, label: "伝えたいこと" },
  { step: 4, label: "問い合わせ先" },
];

// 1項目の文字数の上限（生成APIと同じ）
const MAX_ANSWER_LENGTH = 8000;

// ---------------------------------------------------------------------------
// フォームの初期値
// ---------------------------------------------------------------------------

const INITIAL_FORM_DATA: SiteFormData = {
  siteName: "",
  catchphrase: "",
  description: "",
  contactInfo: "",
  colorTheme: "clean-light",
  email: "",
  subdomain: "",
};

function getInitialFormData(initialData?: SiteFormData | null): SiteFormData {
  return { ...INITIAL_FORM_DATA, ...(initialData ?? {}) };
}

// ---------------------------------------------------------------------------
// メインコンポーネント
// ---------------------------------------------------------------------------

export default function CardStepForm({
  onSubmit,
  isSubmitting,
  onFirstInteraction,
  isAdmin = false,
  initialData = null,
  rejection = null,
}: CardStepFormProps) {
  const totalSteps = isAdmin ? 5 : TOTAL_STEPS;
  // 途中まで答えた内容。管理者モードは別のお客さまの入力が混ざらないよう、残さない
  const [draft, setDraft] = useState(() =>
    isAdmin || initialData ? null : readFormDraft(INITIAL_FORM_DATA, Object.keys(SITE_THEMES), totalSteps)
  );
  const [startedOver, setStartedOver] = useState(false);
  const [currentStep, setCurrentStep] = useState(() => (initialData ? totalSteps : draft?.step ?? 1));
  const [formData, setFormData] = useState<SiteFormData>(() => getInitialFormData(initialData ?? draft?.formData));
  const [errors, setErrors] = useState<FormErrors>({});
  const [moderating, setModerating] = useState(false);
  const [moderationError, setModerationError] = useState<string | null>(null);

  const firstInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  // 生成に失敗して戻ったときは、上の案内が隠れないよう、最初だけ入力欄へ移動しない
  const keepNoticeInView = useRef(Boolean(initialData));

  // ステップ変更時にフォーカスをリセット
  useEffect(() => {
    if (keepNoticeInView.current) {
      keepNoticeInView.current = false;
      return;
    }
    // 少し遅延させてDOMが更新された後にフォーカス
    const timer = setTimeout(() => {
      firstInputRef.current?.focus();
      // 断られた理由が上に出ている間は入力欄が下へずれるため、全体が見える位置まで動かす
      if (rejection) firstInputRef.current?.scrollIntoView({ block: "nearest" });
    }, 80);
    return () => clearTimeout(timer);
  }, [currentStep, rejection]);

  // 入力と移動のたびに残す
  useEffect(() => {
    if (!isAdmin) saveFormDraft({ step: currentStep, formData });
  }, [isAdmin, currentStep, formData]);

  // --- 残っていた入力を空にする / 元に戻す ---
  function handleStartOver(): void {
    if (!draft) return;
    setErrors({});
    setModerationError(null);
    if (startedOver) {
      setFormData(draft.formData);
      setCurrentStep(draft.step);
    } else {
      setDraft({ step: currentStep, formData });
      setFormData(INITIAL_FORM_DATA);
      setCurrentStep(1);
    }
    setStartedOver(!startedOver);
  }

  // --- フォームフィールド更新 ---
  const [interacted, setInteracted] = useState(false);
  function handleChange(field: keyof SiteFormData, value: string): void {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setModerationError(null);
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (!interacted) {
      setInteracted(true);
      onFirstInteraction?.();
    }
  }

  // --- バリデーション（ステップ別） ---
  function validateCurrentStep(): boolean {
    const newErrors: FormErrors = {};

    switch (currentStep) {
      case 1:
        if (!formData.siteName.trim()) {
          newErrors.siteName = "屋号・事業名を入力してください";
        } else if (formData.siteName.length > 100) {
          newErrors.siteName = "100文字以内で入力してください";
        }
        break;

      case 2:
        if (!formData.catchphrase.trim()) {
          newErrors.catchphrase = "キャッチコピーを入力してください";
        } else if (formData.catchphrase.length > 200) {
          newErrors.catchphrase = "200文字以内で入力してください";
        }
        break;

      case 3:
        if (!formData.description.trim()) {
          newErrors.description = "内容を入力してください";
        } else if (formData.description.length > MAX_ANSWER_LENGTH) {
          newErrors.description = `${MAX_ANSWER_LENGTH}文字以内で入力してください（現在${formData.description.length}文字）`;
        }
        break;

      case 4:
        if (!formData.contactInfo.trim()) {
          newErrors.contactInfo = "連絡先を入力してください";
        } else if (formData.contactInfo.length > MAX_ANSWER_LENGTH) {
          newErrors.contactInfo = `${MAX_ANSWER_LENGTH}文字以内で入力してください（現在${formData.contactInfo.length}文字）`;
        }
        break;

      case 5:
        // colorTheme はデフォルト値があるため、バリデーション不要
        break;

      case 6:
        if (!formData.email.trim()) {
          newErrors.email = "メールアドレスを入力してください";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
          newErrors.email = "有効なメールアドレスを入力してください";
        }
        break;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleNext(): Promise<void> {
    if (!validateCurrentStep()) return;

    // Q2（キャッチコピー）・Q3（説明文）で都度モデレーションチェック
    const moderationTargets: Record<number, { field: string; text: string }> = {
      2: { field: "キャッチコピー", text: formData.catchphrase },
      3: { field: "サービス内容・説明", text: formData.description },
    };

    const target = moderationTargets[currentStep];
    if (target) {
      setModerating(true);
      setModerationError(null);
      try {
        const res = await fetch("/api/moderate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: target.text, field: target.field }),
        });
        const data = (await res.json()) as { isSafe: boolean; reason: string };
        if (!data.isSafe) {
          setModerationError(data.reason);
          setModerating(false);
          return;
        }
      } catch {
        // API失敗時は通過させる
      }
      setModerating(false);
    }

    const nextStep = Math.min(currentStep + 1, totalSteps);
    setCurrentStep(nextStep);
    // ステップ到達を記録（Q2以降のみ。Q1到達はform_startで記録済み）
    trackEvent("form_step", { step: String(nextStep) });
  }

  function handleBack(): void {
    setErrors({});
    setModerationError(null);
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  }

  // --- 確認で断られた項目へ直接進む ---
  function handleFix(step: number): void {
    const target = reachableStep(step, formData, totalSteps);
    setErrors({});
    setModerationError(null);
    setCurrentStep(target);
    if (target === currentStep) firstInputRef.current?.focus();
  }

  async function handleSubmit(): Promise<void> {
    if (!validateCurrentStep()) return;
    // サブドメインは自動生成
    const submitData = { ...formData, subdomain: generateSubdomain() };
    await onSubmit(submitData);
  }

  const progressPercent = Math.round((currentStep / totalSteps) * 100);
  const remainingAfterAnswer = Math.max(totalSteps - currentStep, 0);
  const remainingLabel =
    remainingAfterAnswer > 0
      ? `これに答えたらあと${remainingAfterAnswer}問`
      : "これで無料プレビュー作成へ";

  return (
    <div className="w-full max-w-2xl mx-auto">
      {rejection && (
        <div role="alert" className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
          <p className="text-sm text-red-700">{rejection}</p>
          <p className="mt-2 text-xs leading-relaxed text-red-700">
            入力内容は残っています。該当する項目を選んで直し、最後の「サイトを生成する」をもう一度押してください。
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {REVIEWED_ANSWERS.map(({ step, label }) => (
              <button
                key={step}
                type="button"
                onClick={() => handleFix(step)}
                disabled={isSubmitting || moderating}
                className="min-h-11 rounded-lg border border-red-300 bg-white px-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* プログレスバーエリア */}
      <div className="mb-6">
        <div className="flex justify-between items-center mb-2">
          <div>
            <span className="text-sm font-semibold text-[#365443]">
              ステップ {currentStep}/{totalSteps}
            </span>
            <span className="ml-2 inline-flex rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#365443] shadow-sm ring-1 ring-indigo-100">
              {remainingLabel}
            </span>
          </div>
          <span className="text-xs text-gray-400">{progressPercent}% 完了</span>
        </div>
        <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#526d50] rounded-full transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        {draft && currentStep === (startedOver ? 1 : draft.step) && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 text-xs text-[#4c5a53]">
            <p role="status">
              {startedOver ? "入力を空にしました。" : "前回の入力が残っています。続きから入力できます。"}
            </p>
            <button
              type="button"
              onClick={handleStartOver}
              disabled={isSubmitting || moderating}
              className="py-3 font-semibold text-[#365443] underline underline-offset-2 hover:text-[#21392f] disabled:opacity-50"
            >
              {startedOver ? "元に戻す" : "最初から入力する"}
            </button>
          </div>
        )}
      </div>

      {/* カード本体 */}
      <div
        key={currentStep}
        className="bg-white rounded-2xl shadow-lg border border-gray-100 p-6 sm:p-8"
        style={{
          animation: "fadeSlideIn 0.35s ease both",
        }}
      >
        {/* フェードインアニメーション定義（インラインで注入） */}
        <style>{`
          @keyframes fadeSlideIn {
            from { opacity: 0; transform: translateY(16px); }
            to   { opacity: 1; transform: translateY(0); }
          }
        `}</style>

        {/* 各ステップのコンテンツ */}
        {currentStep === 1 && (
          <StepSiteName
            guide={STEP_GUIDES[1]}
            value={formData.siteName}
            error={errors.siteName}
            onChange={(v) => handleChange("siteName", v)}
            inputRef={(el) => { firstInputRef.current = el; }}
          />
        )}
        {currentStep === 2 && (
          <StepCatchphrase
            guide={STEP_GUIDES[2]}
            value={formData.catchphrase}
            error={errors.catchphrase}
            onChange={(v) => handleChange("catchphrase", v)}
            inputRef={(el) => { firstInputRef.current = el; }}
          />
        )}
        {currentStep === 3 && (
          <StepDescription
            guide={STEP_GUIDES[3]}
            value={formData.description}
            error={errors.description}
            onChange={(v) => handleChange("description", v)}
            textareaRef={(el) => { firstInputRef.current = el; }}
          />
        )}
        {currentStep === 4 && (
          <StepContact
            guide={STEP_GUIDES[4]}
            value={formData.contactInfo}
            error={errors.contactInfo}
            onChange={(v) => handleChange("contactInfo", v)}
            textareaRef={(el) => { firstInputRef.current = el; }}
          />
        )}
        {currentStep === 5 && (
          <StepColorTheme
            guide={STEP_GUIDES[5]}
            value={formData.colorTheme}
            onChange={(v) => handleChange("colorTheme", v)}
          />
        )}
        {currentStep === 6 && !isAdmin && (
          <StepEmail
            guide={STEP_GUIDES[6]}
            email={formData.email}
            emailError={errors.email}
            onEmailChange={(v) => handleChange("email", v)}
            inputRef={(el) => { firstInputRef.current = el; }}
          />
        )}

        {/* モデレーションエラー */}
        {moderationError && (
          <div role="alert" className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-sm text-red-700">{moderationError}</p>
            <p className="text-xs text-red-500 mt-1">この欄の内容を直して、もう一度「次へ」を押してください。</p>
          </div>
        )}

        {/* ナビゲーションボタン */}
        <div className="mt-8 flex gap-3">
          {currentStep > 1 && (
            <button
              type="button"
              onClick={handleBack}
              disabled={isSubmitting || moderating}
              className="px-5 py-3 border border-gray-200 rounded-xl text-sm text-gray-600 font-medium hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              戻る
            </button>
          )}

          {currentStep < totalSteps ? (
            <button
              type="button"
              onClick={() => { void handleNext(); }}
              disabled={moderating}
              className="flex-1 py-3 px-6 bg-[#21392f] text-white rounded-xl font-semibold text-sm hover:bg-indigo-700 active:bg-indigo-800 transition-colors shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {moderating ? (
                <span className="flex items-center justify-center gap-2">
                  <SpinnerIcon />
                  内容を確認中...
                </span>
              ) : (
                "次へ"
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="flex-1 py-3 px-4 bg-[#21392f] text-white rounded-xl font-bold text-sm hover:bg-indigo-700 active:bg-indigo-800 transition-colors shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <span className="flex items-center justify-center gap-2">
                  <SpinnerIcon />
                  生成中...
                </span>
              ) : (
                "サイトを生成する"
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// 各質問の入力欄は、指で操作する端末では文字を16px（text-base）にする。
// iPhoneは16px未満の欄をタップすると画面を拡大するため。マウス操作では14pxのまま。

// ---------------------------------------------------------------------------
// Step 1: 屋号・事業名
// ---------------------------------------------------------------------------

interface StepSiteNameProps {
  guide: StepGuide;
  value: string;
  error?: string;
  onChange: (v: string) => void;
  inputRef: (el: HTMLInputElement | null) => void;
}

function StepSiteName({ guide, value, error, onChange, inputRef }: StepSiteNameProps) {
  return (
    <div>
      <GuidePanel guide={guide} />
      <QuestionLabel step={1} />
      <h2 className="text-lg font-bold text-gray-900 mt-1 mb-4 leading-snug">
        どんなお仕事をされていますか？<br />
        屋号や事業名があれば教えてください
      </h2>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="例: 山田太郎整体院"
        maxLength={100}
        className={`w-full px-4 py-3 rounded-xl border text-base pointer-fine:text-sm text-gray-900 bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
          error ? "border-red-400 bg-red-50" : "border-gray-200 focus:border-indigo-400"
        }`}
      />
      <div className="flex justify-between mt-1.5">
        {error ? (
          <p className="text-xs text-red-500">{error}</p>
        ) : (
          <span />
        )}
        <span className="text-xs text-gray-400 ml-auto">{value.length}/100</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 2: キャッチコピー
// ---------------------------------------------------------------------------

interface StepCatchphraseProps {
  guide: StepGuide;
  value: string;
  error?: string;
  onChange: (v: string) => void;
  inputRef: (el: HTMLInputElement | null) => void;
}

function StepCatchphrase({ guide, value, error, onChange, inputRef }: StepCatchphraseProps) {
  return (
    <div>
      <GuidePanel guide={guide} />
      <QuestionLabel step={2} />
      <h2 className="text-lg font-bold text-gray-900 mt-1 mb-4 leading-snug">
        あなたのサービスの一番の強みを<br />
        一言で表すと？
      </h2>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="例: 10年以上の実績。つらい痛みを根本から改善します"
        maxLength={200}
        className={`w-full px-4 py-3 rounded-xl border text-base pointer-fine:text-sm text-gray-900 bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
          error ? "border-red-400 bg-red-50" : "border-gray-200 focus:border-indigo-400"
        }`}
      />
      <div className="flex justify-between mt-1.5">
        {error ? (
          <p className="text-xs text-red-500">{error}</p>
        ) : (
          <span />
        )}
        <span className="text-xs text-gray-400 ml-auto">{value.length}/200</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 3: 伝えたいこと（自由記述）
// ---------------------------------------------------------------------------

interface StepDescriptionProps {
  guide: StepGuide;
  value: string;
  error?: string;
  onChange: (v: string) => void;
  textareaRef: (el: HTMLTextAreaElement | null) => void;
}

function StepDescription({ guide, value, error, onChange, textareaRef }: StepDescriptionProps) {
  return (
    <div>
      <GuidePanel guide={guide} />
      <QuestionLabel step={3} />
      <h2 className="text-lg font-bold text-gray-900 mt-1 mb-4 leading-snug">
        お客さんに一番伝えたいことを<br />
        自由に書いてください（何でもOK）
      </h2>
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="例: 当院は2010年開業。腰痛・肩こりを専門とした整体院です。施術は完全予約制で、1回60分のていねいなカウンセリングと施術を行います..."
        rows={5}
        className={`w-full px-4 py-3 rounded-xl border text-base pointer-fine:text-sm text-gray-900 bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none ${
          error ? "border-red-400 bg-red-50" : "border-gray-200 focus:border-indigo-400"
        }`}
      />
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
      <p className="mt-1.5 text-xs text-gray-400">
        多く書くほど、AIがより良いサイトを作れます
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 4: 連絡先・問い合わせ先
// ---------------------------------------------------------------------------

interface StepContactProps {
  guide: StepGuide;
  value: string;
  error?: string;
  onChange: (v: string) => void;
  textareaRef: (el: HTMLTextAreaElement | null) => void;
}

function StepContact({ guide, value, error, onChange, textareaRef }: StepContactProps) {
  return (
    <div>
      <GuidePanel guide={guide} />
      <QuestionLabel step={4} />
      <h2 className="text-lg font-bold text-gray-900 mt-1 mb-4 leading-snug">
        お客さんからの問い合わせは<br />
        どこで受け付けますか？
      </h2>
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`例: 電話: 03-1234-5678\nメール: info@example.com\n予約サイト: https://example.com/reserve\n住所: 東京都渋谷区〇〇1-2-3`}
        rows={4}
        className={`w-full px-4 py-3 rounded-xl border text-base pointer-fine:text-sm text-gray-900 bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none ${
          error ? "border-red-400 bg-red-50" : "border-gray-200 focus:border-indigo-400"
        }`}
      />
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
      <p className="mt-1.5 text-xs text-gray-400">
        電話・メール・予約サイトURL・SNS・住所など、載せたい情報を自由に記入してください
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 5: カラーテーマ選択
// ---------------------------------------------------------------------------

interface StepColorThemeProps {
  guide: StepGuide;
  value: SiteFormData["colorTheme"];
  onChange: (v: SiteFormData["colorTheme"]) => void;
}

function StepColorTheme({ guide, value, onChange }: StepColorThemeProps) {
  return (
    <div>
      <GuidePanel guide={guide} />
      <QuestionLabel step={5} />
      <div className="flex items-center justify-between mt-1 mb-5">
        <h2 className="text-lg font-bold text-gray-900 leading-snug">
          サイトの雰囲気はどれが近いですか？
        </h2>
        <a
          href="/theme-samples.html"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-[#365443] hover:text-indigo-800 underline underline-offset-2 whitespace-nowrap ml-3"
        >
          サンプルを見る ↗
        </a>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {COLOR_THEMES.map((theme) => {
          const { surface, accent, wash } = SITE_THEMES[theme.value];
          const isSelected = value === theme.value;
          return (
            <button
              key={theme.value}
              type="button"
              onClick={() => onChange(theme.value)}
              className={`text-left p-3 rounded-xl border-2 transition-all ${
                isSelected
                  ? "border-[#526d50] bg-[#eef0e6]"
                  : "border-gray-100 hover:border-gray-300 bg-white"
              }`}
            >
              <div className="flex gap-1.5 mb-2">
                {[surface, accent, wash].map((color, i) => (
                  <span
                    key={i}
                    className="w-4 h-4 rounded-full border border-gray-200 inline-block"
                    style={{ backgroundColor: color }}
                  />
                ))}
                {isSelected && (
                  <span className="ml-auto text-[10px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded-full font-medium">
                    選択中
                  </span>
                )}
              </div>
              <div className="font-semibold text-xs text-gray-900">{theme.label}</div>
              <p className="text-[10px] text-gray-500 mt-0.5 leading-relaxed">{theme.recommend}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 6: メールアドレス
// ---------------------------------------------------------------------------

interface StepEmailProps {
  guide: StepGuide;
  email: string;
  emailError?: string;
  onEmailChange: (v: string) => void;
  inputRef: (el: HTMLInputElement | null) => void;
}

function StepEmail({
  guide,
  email,
  emailError,
  onEmailChange,
  inputRef,
}: StepEmailProps) {
  return (
    <div>
      <GuidePanel guide={guide} />
      <QuestionLabel step={6} />
      <h2 className="text-lg font-bold text-gray-900 mt-1 mb-5 leading-snug">
        最後に、メールアドレスを<br />
        教えてください
      </h2>

      <input
        ref={inputRef}
        type="email"
        value={email}
        onChange={(e) => onEmailChange(e.target.value)}
        placeholder="info@example.com"
        className={`w-full px-4 py-3 rounded-xl border text-base pointer-fine:text-sm text-gray-900 bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
          emailError ? "border-red-400 bg-red-50" : "border-gray-200 focus:border-indigo-400"
        }`}
      />
      {emailError ? (
        <p className="mt-1 text-xs text-red-500">{emailError}</p>
      ) : (
        <p className="mt-1.5 text-xs text-gray-400">
          完成したサイトのURLと修正用リンクをこちらにお届けします
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 共通: 入力のヒント
// ---------------------------------------------------------------------------

function GuidePanel({ guide }: { guide: StepGuide }) {
  return (
    <aside className="mb-5 rounded-xl border border-[#d8ddcc] bg-[#eef0e6] px-4 py-3">
      <p className="text-sm font-bold leading-snug text-[#21392f]">{guide.title}</p>
      <p className="mt-1 text-xs leading-relaxed text-[#4c5a53]">{guide.body}</p>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// 共通: 質問番号ラベル
// ---------------------------------------------------------------------------

function QuestionLabel({ step }: { step: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-500 bg-[#eef0e6] px-2.5 py-1 rounded-full">
      <span className="w-4 h-4 bg-[#526d50] text-white rounded-full flex items-center justify-center text-[10px] font-bold">
        {step}
      </span>
      Q{step}
    </span>
  );
}

// ---------------------------------------------------------------------------
// 共通: スピナーアイコン
// ---------------------------------------------------------------------------

function SpinnerIcon() {
  return (
    <svg
      className="w-4 h-4 animate-spin"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}
