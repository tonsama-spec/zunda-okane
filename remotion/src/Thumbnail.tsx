import React from "react";
import { z } from "zod";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { COLORS, FONT, ASPECT, toFullWidthDigits, type Emotion, type Speaker } from "./skit/theme";

/**
 * サムネイル (1280x720)。画像編集ソフトは使わず、これを `remotion still` で書き出す。
 *
 * 寸劇チャンネルのサムネは「ずんだもんが何をやらかしたか」が一目で分かることだけを狙う。
 * 構成は4つだけ:
 *   - キャッチ1行(画面上端、黒い下敷きの上に白太字。強調文字だけ赤)
 *   - 金額バッジ(いちばん痛い数字。無しにもできる)
 *   - 立ち絵2人(顔が大きく出るように下を切る)
 *   - 下の帯(テーマ名)
 *
 * 検索結果でのサムネは横246px程度しかないので、文字はキャッチ1行に集中させる。
 * 動画タイトルはサムネの横(PC)・下(スマホ)に必ず出るので、タイトルと同じ文字を
 * サムネで繰り返さない。
 */

const emotionSchema = z.enum(["normal", "happy", "surprised", "sad", "angry"]);

export const thumbnailSchema = z.object({
  bg: z.string(), // public/ からの相対パス
  line1: z.string(), // キャッチ1行 (7〜12文字)
  emphasis: z.string().optional(), // キャッチの中でアクセント色にする文字
  badge: z.string().optional(), // 金額バッジ (例: 手数料3万円)
  band: z.string(), // 下の帯の文言 (テーマ名)
  accent: z.string().default(COLORS.bad),
  zundamonEmotion: emotionSchema.default("surprised"),
  metanEmotion: emotionSchema.default("normal"),
  // 立ち絵の見え方の微調整。顔の大きさと目線の高さは素材のキャンバス比が
  // 違うぶんズレるので、書き出した絵を見ながらここで合わせる。
  zundamonHeight: z.number().default(1180),
  zundamonBottom: z.number().default(-470),
  metanHeight: z.number().default(1300),
  metanBottom: z.number().default(-520),
});

export type ThumbnailProps = z.infer<typeof thumbnailSchema>;

export const thumbnailDefaultProps: ThumbnailProps = {
  bg: "bg/sample.png",
  line1: "リボ払いの罠",
  emphasis: "罠",
  badge: "利息 18%",
  band: "クレジットカード",
  accent: COLORS.bad,
  zundamonEmotion: "surprised",
  metanEmotion: "normal",
  zundamonHeight: 1180,
  zundamonBottom: -470,
  metanHeight: 1300,
  metanBottom: -520,
};

const BAND_HEIGHT = 96;

// 立ち絵(土台+目+口)。サムネは静止画なので口は閉じたまま、目は開いたまま。
const Face: React.FC<{
  speaker: Speaker;
  emotion: Emotion;
  height: number;
  bottom: number;
  side: "left" | "right";
  sideOffset: number;
  flip?: boolean;
}> = ({ speaker, emotion, height, bottom, side, sideOffset, flip }) => {
  const width = Math.round(height * ASPECT[speaker]);
  const stack: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%" };
  // 驚きの表情だけ口も開ける(尖らせたいサムネに合う)。
  const mouth = emotion === "surprised" ? "mouth_open" : "mouth_closed";

  return (
    <div
      style={{
        position: "absolute",
        bottom,
        [side]: sideOffset,
        width,
        height,
        transform: flip ? "scaleX(-1)" : undefined,
        filter: "drop-shadow(0 10px 24px rgba(0,0,0,.55))",
      }}
    >
      <Img src={staticFile(`characters/${speaker}/base_${emotion}.png`)} style={stack} />
      <Img src={staticFile(`characters/${speaker}/eyes_open_${emotion}.png`)} style={stack} />
      <Img src={staticFile(`characters/${speaker}/${mouth}.png`)} style={stack} />
    </div>
  );
};

export const Thumbnail: React.FC<ThumbnailProps> = ({
  bg,
  line1,
  emphasis,
  badge,
  band,
  accent,
  zundamonEmotion,
  metanEmotion,
  zundamonHeight,
  zundamonBottom,
  metanHeight,
  metanBottom,
}) => {
  const text = toFullWidthDigits(line1);
  const mark = emphasis ? toFullWidthDigits(emphasis) : null;
  const parts = mark && text.includes(mark) ? text.split(mark) : null;

  // 長いキャッチはフォントを縮めて必ず1行に収める(改行はしない)。
  const size = text.length <= 8 ? 124 : text.length <= 11 ? 104 : text.length <= 14 ? 88 : 76;

  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden", fontFamily: FONT }}>
      {/* 背景。暗いと画面が寂しくなるので明るめに持ち上げる。 */}
      <Img
        src={staticFile(bg)}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          filter: "brightness(1.45) saturate(1.1)",
        }}
      />

      <Face
        speaker="metan"
        emotion={metanEmotion}
        height={metanHeight}
        bottom={metanBottom}
        side="left"
        sideOffset={-150}
      />
      <Face
        speaker="zundamon"
        emotion={zundamonEmotion}
        height={zundamonHeight}
        bottom={zundamonBottom}
        side="right"
        sideOffset={-120}
        flip
      />

      {/* キャッチ1行。文字の後ろが透けないくらい濃い黒を敷く。 */}
      <div
        style={{
          position: "absolute",
          top: 18,
          left: 16,
          right: 16,
          display: "flex",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            background: "rgba(0,0,0,0.95)",
            borderRadius: 14,
            padding: "10px 28px",
            maxWidth: "100%",
          }}
        >
          <div
            style={{
              fontSize: size,
              fontWeight: 900,
              color: "#fff",
              lineHeight: 1.1,
              whiteSpace: "nowrap",
              letterSpacing: "0.01em",
            }}
          >
            {parts ? (
              <>
                {parts[0]}
                <span style={{ color: accent }}>{mark}</span>
                {parts.slice(1).join(mark!)}
              </>
            ) : (
              text
            )}
          </div>
        </div>
      </div>

      {/* 金額バッジ。いちばん痛い数字を1つだけ、斜めに貼る。 */}
      {badge ? (
        <div
          style={{
            position: "absolute",
            left: 44,
            bottom: BAND_HEIGHT + 46,
            background: accent,
            color: "#fff",
            fontSize: 72,
            fontWeight: 900,
            padding: "14px 34px",
            borderRadius: 18,
            transform: "rotate(-6deg)",
            boxShadow: "0 12px 30px rgba(0,0,0,.6)",
            border: "6px solid #fff",
            whiteSpace: "nowrap",
          }}
        >
          {toFullWidthDigits(badge)}
        </div>
      ) : null}

      {/* 下の帯。立ち絵より後に描くので、立ち絵を下端で切った断面が帯に隠れる。 */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: BAND_HEIGHT,
          background: "rgba(0,0,0,0.92)",
          borderTop: `6px solid ${accent}`,
          display: "flex",
          alignItems: "center",
          paddingLeft: 28,
          gap: 22,
        }}
      >
        <span style={{ fontSize: 38, fontWeight: 800, color: accent, whiteSpace: "nowrap" }}>
          ▶ お金の寸劇
        </span>
        <span
          style={{
            flex: 1,
            textAlign: "center",
            fontSize: 56,
            fontWeight: 900,
            color: "#fff",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            paddingRight: 28,
          }}
        >
          {toFullWidthDigits(band)}
        </span>
      </div>
    </AbsoluteFill>
  );
};
