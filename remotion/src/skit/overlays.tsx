import React from "react";
import { Img, staticFile, useCurrentFrame, useVideoConfig, interpolate, Easing } from "remotion";
import { COLORS, FONT, strokeTextStyle, toFullWidthDigits, SENTENCE_RE, toPhrases } from "./theme";
import { GraphBody, type GraphItem, type GraphKind } from "./graphs";
// ---------------------------------------------------------------- 吹き出し

// 吹き出し(幅820・フォント48)に収まる目安の文字数。これを超えるセリフは句点/読点で
// 区切って複数枚に分け、セリフの再生中に時間で切り替える(音声は1本のままなので尺はズレない)。
// 吹き出し1枚に入れる行数の上限。これを超えるセリフは複数枚に分けて、
// セリフの再生中に切り替える(音声は1本のままなので尺はズレない)。
// 3行以上を1枚に詰めると、読み終わる前に次のセリフが来て目が追いつかない。
const MAX_BUBBLE_LINES = 2;
const BUBBLE_FONT = 48;
const BUBBLE_PADDING_X = 32;

/** その幅の吹き出しで、1行に入る文字数。 */
const perLineFor = (maxWidth: number): number =>
  Math.max(6, Math.floor((maxWidth - BUBBLE_PADDING_X * 2) / BUBBLE_FONT));

/**
 * セリフを「吹き出し1枚ぶん」ずつに割る。
 *
 * **文字数ではなく行数で数える。** 文ごとに強制改行しているので、
 * 「短い文＋長い文」を1枚に詰めると、文字数が収まっていても3行になってしまう
 * (2026-12-16にユーザー指摘)。
 *
 * 1文だけで上限行数を超えるときは、読点 -> 文節の順に細かくして分ける。
 */
const splitText = (
  text: string,
  perLine: number,
  maxLines: number = MAX_BUBBLE_LINES
): string[] => {
  const linesOf = (s: string) => Math.max(1, Math.ceil(s.length / perLine));

  // 1文が上限行数に収まらない場合だけ、読点・文節まで砕いて詰め直す。
  const breakDown = (s: string): string[] => {
    if (linesOf(s) <= maxLines) return [s];
    const clauses = s.match(/[^、]*、|[^、]+$/g) || [s];
    const out: string[] = [];
    let cur = "";
    for (const c of clauses) {
      const units = linesOf(c) <= maxLines ? [c] : toPhrases(c);
      for (const u of units) {
        if (cur && linesOf(cur + u) > maxLines) {
          out.push(cur);
          cur = "";
        }
        cur += u;
      }
    }
    if (cur) out.push(cur);
    return out;
  };

  const pieces = (text.match(SENTENCE_RE) || [text]).flatMap(breakDown);

  const chunks: string[] = [];
  let cur = "";
  let curLines = 0;
  for (const piece of pieces) {
    const l = linesOf(piece);
    if (cur && curLines + l > maxLines) {
      chunks.push(cur);
      cur = "";
      curLines = 0;
    }
    cur += piece;
    curLines += l;
  }
  if (cur) chunks.push(cur);
  return chunks.filter(Boolean);
};

/** しっぽ(フチの三角 + 白の三角を重ねて、フチだけ残す)。 */
const BubbleTail: React.FC<{ color: string; side: "left" | "right" }> = ({ color, side }) => (
  <>
    <div
      style={{
        position: "absolute",
        bottom: -26,
        [side]: 64,
        width: 0,
        height: 0,
        borderLeft: "18px solid transparent",
        borderRight: "18px solid transparent",
        borderTop: `26px solid ${color}`,
      }}
    />
    <div
      style={{
        position: "absolute",
        bottom: -15,
        [side]: 71,
        width: 0,
        height: 0,
        borderLeft: "11px solid transparent",
        borderRight: "11px solid transparent",
        borderTop: "17px solid #ffffff",
      }}
    />
  </>
);

/**
 * セリフの吹き出し。
 *
 * 長いセリフは「1枚2行まで」で複数枚に分かれる(splitText)。分かれた枚数は
 * **1枚ずつ差し替えて**出す(画面に積み重ねない)。切り替わる時間はセリフの
 * 長さで按分するので、音声は1本のままで尺もずれない。
 *
 * 位置は下端ぞろえ。1行のときと2行のときで、しっぽの高さが変わらない。
 */
