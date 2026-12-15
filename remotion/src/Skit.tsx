import React from "react";
import { z } from "zod";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useVideoConfig } from "remotion";
import { SkitCharacter, type CharLayout } from "./skit/characters";
import { Background, SceneCut, useCamera, type CameraMove } from "./skit/stage";
import { CenterOverlay, SpeechBubble, Telop, VoiceCaption, type Overlay } from "./skit/overlays";
import { FONT, SIDE_OF, colorOf, MOB_PORTRAITS, type Emotion, type Speaker } from "./skit/theme";

// build_scene.py が台本から作る JSON をそのまま受け取る。
const bulletItemSchema = z.object({ text: z.string(), icon: z.string().nullable().optional() });

const moneyItemSchema = z.object({
  label: z.string(),
  value: z.string(),
  tone: z.enum(["good", "bad", "plain"]).default("plain"),
});

const overlaySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("image"), src: z.string() }),
  z.object({ type: z.literal("bullets"), items: z.array(bulletItemSchema) }),
  z.object({ type: z.literal("money"), items: z.array(moneyItemSchema) }),
]);

const emotionSchema = z.enum(["normal", "happy", "surprised", "sad", "angry"]);

const lineSchema = z.object({
  // "mob" = 立ち絵なしの声のみの役(天の声・妻・同僚など)。name に表示名が入る。
  speaker: z.enum(["zundamon", "metan", "mob"]),
  name: z.string(),
  text: z.string(),
  audio: z.string(), // public/ からの相対パス
  duration: z.number(), // 秒
  emotion: emotionSchema.default("normal"),
  bg: z.string(), // そのセリフ時点の背景 (public/ からの相対パス)
  bgm: z.string().optional(), // そのセリフ時点のBGM (public/ からの相対パス)
  camera: z.enum(["drift", "zoom", "wide", "shake", "zoomSolo"]).default("drift"),
  telop: z.object({ text: z.string(), emphasis: z.string().nullable().optional() }).optional(),
  se: z.string().optional(), // public/ からの相対パス
  overlay: overlaySchema.optional(),
});

export const skitSchema = z.object({
  bg: z.string(), // 最初の背景 (台本に @scene が無いときはこれだけを使う)
  bgVolume: z.number().default(0.18),
  bgm: z.string().optional(), // 既定のBGM (最初の @bgm より前で鳴らす曲)
  bgmVolume: z.number().default(0.0768),
  // 誰も喋る前の立ち絵の表情。
  initialZundamonEmotion: emotionSchema.default("normal"),
  initialMetanEmotion: emotionSchema.default("normal"),
  lines: z.array(lineSchema),
});

export type SkitProps = z.infer<typeof skitSchema>;

export const defaultProps: SkitProps = {
  bg: "",
  bgVolume: 0.18,
  bgmVolume: 0.0768,
  initialZundamonEmotion: "normal",
  initialMetanEmotion: "normal",
  lines: [],
};

export const getTotalDurationInSeconds = (lines: SkitProps["lines"]): number =>
  lines.reduce((sum, l) => sum + l.duration, 0);

// ---------------------------------------------------------------- 立ち絵の構図
//
// 大きさは話者交代では変えない(しゃべるたびに伸び縮みするとちらついて見える、
// 2026-12-15にユーザー指摘で変更)。変わるのは中央にパネル(@image / @bullet /
// @money)を出すかどうかだけ。誰が喋っているかは吹き出し・表情・口パクで示す。
//
// 「でかでか構図」はキャラの全身を画面の高さいっぱいに描き、脚を画面下端の外に
// 沈めて見切れさせる(顔を大きく見せるため)。bottomOffset が負の値なのはそのため。
// sideOffset を大きく負にすると顔が画面端で切れる。聞き役を -170 にしたら、めたんの
// 顔が左端で半分切れた(2026-12-15、実際に書き出して気づいた)。見切れさせるのは
// 脚(bottomOffset)だけにして、左右は体の端が少しはみ出す程度にとどめる。
const LAYOUT: Record<"big" | "panel", CharLayout> = {
  big: { height: 1120, sideOffset: -50, bottomOffset: -235 },
  panel: { height: 730, sideOffset: -20, bottomOffset: -80 },
};

const layoutFor = (hasPanel: boolean): CharLayout => (hasPanel ? LAYOUT.panel : LAYOUT.big);

type Seg = {
  line: SkitProps["lines"][number];
  start: number;
  dur: number;
  zundamonEmotion: Emotion;
  metanEmotion: Emotion;
  startle: Record<Speaker, boolean>;
  layout: Record<Speaker, CharLayout>;
  prevLayout: Record<Speaker, CharLayout>;
  sceneChanged: boolean;
  isNewOverlay: boolean;
  newIndex: number;
  cameraAnchorSide: "left" | "right" | null;
};

