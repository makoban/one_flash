import { loadDefaultJapaneseParser } from "budoux";
import type { SiteFormData } from "./site-form";

const japanese = loadDefaultJapaneseParser();
const amountsAndDates = /\d[\d,]*(?:\.\d+)?(?:万円|円|名|組|席|分|日|歳)?\s*(?:から|[〜～–])\s*\d[\d,]*(?:\.\d+)?(?:万円|円|名|組|席|分|日|歳)|(?:[¥￥]\s*)?\d[\d,]*(?:\.\d+)?\s*(?:円(?:（税込）)?|万円|%|％|時(?:\d+分)?|分|名|組|席|日間|日|月(?:\d+日)?|年(?:\d+月(?:\d+日)?)?|km|kg|cm|mm|m²|㎡)|\d{1,2}:\d{2}(?:\s*[〜～–-]\s*\d{1,2}:\d{2})?/gu;

type SiteInput = Pick<SiteFormData, "siteName" | "catchphrase" | "description" | "contactInfo" | "colorTheme">;
export type SectionKind = "services" | "prices" | "approach" | "visit" | "guide" | "details";
export type SiteLayout = "split" | "poster" | "offset";
export interface SitePlan {
  layout?: SiteLayout;
  introduction?: number;
  sections: Array<{ kind: SectionKind; entries: number[] }>;
}

export const SECTION_TITLES: Record<SectionKind, string> = {
  services: "サービス・メニュー",
  prices: "料金のご案内",
  approach: "大切にしていること",
  visit: "営業時間・アクセス",
  guide: "ご利用の流れ",
  details: "詳しいご案内",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

export function descriptionEntries(description: string): string[] {
  return description.split(/\r\n?|\n/)
    .map((line) => line.trim().replace(/^[・•]\s*|^[-*]\s+/u, ""))
    .flatMap((line) => line.length > 140 && !/^[^：｜]{2,20}[：｜]/u.test(line)
      ? line.split(/(?<=[。！？])(?![。！？「」』）】〉》])/u)
      : [line])
    .map((line) => line.trim()).filter(Boolean);
}

export function phraseHtml(text: string, maxPhraseLength = 16, protectedName?: string): string {
  const spans = [...text.matchAll(amountsAndDates)].map((match) => [match.index, match.index + match[0].length]);
  if (protectedName && protectedName.length <= maxPhraseLength) {
    for (let start = text.indexOf(protectedName); start >= 0; start = text.indexOf(protectedName, start + protectedName.length)) {
      spans.push([start, start + protectedName.length]);
    }
  }
  const phrases: string[] = [];
  let pending = "";
  let position = 0;
  for (const phrase of japanese.parse(text)) {
    pending += phrase;
    position += phrase.length;
    const crossesProtectedText = spans.some(([start, end]) => start < position && position < end);
    const crossesLatinWord = /[A-Za-z0-9]$/.test(phrase) && /^[A-Za-z0-9]/.test(text.slice(position));
    if (!crossesProtectedText && !crossesLatinWord) {
      phrases.push(pending);
      pending = "";
    }
  }
  if (pending) phrases.push(pending);
  return phrases.map((phrase) => {
    const content = escapeHtml(phrase);
    const estimatedWidth = [...phrase].reduce((width, character) => width + (/^[\x20-\x7e]$/.test(character) ? 0.56 : 1), 0);
    if (estimatedWidth <= maxPhraseLength) return `<span class="phrase">${content}</span>`;
    const technical = /[A-Za-z0-9_./-]{28,}/.test(phrase) ? " technical" : "";
    return `<span class="long-phrase${technical}">${content}</span>`;
  }).join("");
}

export function readSitePlan(raw: string): SitePlan {
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object" || !("sections" in value) || !Array.isArray(value.sections)) {
    throw new Error("Site plan did not contain sections");
  }
  const sectionPlans: SitePlan["sections"] = [];
  for (const entry of value.sections.slice(0, 6)) {
    if (!entry || typeof entry.kind !== "string" || !Object.hasOwn(SECTION_TITLES, entry.kind) || !Array.isArray(entry.entries)) continue;
    sectionPlans.push({ kind: entry.kind, entries: entry.entries.filter(Number.isInteger) });
  }
  const layout = "layout" in value && (value.layout === "split" || value.layout === "poster" || value.layout === "offset") ? value.layout : undefined;
  const introduction = "introduction" in value && typeof value.introduction === "number" && Number.isInteger(value.introduction) ? value.introduction : undefined;
  return { layout, introduction, sections: sectionPlans };
}

