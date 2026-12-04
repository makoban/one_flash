import type { SitePlan } from "./site-content";
import type { SiteFormData } from "./site-form";

interface SiteExample {
  name: string;
  category: string;
  signal: string;
  photoAlt: string;
  input: SiteFormData;
  plan: SitePlan;
}

export const SITE_EXAMPLES: Record<string, SiteExample> = {
  flower: {
    name: "花と枝 こより",
    category: "花店",
    signal: "花束の料金、配達エリア、予約締切",
    photoAlt: "木の作業台で季節の花束を仕立てる様子",
    input: {
      siteName: "花と枝 こより",
      catchphrase: "贈る相手を思いながら、季節を束ねる。",
      description: [
        "蔵前の小さな花店。季節の花と枝ものを、贈る相手や飾る場所に合わせて仕立てます。",
        "季節の花束｜3,850円から。色味とご予算をご相談いただけます。",
        "アレンジメント｜5,500円から。お祝い・送別・お供えに合わせてご用意します。",
        "店舗装花｜飲食店や小売店へ、隔週で花と枝ものを交換します。",
        "配達エリア｜台東区・墨田区。配達は5,500円以上のご注文から承ります。",
        "ご注文締切｜店頭受け取りは前日18:00まで、配達は2営業日前まで。",
        "営業時間｜11:00〜19:00。定休日は火曜・水曜です。",
      ].join("\n"),
      contactInfo: "予約フォーム https://example.com/koyori/reserve\n電話 03-0000-0101\n東京都台東区・蔵前駅から徒歩4分",
      colorTheme: "soft-blossom", email: "owner-flower@example.com", subdomain: "demo-flower",
    },
    plan: { layout: "split", introduction: 0, sections: [{ kind: "services", entries: [1, 2, 3] }, { kind: "guide", entries: [4, 5] }, { kind: "visit", entries: [6] }] },
  },
  cafe: {
    name: "喫茶 青時",
    category: "喫茶店",
    signal: "看板メニュー、提供時間、席の予約条件",
    photoAlt: "昔ながらのカスタードプリンと深煎りコーヒー",
    input: {
      siteName: "喫茶 青時",
      catchphrase: "深煎りの一杯と、固めのプリン。",
      description: [
        "町家の窓際で、深煎りの珈琲を淹れる小さな喫茶店です。",
        "青時ブレンド｜650円。深煎りで、香ばしい余韻が残る一杯です。",
        "自家製カスタードプリン｜580円。ほろ苦いカラメルを合わせた固めのプリンです。",
        "厚切りトーストのモーニング｜ドリンクに＋250円。土日祝の9:00〜11:00にご用意します。",
        "お席のご予約｜平日のみ、2名から4名まで。電話で承ります。",
        "営業時間｜平日10:00〜18:00、土日祝9:00〜18:00。定休日は木曜です。",
        "アクセス｜京都市中京区、二条駅から徒歩7分。駐輪場は店の東隣です。",
      ].join("\n"),
      contactInfo: "席のご予約 075-000-0202\nメニュー案内 https://example.com/aotoki/menu\nメール cafe@example.com",
      colorTheme: "dark-dining", email: "owner-cafe@example.com", subdomain: "demo-cafe",
    },
    plan: { layout: "poster", introduction: 0, sections: [{ kind: "services", entries: [1, 2, 3] }, { kind: "guide", entries: [4] }, { kind: "visit", entries: [5, 6] }] },
  },
  build: {
    name: "水脈木工と住まい",
    category: "工務店",
    signal: "施工範囲、相談から工事までの流れ、対応地域",
    photoAlt: "昭和の住宅を改修した室内とオーダーの木製収納",
    input: {
      siteName: "水脈木工と住まい",
      catchphrase: "古い家に、今の暮らしがなじむように。",
      description: [
        "豊田市の工務店です。木の建具と造作家具を得意とし、住みながらできる部分改修をご提案します。",
        "部分改修｜台所の収納、玄関の建具、畳から床への張り替えをお引き受けします。",
        "オーダー家具｜壁面書棚や窓辺のベンチを、現地の採寸から製作まで手がけます。",
        "現地調査｜豊田市・みよし市・日進市。初回の相談は45分です。",
        "工事の流れ｜相談、現地調査、お見積もり、工事の日程調整の順で進みます。",
        "ご相談時にあると便利なもの｜間取り図、お困りの箇所の写真、ご希望の時期。",
        "受付時間｜平日9:00〜17:30。現地訪問は事前予約制です。",
      ].join("\n"),
      contactInfo: "施工の相談 https://example.com/mio/consultation\n電話 0565-00-0303\n愛知県豊田市",
      colorTheme: "blueprint", email: "owner-build@example.com", subdomain: "demo-build",
    },
    plan: { layout: "offset", introduction: 0, sections: [{ kind: "services", entries: [1, 2] }, { kind: "guide", entries: [3, 4, 5] }, { kind: "visit", entries: [6] }] },
  },
};