export const SpeechBubble: React.FC<{
  text: string;
  color: string;
  side: "left" | "right";
  /** 吹き出しの束の下端。画面下からの距離。上へ向かって積み上がる。 */
  bottom: number;
  /** 画面端からの距離。小さいほど端寄り、大きいほど中央寄り。 */
  inset?: number;
  /** 吹き出しの最大幅。中央に寄せるほど反対側の余白が狭くなるので絞る。 */
  maxWidth?: number;
  /**
   * 画面の横中央にそろえる。`inset` は端からの距離なので、セリフが短いと
   * その端へ寄ってしまう。中央に置きたい場面(テロップの下など)はこちらを使う。
   */
  centerX?: boolean;
  delayFrames?: number;
  durationFrames: number;
}> = ({
  text,
  color,
  side,
  bottom,
  inset = 80,
  maxWidth = 1180,
  centerX = false,
  delayFrames = 0,
  durationFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const chunks = React.useMemo(() => splitText(text, perLineFor(maxWidth)), [text, maxWidth]);

  if (frame < delayFrames) return null;

  // 何枚目まで出ているか。セリフの長さで時間を按分し、出たものはそのまま残す。
  let shownCount = chunks.length;
  if (chunks.length > 1) {
    const avail = Math.max(1, durationFrames - delayFrames);
    const totalChars = chunks.reduce((sum, c) => sum + c.length, 0);
    const rel = frame - delayFrames;
    let acc = 0;
    for (let i = 0; i < chunks.length; i++) {
      acc += Math.round((avail * chunks[i].length) / totalChars);
      if (rel < acc) {
        shownCount = i + 1;
        break;
      }
    }
  }
  const index = Math.max(0, shownCount - 1);
  const shown = chunks[index] ?? text;
  const appearFrom = (i: number): number => {
    if (chunks.length <= 1) return delayFrames;
    const avail = Math.max(1, durationFrames - delayFrames);
    const totalChars = chunks.reduce((sum, c) => sum + c.length, 0);
    let acc = 0;
    for (let k = 0; k < i; k++) acc += Math.round((avail * chunks[k].length) / totalChars);
    return delayFrames + acc;
  };

  return (
    <div
      style={{
        position: "absolute",
        bottom,
        ...(centerX ? { left: "50%", transform: "translateX(-50%)" } : { [side]: inset }),
        maxWidth,
        zIndex: 12,
        display: "flex",
        flexDirection: "column",
        alignItems: side === "right" && !centerX ? "flex-end" : centerX ? "center" : "flex-start",
        gap: 14,
      }}
    >
      {(() => {
        // 出るときだけ小さく弾ませる(切り替わりの瞬間と絵のタイミングを合わせる)。
        const pop = interpolate(
          frame - appearFrom(index),
          [0, Math.round(0.16 * fps)],
          [0.88, 1],
          {
            easing: Easing.bezier(0.16, 1, 0.3, 1),
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }
        );
        return (
          <div
            style={{
              position: "relative",
              background: "#ffffff",
              border: `7px solid ${color}`,
              borderRadius: 30,
              padding: "20px 32px",
              fontFamily: FONT,
              fontWeight: 800,
              fontSize: BUBBLE_FONT,
              lineHeight: 1.35,
              color: COLORS.ink,
              boxShadow: "0 12px 28px rgba(0,0,0,.4)",
              transform: `scale(${pop})`,
              transformOrigin: centerX ? "center bottom" : `${side} bottom`,
            }}
          >
            {/* 文ごとに行を分け、文中は文節単位でしか折り返さないようにする */}
            {(shown.match(SENTENCE_RE) || [shown]).map((sent, si) => (
              <div key={si}>
                {toPhrases(sent).map((ph, pi) => (
                  <span key={pi} style={{ display: "inline-block" }}>
                    {ph}
                  </span>
                ))}
              </div>
            ))}
            <BubbleTail color={color} side={side} />
          </div>
        );
      })()}
    </div>
  );
};

// ---------------------------------------------------------------- 声のみ(立ち絵なし)

/**
 * 天の声・電話口・画面に出てこない人物のセリフ用。SpeechBubbleと違って特定の
 * キャラに紐付かないので、しっぽを付けず中央固定にし、代わりに役名を小さいタグで
 * 添える(誰の声か分かるように)。枠線を点線にして「体が無い」ことを示す。
 */
export const VoiceCaption: React.FC<{
  text: string;
  name: string;
  /** 受け取るが位置には使わない(下端基準で置くため)。呼び出し側の体裁をそろえるだけ。 */
  top: number;
  durationFrames: number;
  portrait?: string;
}> = ({ text, name, top, durationFrames, portrait }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const chunks = React.useMemo(() => splitText(text, perLineFor(1180)), [text]);

  let shown = chunks[0] ?? text;
  if (chunks.length > 1) {
    const totalChars = chunks.reduce((sum, c) => sum + c.length, 0);
    let acc = 0;
    for (let i = 0; i < chunks.length; i++) {
      acc += Math.round((durationFrames * chunks[i].length) / totalChars);
      if (frame < acc || i === chunks.length - 1) {
        shown = chunks[i];
        break;
      }
    }
  }

  const pop = interpolate(frame, [0, Math.round(0.16 * fps)], [0.88, 1], {
    easing: Easing.bezier(0.16, 1, 0.3, 1),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        // モブのキャプションは顔アイコンが本文の上に乗るぶん縦に長い。
        // top 固定だと行数が増えたときに画面下からはみ出して文字が切れるので、
        // 下端からの距離で置く(2026-12-16に実物で確認)。`top` は上限としてだけ使う。
        bottom: 56,
        left: "50%",
        maxWidth: 1180,
        zIndex: 12,
        transform: `translateX(-50%) scale(${pop})`,
        transformOrigin: "center bottom",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
      }}
    >
      {portrait ? (
        <div
          style={{
            width: 230,
            height: 230,
            borderRadius: "50%",
            background: "#ffffff",
            border: `7px solid ${COLORS.mob}`,
            boxShadow: "0 10px 24px rgba(0,0,0,.4)",
            overflow: "hidden",
          }}
        >
          <Img src={staticFile(portrait)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </div>
      ) : null}
      <div
        style={{
          background: COLORS.mob,
          color: "#ffffff",
          fontFamily: FONT,
          fontWeight: 700,
          fontSize: 28,
          padding: "4px 22px",
          borderRadius: 999,
          boxShadow: "0 6px 16px rgba(0,0,0,.35)",
        }}
      >
        {name}
      </div>
      <div
        style={{
          background: "#ffffff",
          border: `7px dashed ${COLORS.mob}`,
          borderRadius: 30,
          padding: "20px 32px",
          fontFamily: FONT,
          fontWeight: 800,
          fontSize: 48,
          lineHeight: 1.35,
          color: COLORS.ink,
          boxShadow: "0 12px 28px rgba(0,0,0,.4)",
        }}
      >
        {/* 吹き出しと同じく、文で行を分け、文中は文節単位でしか折り返さない */}
        {(shown.match(SENTENCE_RE) || [shown]).map((sent, si) => (
          <div key={si}>
            {toPhrases(sent).map((ph, pi) => (
              <span key={pi} style={{ display: "inline-block" }}>
                {ph}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- デカ文字テロップ

/**
 * 画面いっぱいのデカ文字。ずんだもんがやらかした瞬間に1回だけ使う。
 * 出る瞬間に大きく弾ませ、少し傾けて貼る(まっすぐだと「お知らせ」に見える)。
 */
export const Telop: React.FC<{ text: string; emphasis?: string | null; durationFrames: number }> = ({
  text,
  emphasis,
  durationFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const holdFrames = Math.min(durationFrames, Math.round(2.2 * fps));

  const pop = interpolate(frame, [0, Math.round(0.18 * fps)], [0.55, 1], {
    easing: Easing.out(Easing.back(2.2)),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const fade = interpolate(frame, [holdFrames - Math.round(0.3 * fps), holdFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  if (fade <= 0) return null;

  const display = toFullWidthDigits(text);
  const mark = emphasis ? toFullWidthDigits(emphasis) : null;
  const parts = mark && display.includes(mark) ? display.split(mark) : null;

  // 文字数が増えるほど小さくする(1行に収めるため)。
  const size = display.length <= 8 ? 190 : display.length <= 12 ? 150 : 118;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 18,
        opacity: fade,
        transform: `scale(${pop}) rotate(-3deg)`,
        pointerEvents: "none",
      }}
    >
      {/* 黒フチだけでは、でかでかの立ち絵に重なったときに文字が body に埋もれて読みづらい。
          文字幅ぶんの暗いプレートを後ろに敷いて、わざと貼った見た目にする。
          画面幅いっぱいの帯も試したが、両方の立ち絵を横一文字に分断してしまい、
          ニューステロップのようになって寸劇の絵から浮いた(2026-12-15)。 */}
      <div
        style={{
          background: "rgba(0,0,0,0.66)",
          borderRadius: 18,
          borderTop: `6px solid ${COLORS.bad}`,
          borderBottom: `6px solid ${COLORS.bad}`,
          padding: `${Math.round(size * 0.12)}px ${Math.round(size * 0.28)}px`,
          boxShadow: "0 14px 40px rgba(0,0,0,.55)",
          display: "flex",
          justifyContent: "center",
        }}
      >
        <div style={{ ...strokeTextStyle(size), textAlign: "center", whiteSpace: "nowrap" }}>
          {parts ? (
            <>
              {parts[0]}
              <span style={{ color: COLORS.bad }}>{mark}</span>
              {parts.slice(1).join(mark!)}
            </>
          ) : (
            display
          )}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- 画面中央のパネル

// 立ち絵を小さくした「パネル構図」のときに空く中央の範囲。
const CENTER = { left: 460, right: 460, top: 90 } as const;

const PANEL_STYLE: React.CSSProperties = {
  position: "absolute",
  left: CENTER.left,
  right: CENTER.right,
  top: CENTER.top,
  background: COLORS.panel,
  borderRadius: 28,
  border: "4px solid rgba(0,0,0,0.12)",
  boxShadow: "0 14px 40px rgba(0,0,0,0.35)",
  padding: "34px 44px",
  fontFamily: FONT,
  color: COLORS.ink,
  zIndex: 6,
};

// 表示が切り替わった最初のセリフでだけ、ふわっと出す。
// 同じ表示が何セリフも続く間は Sequence ごとに作り直されるので、active=false を渡して
// アニメーションを止める(セリフのたびにフェードし直すのを防ぐ)。
const useAppear = (active: boolean): number => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!active) return 1;
  return interpolate(frame, [0, Math.round(0.25 * fps)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
};

const ImagePanel: React.FC<{ src: string; isNew: boolean }> = ({ src, isNew }) => {
  const a = useAppear(isNew);
  return (
    <div
      style={{
        position: "absolute",
        left: CENTER.left,
        right: CENTER.right,
        top: CENTER.top,
        height: 740,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        opacity: a,
        transform: `scale(${0.94 + 0.06 * a})`,
        zIndex: 6,
      }}
    >
      {/* いらすとやの透過PNGはそのまま置くと背景に埋もれるので、白い台紙を敷いてから乗せる。 */}
      <div
        style={{
          background: "#fff",
          borderRadius: 24,
          padding: 40,
          maxWidth: "100%",
          maxHeight: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 18px 50px rgba(0,0,0,0.5)",
        }}
      >
        <Img
          src={staticFile(src)}
          style={{ maxWidth: "100%", maxHeight: 600, objectFit: "contain", borderRadius: 8 }}
        />
      </div>
    </div>
  );
};

type BulletItem = { text: string; icon?: string | null };

// 「① 〜」のように項目側で番号を振っているときは、行頭の点を出さない(二重になるため)。
const STARTS_WITH_NUMBER = /^[\s]*[①-⑳❶-❿0-9０-９]/;

const BulletsPanel: React.FC<{ items: BulletItem[]; isNew: boolean; newIndex: number }> = ({
  items,
  isNew,
  newIndex,
}) => {
  const panel = useAppear(isNew);
  const item = useAppear(newIndex >= 0);
  return (
    <div style={{ ...PANEL_STYLE, opacity: panel, transform: `translateY(${(1 - panel) * 16}px)` }}>
      {items.map((b, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            // 折り返した項目でも点(アイコン)が1行目の高さに来るようにする。
            // center にすると2行の項目で点が真ん中に浮いて、箇条書きに見えなくなる。
            alignItems: "flex-start",
            gap: 18,
            fontSize: 46,
            fontWeight: 700,
            lineHeight: 1.35,
            marginTop: i === 0 ? 0 : 22,
            opacity: i === newIndex && !isNew ? item : 1,
          }}
        >
          {b.icon ? (
            <Img
              src={staticFile(b.icon)}
              style={{ width: 64, height: 64, objectFit: "contain", flexShrink: 0 }}
            />
          ) : STARTS_WITH_NUMBER.test(b.text) ? null : (
            <span style={{ color: COLORS.bad }}>・</span>
          )}
          <span>
            {toPhrases(b.text).map((ph, pi) => (
              <span key={pi} style={{ display: "inline-block" }}>
                {ph}
              </span>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
};

type MoneyItem = { label: string; value: string; tone: "good" | "bad" | "plain" };

const toneColor = (tone: MoneyItem["tone"]): string =>
  tone === "bad" ? COLORS.bad : tone === "good" ? COLORS.good : COLORS.ink;

/**
 * 金額パネル。ラベル(左)と金額(右)の2列で積み上げる。
 * 金額は台本に書かれた文字列をそのまま出す(ここで計算も整形もしない)。
 * スマホで見られることを前提に、ラベル40px・金額72pxと大きめに取ってある。
 * 入らない場合はフォントを下げるより先に、台本側のラベルを短くすること。
 */
const MoneyPanel: React.FC<{ items: MoneyItem[]; isNew: boolean; newIndex: number }> = ({
  items,
  isNew,
  newIndex,
}) => {
  const panel = useAppear(isNew);
  const row = useAppear(newIndex >= 0);
  return (
    <div style={{ ...PANEL_STYLE, opacity: panel, transform: `translateY(${(1 - panel) * 16}px)` }}>
      {items.map((m, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: 30,
            paddingTop: i === 0 ? 0 : 20,
            marginTop: i === 0 ? 0 : 20,
            borderTop: i === 0 ? "none" : "2px solid rgba(0,0,0,0.12)",
            opacity: i === newIndex && !isNew ? row : 1,
          }}
        >
          {/* ラベルは折り返さない(「買い物に使っ / た合計」になるのを防ぐ)。
              入りきらないほど長いラベルは台本側で短くする。 */}
          <span style={{ fontSize: 38, fontWeight: 700, whiteSpace: "nowrap" }}>{m.label}</span>
          <span
            style={{
              fontSize: 72,
              fontWeight: 900,
              color: toneColor(m.tone),
              whiteSpace: "nowrap",
            }}
          >
            {toFullWidthDigits(m.value)}
          </span>
        </div>
      ))}
    </div>
  );
};

/**
 * グラフパネル。中身の描き分けは graphs.tsx 側。
 * 出るときに0から伸びる(数字が育っていく感じを出すため)。
 */
const GraphPanel: React.FC<{
  kind: GraphKind;
  title: string;
  unit: string;
  items: GraphItem[];
  isNew: boolean;
}> = ({ kind, title, unit, items, isNew }) => {
  const panel = useAppear(isNew);
  return (
    <div style={{ ...PANEL_STYLE, opacity: panel, transform: `translateY(${(1 - panel) * 16}px)` }}>
      <GraphBody kind={kind} title={title} unit={unit} items={items} grow={panel} />
    </div>
  );
};

export type Overlay =
  | { type: "image"; src: string }
  | { type: "bullets"; items: BulletItem[] }
  | { type: "money"; items: MoneyItem[] }
  | { type: "graph"; kind: GraphKind; title: string; unit: string; items: GraphItem[] };

export const CenterOverlay: React.FC<{
  overlay?: Overlay;
  isNew: boolean;
  newIndex: number;
}> = ({ overlay, isNew, newIndex }) => {
  if (!overlay) return null;
  if (overlay.type === "image") return <ImagePanel src={overlay.src} isNew={isNew} />;
  if (overlay.type === "bullets")
    return <BulletsPanel items={overlay.items} isNew={isNew} newIndex={newIndex} />;
  if (overlay.type === "graph")
    return (
      <GraphPanel
        kind={overlay.kind}
        title={overlay.title}
        unit={overlay.unit}
        items={overlay.items}
        isNew={isNew}
      />
    );
  return <MoneyPanel items={overlay.items} isNew={isNew} newIndex={newIndex} />;
};
