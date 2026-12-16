// 台本の `@graph` で出す中央グラフ。
//
// 数字そのものは台本に書かれた値をそのまま使う(ここで計算も丸めもしない)。
// 金額パネル(@money)が「正確な額を読ませる」ためのものなのに対し、こちらは
// 「大小・割合・推移を一目で分からせる」ための絵。どちらを使うかは台本側で選ぶ。

import React from "react";
import { COLORS, GRAPH_MIN_FONT, toPhrases } from "./theme";

export type GraphItem = { label: string; value: number; tone: "good" | "bad" | "plain" };
export type GraphKind = "bar" | "stack" | "line" | "donut";

// 文字サイズは GRAPH_MIN_FONT(theme.ts) を下限にする。
// 32px を切ると、動画で見たときに金額が読めない(2026-12-16に実機で確認)。

/** パネルの内側の幅 (1920 - CENTER.left(460) - CENTER.right(460) - padding 44*2)。 */
const GRAPH_W = 1920 - 460 - 460 - 44 * 2;

/** 系列色。tone が付いた項目だけ赤(痛い)/緑(得)で上書きする。 */
const SERIES = ["#3b7dd8", "#e8a33d", "#6b5bd6", "#2f9e5f", "#d8653b"];

const colorAt = (i: number, tone: GraphItem["tone"]): string =>
  tone === "bad" ? COLORS.bad : tone === "good" ? COLORS.good : SERIES[i % SERIES.length];

const fmt = (v: number, unit: string): string =>
  Math.round(v).toLocaleString("en-US") + unit;

// タイトルは文節単位でしか折り返さない。
// 「〜の総額(残高100万 / 円・年18.0%)」のように括弧や語の途中で割れると読みにくい。
const Title: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ fontSize: 36, fontWeight: 800, color: COLORS.ink, opacity: 0.8, marginBottom: 22 }}>
    {toPhrases(text).map((ph, i) => (
      <span key={i} style={{ display: "inline-block" }}>
        {ph}
      </span>
    ))}
  </div>
);

/** 横棒。金額を並べて「どれが大きいか」を一目で見せる。 */
const BarGraph: React.FC<{ items: GraphItem[]; unit: string; grow: number }> = ({
  items,
  unit,
  grow,
}) => {
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 1);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {items.map((it, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 230, fontSize: 32, fontWeight: 700, whiteSpace: "nowrap" }}>
            {it.label}
          </div>
          <div
            style={{
              flex: 1,
              height: 56,
              background: "rgba(0,0,0,0.07)",
              borderRadius: 12,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: (Math.abs(it.value) / max) * 100 * grow + "%",
                height: "100%",
                background: colorAt(i, it.tone),
                borderRadius: 12,
              }}
            />
          </div>
          <div
            style={{
              width: 270,
              textAlign: "right",
              fontSize: 40,
              fontWeight: 900,
              whiteSpace: "nowrap",
              color: colorAt(i, it.tone),
            }}
          >
            {fmt(it.value, unit)}
          </div>
        </div>
      ))}
    </div>
  );
};

/** 積み上げ。合計を100%とした内訳を1本の帯で見せる。 */
const StackGraph: React.FC<{ items: GraphItem[]; unit: string; grow: number }> = ({
  items,
  unit,
  grow,
}) => {
  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  return (
    <>
      <div
        style={{
          display: "flex",
          height: 96,
          borderRadius: 14,
          overflow: "hidden",
          background: "rgba(0,0,0,0.07)",
        }}
      >
        {items.map((it, i) => {
          const pct = (it.value / total) * 100;
          return (
            <div
              key={i}
              style={{
                width: pct * grow + "%",
                background: colorAt(i, it.tone),
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontSize: 36,
                fontWeight: 900,
                overflow: "hidden",
                whiteSpace: "nowrap",
              }}
            >
              {pct >= 14 ? Math.round(pct) + "%" : ""}
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "14px 36px", marginTop: 24 }}>
        {items.map((it, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 32 }}>
            <span
              style={{ width: 26, height: 26, borderRadius: 7, background: colorAt(i, it.tone) }}
            />
            <span style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{it.label}</span>
            <span style={{ fontWeight: 900, color: colorAt(i, it.tone), whiteSpace: "nowrap" }}>
              {fmt(it.value, unit)}
            </span>
          </div>
        ))}
      </div>
    </>
  );
};

