import type { SiteFormData } from "./site-form";
import type { SiteLayout } from "./site-content";

interface Theme {
  name: string;
  surface: string;
  ink: string;
  accent: string;
  wash: string;
  onAccent: string;
  layout: SiteLayout;
  serif?: boolean;
}

export const SITE_THEMES: Record<SiteFormData["colorTheme"], Theme> = {
  "clean-light": { name: "クリーンライト", surface: "#fbfaf8", ink: "#272747", accent: "#414583", wash: "#eceafa", onAccent: "#fff", layout: "split" },
  "royal-navy": { name: "ロイヤルネイビー", surface: "#132133", ink: "#fcf5e6", accent: "#e4bf7b", wash: "#23354c", onAccent: "#1b2430", layout: "split", serif: true },
  "bloom-pink": { name: "ブルームピンク", surface: "#fcf5f7", ink: "#421e35", accent: "#9c255d", wash: "#f4e1e9", onAccent: "#fff", layout: "poster", serif: true },
  "soft-blossom": { name: "ソフトブロッサム", surface: "#faf3ef", ink: "#472f3a", accent: "#85385b", wash: "#f3e5eb", onAccent: "#fff", layout: "split", serif: true },
  "sunset-cafe": { name: "サンセットカフェ", surface: "#f9f0df", ink: "#3b281e", accent: "#993c21", wash: "#eedbc1", onAccent: "#fff", layout: "poster", serif: true },
  "dark-dining": { name: "ダークダイニング", surface: "#201a1a", ink: "#f7efdc", accent: "#edc08d", wash: "#352925", onAccent: "#211915", layout: "poster", serif: true },
  "trust-blue": { name: "トラストブルー", surface: "#f3f6fb", ink: "#172c48", accent: "#205c96", wash: "#e4ebf6", onAccent: "#fff", layout: "offset" },
  "modern-minimal": { name: "モダンミニマル", surface: "#f8f8f4", ink: "#202e28", accent: "#29634a", wash: "#e8eee8", onAccent: "#fff", layout: "split" },
  "pop-school": { name: "ポップスクール", surface: "#fbf8ff", ink: "#272347", accent: "#5947a9", wash: "#ece5ff", onAccent: "#fff", layout: "offset" },
  "blueprint": { name: "ブループリント", surface: "#f2f5f5", ink: "#17274b", accent: "#234484", wash: "#e2e9f5", onAccent: "#fff", layout: "offset" },
  "free-wave": { name: "フリーウェーブ", surface: "#fbf5ed", ink: "#36264a", accent: "#713f88", wash: "#f0e0ef", onAccent: "#fff", layout: "poster" },
  "executive": { name: "エグゼクティブ", surface: "#172721", ink: "#fff8e6", accent: "#dfc77e", wash: "#263c34", onAccent: "#16251f", layout: "split", serif: true },
};