export function organizeSiteContent(input: SiteInput, plan?: SitePlan) {
  const entries = descriptionEntries(input.description);
  const introductionIndex = plan?.introduction ?? 0;
  const proposedIntroduction = entries[introductionIndex];
  const introduction = proposedIntroduction && proposedIntroduction.length <= 94 ? proposedIntroduction : undefined;
  const seen = new Set<number>();
  if (introduction && entries.length > 1) seen.add(introductionIndex);
  const sections = new Map<SectionKind, string[]>();
  function add(kind: SectionKind, entry: string) {
    const existing = sections.get(kind);
    if (existing) existing.push(entry);
    else sections.set(kind, [entry]);
  }
  for (const section of plan?.sections ?? []) {
    for (const index of section.entries) {
      if (!entries[index] || seen.has(index)) continue;
      add(section.kind, entries[index]);
      seen.add(index);
    }
  }
  entries.forEach((entry, index) => {
    if (seen.has(index)) return;
    const kind = /^(?:営業時間|定休日|住所|最寄り|アクセス|営業日|対応エリア|駐車場)/u.test(entry) ? "visit" :
      /^(?:価格|料金|費用|初回|お試し)/u.test(entry) ? "prices" : plan ? "details" : "services";
    add(kind, entry);
  });
  return { introduction: entries.length > 1 ? introduction : undefined, sections: Array.from(sections) };
}

export interface ContactLink {
  text: string;
  href: string;
  label: string;
}

export function contactLinks(line: string): ContactLink[] {
  const links: ContactLink[] = [];
  const pattern = /https?:\/\/[^\s<>"'`]+|(?:www\.)[a-z0-9.-]+(?:\/[^\s<>"'`]+)?|[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}|(?:\+81[ -]?|0)\d{1,4}[-‐ー ]\d{1,4}[-‐ー ]\d{3,4}|(?<!\d)0\d{9,10}(?!\d)|(?<![\w@.])(?:[a-z0-9-]+\.)+(?:co\.jp|or\.jp|ne\.jp|com|net|jp|org|info|shop|site|tokyo|clinic)(?:\/[^\s<>"'`）)]*)?(?![\w.])/giu;
  for (const result of line.matchAll(pattern)) {
    const text = result[0].replace(/[、。，．,.;!?！？）)\]】」』]+$/u, "");
    const webAddress = /^(?:https?:\/\/|www\.)/i.test(text) || (!text.includes("@") && /[a-z]\.[a-z]/i.test(text));
    if (webAddress) {
      const url = URL.parse(/^https?:\/\//i.test(text) ? text : `https://${text}`);
      if (!url) continue;
      const label = /予約|reserve|booking/i.test(line) ? "予約する" : /地図|アクセス|maps/i.test(line) ? "地図を見る" :
        /instagram/i.test(text) ? "Instagramを見る" : /line\.me/i.test(text) ? "LINEで問い合わせる" :
        /相談/i.test(line) ? "相談する" : /メニュー/i.test(line) ? "メニューを見る" : "案内を見る";
      links.push({ text, href: url.href, label });
    } else if (text.includes("@")) {
      links.push({ text, href: `mailto:${text}`, label: "メールで問い合わせる" });
    } else {
      const phone = text.replace(/[^\d+]/g, "");
      if (/^(?:\+81\d{9,10}|0\d{9,10})$/.test(phone)) links.push({ text, href: `tel:${phone}`, label: "電話で問い合わせる" });
    }
  }
  return links;
}

export function linkedPhraseHtml(text: string, links: ContactLink[], brand?: string): string {
  let position = 0;
  const parts: string[] = [];
  for (const link of links) {
    const start = text.indexOf(link.text, position);
    if (start < 0) continue;
    parts.push(phraseHtml(text.slice(position, start), 16, brand));
    const wrappingClass = link.href.startsWith("tel:") ? "phrase" : "technical";
    parts.push(`<a class="${wrappingClass}" href="${escapeHtml(link.href)}">${escapeHtml(link.text)}</a>`);
    position = start + link.text.length;
  }
  parts.push(phraseHtml(text.slice(position), 16, brand));
  return parts.join("");
}