/** 折れ線。月ごと・年ごとの推移を見せる。最後の点だけ数字を添える。 */
const LineGraph: React.FC<{ items: GraphItem[]; unit: string; grow: number }> = ({
  items,
  unit,
  grow,
}) => {
  const W = GRAPH_W;
  const H = 330;
  const padL = 40;
  const padR = 40;
  const padT = 40;
  const padB = 56;
  const max = Math.max(...items.map((i) => i.value), 1);
  const x = (i: number) => padL + ((W - padL - padR) * i) / Math.max(1, items.length - 1);
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / max);

  // grow に合わせて左から順に線を伸ばす。
  const shown = Math.max(1, Math.ceil(items.length * grow));
  const visible = items.slice(0, shown);
  const pts = visible.map((it, i) => x(i) + "," + y(it.value)).join(" ");
  const last = visible[visible.length - 1];
  const lineColor = colorAt(items.length - 1, items[items.length - 1].tone);

  return (
    <svg width={W} height={H} style={{ display: "block" }}>
      {[0, 0.5, 1].map((r) => (
        <line
          key={r}
          x1={padL}
          x2={W - padR}
          y1={y(max * r)}
          y2={y(max * r)}
          stroke="rgba(0,0,0,0.12)"
          strokeWidth={2}
        />
      ))}
      <polyline
        points={pts}
        fill="none"
        stroke={lineColor}
        strokeWidth={7}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {visible.map((it, i) => (
        <circle key={i} cx={x(i)} cy={y(it.value)} r={9} fill={lineColor} />
      ))}
      {items.map((it, i) =>
        i === 0 || i === items.length - 1 || items.length <= 6 ? (
          <text
            key={"lab" + i}
            x={x(i)}
            y={H - 16}
            textAnchor={i === 0 ? "start" : i === items.length - 1 ? "end" : "middle"}
            fontSize={GRAPH_MIN_FONT}
            fontWeight={700}
            fill="rgba(0,0,0,0.6)"
          >
            {it.label}
          </text>
        ) : null
      )}
      {last ? (
        <text
          x={Math.min(x(shown - 1) + 10, W - padR)}
          y={Math.max(y(last.value) - 22, 36)}
          textAnchor="end"
          fontSize={42}
          fontWeight={900}
          fill={lineColor}
        >
          {fmt(last.value, unit)}
        </text>
      ) : null}
    </svg>
  );
};

/** ドーナツ。2〜4項目の構成比を見せる。 */
const DonutGraph: React.FC<{ items: GraphItem[]; unit: string; grow: number }> = ({
  items,
  unit,
  grow,
}) => {
  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  const R = 120;
  const C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 56 }}>
      <svg width={320} height={320} viewBox="0 0 320 320" style={{ flexShrink: 0 }}>
        <g transform="rotate(-90 160 160)">
          <circle cx={160} cy={160} r={R} fill="none" stroke="rgba(0,0,0,0.07)" strokeWidth={56} />
          {items.map((it, i) => {
            const frac = (it.value / total) * grow;
            const el = (
              <circle
                key={i}
                cx={160}
                cy={160}
                r={R}
                fill="none"
                stroke={colorAt(i, it.tone)}
                strokeWidth={56}
                strokeDasharray={C * frac + " " + C}
                strokeDashoffset={-C * acc}
              />
            );
            acc += frac;
            return el;
          })}
        </g>
      </svg>
      <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
        {items.map((it, i) => (
          <div key={i} style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: colorAt(i, it.tone),
                alignSelf: "center",
              }}
            />
            <span style={{ fontSize: 32, fontWeight: 700, whiteSpace: "nowrap" }}>{it.label}</span>
            <span
              style={{
                fontSize: 44,
                fontWeight: 900,
                color: colorAt(i, it.tone),
                whiteSpace: "nowrap",
              }}
            >
              {Math.round((it.value / total) * 100)}%
            </span>
            <span
              style={{ fontSize: GRAPH_MIN_FONT, opacity: 0.75, whiteSpace: "nowrap" }}
            >
              {fmt(it.value, unit)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

/** 種類ごとに描き分ける本体。枠(パネル)は呼び出し側が持つ。 */
export const GraphBody: React.FC<{
  kind: GraphKind;
  title: string;
  unit: string;
  items: GraphItem[];
  grow: number;
}> = ({ kind, title, unit, items, grow }) => (
  <>
    <Title text={title} />
    {kind === "bar" ? <BarGraph items={items} unit={unit} grow={grow} /> : null}
    {kind === "stack" ? <StackGraph items={items} unit={unit} grow={grow} /> : null}
    {kind === "line" ? <LineGraph items={items} unit={unit} grow={grow} /> : null}
    {kind === "donut" ? <DonutGraph items={items} unit={unit} grow={grow} /> : null}
  </>
);
