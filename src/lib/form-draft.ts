import type { SiteFormData } from "./site-form";

/**
 * 6つの質問の途中経過。再読み込みやトップページとの行き来で入力が消えないように残す。
 * 連絡先とメールアドレスを含むため、保存先はタブを閉じると消える sessionStorage に限る。
 */
const DRAFT_KEY = "oneflash-form-draft";

/** 質問の順番 */
const requiredAnswers = ["siteName", "catchphrase", "description", "contactInfo"] as const;

export interface FormDraft {
  step: number;
  formData: SiteFormData;
}

/** 未回答の質問より先へは進めない範囲で、開く質問を決める */
export function reachableStep(step: number, data: SiteFormData, totalSteps: number): number {
  const unanswered = requiredAnswers.findIndex((field) => !data[field].trim());
  return Math.min(Math.max(step, 1), unanswered === -1 ? totalSteps : unanswered + 1);
}

const hasAnswer = (data: SiteFormData) => [...requiredAnswers, "email" as const].some((field) => data[field].trim());

/** 保存した文字列を読み取る。壊れている、または回答がなければ null */
export function parseFormDraft(raw: string | null, initial: SiteFormData, themes: readonly string[], totalSteps: number): FormDraft | null {
  try {
    const saved = JSON.parse(raw ?? "null") as { step?: unknown; formData?: Record<string, unknown> } | null;
    if (!saved?.formData || !Number.isInteger(saved.step)) return null;
    const formData = { ...initial };
    for (const field of [...requiredAnswers, "email" as const]) {
      const value = saved.formData[field];
      if (typeof value === "string") formData[field] = value;
    }
    const theme = saved.formData.colorTheme;
    if (typeof theme === "string" && themes.includes(theme)) formData.colorTheme = theme as SiteFormData["colorTheme"];
    if (!hasAnswer(formData)) return null;
    return { step: reachableStep(saved.step as number, formData, totalSteps), formData };
  } catch {
    return null;
  }
}

export function readFormDraft(initial: SiteFormData, themes: readonly string[], totalSteps: number): FormDraft | null {
  try {
    return parseFormDraft(sessionStorage.getItem(DRAFT_KEY), initial, themes, totalSteps);
  } catch {
    return null;
  }
}

export function saveFormDraft({ step, formData }: FormDraft): void {
  try {
    if (hasAnswer(formData)) sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ step, formData }));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // 保存できないブラウザでも、入力と生成はそのまま続けられる
  }
}
