// 寸劇チャンネル共通の色・フォント・立ち絵の比率。

import type { CSSProperties } from "react";

export const FONT = "'Yu Gothic', 'YuGothic', 'Meiryo', sans-serif";

export const COLORS = {
  zundamon: "#88c66a", // ずんだもん = 緑
  metan: "#ec8e9e", // 四国めたん = ピンク
  mob: "#8a8f98", // 立ち絵なしのモブ役(天の声・妻・同僚など) = グレー
  bad: "#e0394b", // 痛い数字 = 赤
  good: "#2f9e5f", // 得する数字 = 緑
  ink: "#1d1d1f", // 本文の黒
  panel: "rgba(255,255,255,0.97)",
} as const;

// PSDキャンバスのアスペクト比 (各PSDの実寸)。高さを決めると幅が決まる。
export const ASPECT: Record<Speaker, number> = {
  zundamon: 1082 / 1650,
  metan: 1082 / 1820,
};

export type Speaker = "zundamon" | "metan";
export type Emotion = "normal" | "happy" | "surprised" | "sad" | "angry";

// 立ち絵は正面向きの素材なので、左に置く側だけ左右反転して向き合わせる。
export const SIDE_OF: Record<Speaker, "left" | "right"> = {
  metan: "left",
  zundamon: "right",
};

export const colorOf = (speaker: Speaker): string => COLORS[speaker];

// "mob"(立ち絵なし)役のうち、見た目(いらすとや等の静止画)を持つものだけここに登録する。
// 無い役(天の声・同僚など)は VoiceCaption がそのまま声だけのキャプションを出す。
// キーは台本の話者名(= data の name)。
export const MOB_PORTRAITS: Record<string, string> = {
  妻: "characters/mob/wife_apron_woman.png",
  同僚: "characters/mob/colleague_business_man.png",
};

// --- 日本語の折り返し -------------------------------------------------------
// 既定だと「文字数で」折り返すので「ずっと欲しかった / やつが」のように語の途中で
// 切れて目で追いにくい。文を文節っぽい単位に割り、それぞれを inline-block で包んで
// 「単位の途中では切れない」ようにする。吹き出しとグラフのタイトルで共用する。

/** 文の切れ目。「！？」のように終止記号が続くときはまとめて1つの区切りとして扱う。 */
export const SENTENCE_RE = /[^。！？]*[。！？]+|[^。！？]+$/g;

const TRAILING_PUNCT = /[、。！？]$/;
// 1文字助詞。「の」は「〜なのだ」の途中で切れてしまうので入れない。
const TRAILING_PARTICLE = /[はがをにへでともやかねよわ]$/;
// 内容語の頭になりやすい文字(漢字・カタカナ・数字・英字・開き括弧)
const CONTENT_HEAD = /[一-鿿゠-ヿ0-9A-Za-z０-９Ａ-Ｚａ-ｚ「『(（]/;
// 開き括弧の前では必ず切ってよい(「〜の総額(残高100万円…」が括弧の途中で割れるのを防ぐ)
const OPEN_BRACKET = /[(（「『]/;

export const toPhrases = (s: string): string[] => {
  const out: string[] = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    cur += s[i];
    const next = s[i + 1];
    if (next === undefined) break;
    // 「！？」のように終止記号が続くときは、まとめて1つの区切りとして扱う。
    // ここで切ると「〜のだ！」と「？」が別の行に割れる。
    if ((TRAILING_PUNCT.test(cur) && !TRAILING_PUNCT.test(next)) || OPEN_BRACKET.test(next)) {
      out.push(cur);
      cur = "";
      continue;
    }
    if (cur.length >= 2 && TRAILING_PARTICLE.test(cur) && CONTENT_HEAD.test(next)) {
      out.push(cur);
      cur = "";
    }
  }
  if (cur) out.push(cur);
  return out;
};

/** グラフの文字の下限。これより小さくすると動画で読めなくなる(実機で確認済み)。 */
export const GRAPH_MIN_FONT = 36;

// 半角数字 -> 全角 (日本語の文字と字面をそろえる)
export const toFullWidthDigits = (s: string): string =>
  s.replace(/[0-9]/g, (d) => String.fromCharCode(0xff10 + Number(d)));

// 太い白文字 + 黒フチ。背景の上に直接のせても読めるようにするための共通スタイル。
export const strokeTextStyle = (size: number, color = "#ffffff"): CSSProperties => ({
  fontFamily: FONT,
  fontWeight: 900,
  fontSize: size,
  lineHeight: 1.2,
  color,
  letterSpacing: "0.01em",
  WebkitTextStroke: "9px rgba(0,0,0,0.92)",
  paintOrder: "stroke fill",
  textShadow: "0 10px 28px rgba(0,0,0,.6)",
});
