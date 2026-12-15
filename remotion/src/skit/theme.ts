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
};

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