const EmptyNotice: React.FC = () => (
  <AbsoluteFill
    style={{
      background: "#11131a",
      color: "#fff",
      fontFamily: FONT,
      alignItems: "center",
      justifyContent: "center",
      textAlign: "center",
      gap: 24,
    }}
  >
    <div style={{ fontSize: 64, fontWeight: 900 }}>台本が渡されていません</div>
    <div style={{ fontSize: 34, fontWeight: 600, opacity: 0.8, lineHeight: 1.6 }}>
      build_scene.py で作った JSON を --props で渡してください
      <br />
      npx remotion studio なら、右の props 欄に public/data/&lt;スラッグ&gt;.json を貼る
    </div>
  </AbsoluteFill>
);

export const Skit: React.FC<SkitProps> = ({
  bg,
  bgVolume,
  bgm,
  bgmVolume,
  initialZundamonEmotion,
  initialMetanEmotion,
  lines,
}) => {
  const { fps } = useVideoConfig();

  if (lines.length === 0) return <EmptyNotice />;

  // 聞いている側の表情は、その人が最後に喋ったときのものを残す
  // (ずっと真顔で突っ立っているより会話らしく見えるため)。
  let lastZundamon: Emotion = initialZundamonEmotion;
  let lastMetan: Emotion = initialMetanEmotion;
  let prevLayout: Record<Speaker, CharLayout> = {
    zundamon: layoutFor(false),
    metan: layoutFor(false),
  };
  // zoomSolo(自分語り)の寄り先は、このセリフの話者ではなく「独白を始めた方」に
  // 固定する。相方が一言だけ相槌を挟む行にも zoomSolo が付くことがあるため、
  // そのときは寄り先を据え置く(コマごとに話者側へ振れ直すと独白の最中にカメラが
  // 揺れ戻ってしまう)。zoomSolo 以外のカメラ値が来たら連続は途切れたとみなす。
  let zoomSoloAnchor: "left" | "right" | null = null;

  // セリフの開始フレームは、秒の累計を先に全部出してから丸める。セリフごとに
  // 個別に Math.round すると隣り合う Sequence の境界が1フレームずれ、その1フレーム
  // だけ誰も描画されない隙間ができてチカつく(本紹介チャンネルで踏んだ罠)。
  const boundaries = [0];
  let acc = 0;
  for (const l of lines) {
    acc += l.duration;
    boundaries.push(Math.round(acc * fps));
  }

  const segs: Seg[] = lines.map((line, i) => {
    const prev = i > 0 ? lines[i - 1] : undefined;
    const prevZ = lastZundamon;
    const prevM = lastMetan;

    // "mob"(立ち絵なし)の行では、聞き役2人の表情はどちらも変えずに持ち越す。
    if (line.speaker === "zundamon") lastZundamon = line.emotion;
    else if (line.speaker === "metan") lastMetan = line.emotion;

    if (line.camera === "zoomSolo") {
      if (zoomSoloAnchor === null) {
        zoomSoloAnchor =
          line.speaker === "zundamon" || line.speaker === "metan" ? SIDE_OF[line.speaker] : "right";
      }
    } else {
      zoomSoloAnchor = null;
    }
    const cameraAnchorSide = zoomSoloAnchor;

    const hasPanel = !!line.overlay;
    const charLayout = layoutFor(hasPanel);
    const layout: Record<Speaker, CharLayout> = { zundamon: charLayout, metan: charLayout };

    // 中央の表示は複数セリフにまたがるので、「このセリフで新しく出たのか」を判定する。
    const isNewOverlay = !!line.overlay && (!prev?.overlay || prev.overlay.type !== line.overlay.type);
    let newIndex = -1;
    if (line.overlay?.type === "bullets" || line.overlay?.type === "money") {
      const prevLen =
        prev?.overlay?.type === line.overlay.type ? (prev.overlay as { items: unknown[] }).items.length : 0;
      if (line.overlay.items.length > prevLen) newIndex = line.overlay.items.length - 1;
    }

    const seg: Seg = {
      line,
      start: boundaries[i],
      dur: boundaries[i + 1] - boundaries[i],
      zundamonEmotion: lastZundamon,
      metanEmotion: lastMetan,
      // 「驚き」に変わった瞬間だけ跳ねる(驚きが続く間ずっと跳ね続けないように)。
      startle: {
        zundamon: lastZundamon === "surprised" && prevZ !== "surprised",
        metan: lastMetan === "surprised" && prevM !== "surprised",
      },
      layout,
      prevLayout,
      sceneChanged: !!prev && prev.bg !== line.bg,
      isNewOverlay,
      newIndex,
      cameraAnchorSide,
    };
    prevLayout = layout;
    return seg;
  });

  // BGMは曲が同じセリフをひとまとまりにして、その区間ぶんを1本として鳴らす。
  // セリフごとに鳴らし直すと、曲が毎回頭から再生されてぶつ切りになる。
  const bgmRuns: { src: string; start: number; dur: number }[] = [];
  for (const seg of segs) {
    const src = seg.line.bgm ?? bgm;
    if (!src) continue;
    const last = bgmRuns[bgmRuns.length - 1];
    if (last && last.src === src && last.start + last.dur === seg.start) {
      last.dur += seg.dur;
    } else {
      bgmRuns.push({ src, start: seg.start, dur: seg.dur });
    }
  }

  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {bgmRuns.map((run, i) => (
        <Sequence key={`bgm-${i}`} from={run.start} durationInFrames={run.dur}>
          <BgmTrack src={run.src} volume={bgmVolume} durationFrames={run.dur} />
        </Sequence>
      ))}

      {segs.map((seg, i) => (
        <Sequence key={i} from={seg.start} durationInFrames={seg.dur} premountFor={15}>
          <SkitScene seg={seg} index={i} bgVolume={bgVolume} fallbackBg={bg} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

// BGMの1区間。曲の切り替わりでぶつ切りにならないよう、区間の前後0.5秒でフェードする。
// (Remotionの Audio は volume にフレームを受け取る関数を渡せる)
const BgmTrack: React.FC<{ src: string; volume: number; durationFrames: number }> = ({
  src,
  volume,
  durationFrames,
}) => {
  const { fps } = useVideoConfig();
  const fade = Math.min(Math.round(0.5 * fps), Math.floor(durationFrames / 2));
  return (
    <Audio
      src={staticFile(src)}
      loop
      volume={(f) =>
        volume *
        interpolate(f, [0, fade, durationFrames - fade, durationFrames], [0, 1, 1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      }
    />
  );
};

// セリフ1本ぶんの絵。カメラワークは背景と立ち絵にだけ掛け、吹き出し・パネル・
// テロップには掛けない(文字が一緒に揺れると読みづらくなるため)。
const SkitScene: React.FC<{ seg: Seg; index: number; bgVolume: number; fallbackBg: string }> = ({
  seg,
  index,
  bgVolume,
  fallbackBg,
}) => {
  const { line } = seg;
  // "mob"(立ち絵なし)は画面上の体を持たないので、カメラの寄り方向だけ既定値にする。
  const speakerSide: "left" | "right" =
    line.speaker === "zundamon" || line.speaker === "metan" ? SIDE_OF[line.speaker] : "right";
  // zoomSolo の寄り先は seg.cameraAnchorSide (独白を始めた方に固定) を使う。
  // 吹き出しの左右(speakerSide)はこのセリフの話者のまま変えない。
  const camera = useCamera(line.camera as CameraMove, seg.cameraAnchorSide ?? speakerSide, seg.dur);
  const bubbleTop = line.overlay ? 700 : 620;

  return (
    <>
      <Audio src={staticFile(line.audio)} />
      {line.se ? <Audio src={staticFile(line.se)} volume={0.35} /> : null}

      <AbsoluteFill style={camera}>
        <Background bg={line.bg || fallbackBg} volume={bgVolume} />
        <SkitCharacter
          speaker="metan"
          emotion={seg.metanEmotion}
          speaking={line.speaker === "metan"}
          audioSrc={line.audio}
          side="left"
          layout={seg.layout.metan}
          prevLayout={seg.prevLayout.metan}
          blinkOffset={23 + index * 5}
          startle={seg.startle.metan}
          zIndex={line.speaker === "metan" ? 5 : 4}
        />
        <SkitCharacter
          speaker="zundamon"
          emotion={seg.zundamonEmotion}
          speaking={line.speaker === "zundamon"}
          audioSrc={line.audio}
          side="right"
          layout={seg.layout.zundamon}
          prevLayout={seg.prevLayout.zundamon}
          blinkOffset={7 + index * 3}
          startle={seg.startle.zundamon}
          zIndex={line.speaker === "zundamon" ? 5 : 4}
        />
      </AbsoluteFill>

      <CenterOverlay
        overlay={line.overlay as Overlay | undefined}
        isNew={seg.isNewOverlay}
        newIndex={seg.newIndex}
      />
      {line.speaker === "mob" ? (
        <VoiceCaption
          text={line.text}
          name={line.name}
          top={bubbleTop}
          durationFrames={seg.dur}
          portrait={MOB_PORTRAITS[line.name]}
        />
      ) : (
        <SpeechBubble
          text={line.text}
          color={colorOf(line.speaker)}
          side={speakerSide}
          top={bubbleTop}
          durationFrames={seg.dur}
        />
      )}
      {line.telop ? (
        <Telop text={line.telop.text} emphasis={line.telop.emphasis} durationFrames={seg.dur} />
      ) : null}
      {seg.sceneChanged ? <SceneCut /> : null}
    </>
  );
};
