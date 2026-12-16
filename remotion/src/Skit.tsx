import React from "react";
import { z } from "zod";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useVideoConfig } from "remotion";
import { SkitCharacter, MobPortrait, type CharLayout } from "./skit/characters";
import {
  Background,
  SceneCut,
  useCamera,
  type CameraMove,
  type DriftScope,
} from "./skit/stage";
import { CenterOverlay, SpeechBubble, Telop, VoiceCaption, type Overlay } from "./skit/overlays";
import {
  FONT,
  SIDE_OF,
  COLORS,
  ASPECT,
  colorOf,
  MOB_PORTRAITS,
  type Emotion,
  type Speaker,
} from "./skit/theme";

// build_scene.py が台本から作る JSON をそのまま受け取る。
const bulletItemSchema = z.object({ text: z.string(), icon: z.string().nullable().optional() });

const graphItemSchema = z.object({
  label: z.string(),
  value: z.number(),
  tone: z.enum(["good", "bad", "plain"]).default("plain"),
});

const moneyItemSchema = z.object({
  label: z.string(),
  value: z.string(),
  tone: z.enum(["good", "bad", "plain"]).default("plain"),
});

const overlaySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("image"), src: z.string() }),
  z.object({ type: z.literal("bullets"), items: z.array(bulletItemSchema) }),
  z.object({ type: z.literal("money"), items: z.array(moneyItemSchema) }),
  z.object({
    type: z.literal("graph"),
    kind: z.enum(["bar", "stack", "line", "donut"]),
    title: z.string(),
    unit: z.string().default("円"),
    items: z.array(graphItemSchema),
  }),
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
  // @exit: このセリフで画面外へ去る役名(話者名と同じ綴り)
  exit: z.string().optional(),
  overlay: overlaySchema.optional(),
});

export const skitSchema = z.object({
  bg: z.string(), // 最初の背景 (台本に @scene が無いときはこれだけを使う)
  bgVolume: z.number().default(0.18),
  bgm: z.string().optional(), // 既定のBGM (最初の @bgm より前で鳴らす曲)
  // 立ち絵が場面の途中からスライドインするときに鳴らす効果音。build_scene.py が常に入れる。
  entranceSe: z.string().optional(),
  // 立ち絵が画面外へ消えるときに鳴らす効果音。
  exitSe: z.string().optional(),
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
const LAYOUT: Record<
  "duo" | "duoPanel" | "solo" | "soloPanel" | "trio" | "trioPanel",
  CharLayout
> = {
  // 2人が会話している場面。腰から上くらいが入る大きさ。
  duo: { height: 1320, sideOffset: 20, bottomOffset: -400 },
  // 3人並ぶとき。2人のときより小さくして左右へ逃がし、真ん中にもう1人ぶんを空ける。
  trio: { height: 1150, sideOffset: -40, bottomOffset: -330 },
  trioPanel: { height: 1150, sideOffset: -300, bottomOffset: -640 },
  // パネルがあるときも**キャラの大きさは変えない**(小さくすると紙芝居に戻る。
  // 2026-12-16にユーザー指摘)。代わりに下へ沈めて、中央上にパネルの場所を空ける。
  duoPanel: { height: 1320, sideOffset: -260, bottomOffset: -700 },
  // その場面に1人しかいないとき(一人語り)は画面中央に大きく置く。
  // 端に小さく立っていると紙芝居に見えるため。
  solo: { height: 1600, sideOffset: 0, bottomOffset: -600, center: true },
  // 一人語り + 中央パネルのときも大きさは据え置き、右へ寄せて深く沈める。
  soloPanel: { height: 1600, sideOffset: -420, bottomOffset: -950 },
};

// いらすとやのモブ(同僚など)は顔だけの素材なので、床に立たせると小人に見える。
// **ずんだもんの顔と同じ高さに顔が来るように**浮かせて置き、吹き出しはその下に出す。
const PORTRAIT_H = 620;
/** 顔画像モブの画面端からの距離。立ち絵と同じくらいの間隔で並ぶように決めてある。 */
const PORTRAIT_SIDE = 160;
/** 立ち絵の上端から 23.5% あたりが顔の中心。そこに合わせた bottom を返す。 */
const portraitBottom = (lay: CharLayout): number => {
  const topY = 1080 - lay.bottomOffset - lay.height;
  const faceY = topY + lay.height * 0.235;
  return Math.round(1080 - (faceY + PORTRAIT_H / 2));
};

/** 画面にいる人数(1/2/3)と、中央が埋まっているかで構図を選ぶ。 */
const layoutFor = (hasPanel: boolean, figures: number): CharLayout => {
  if (figures >= 3) return hasPanel ? LAYOUT.trioPanel : LAYOUT.trio;
  if (figures === 1) return hasPanel ? LAYOUT.soloPanel : LAYOUT.solo;
  return hasPanel ? LAYOUT.duoPanel : LAYOUT.duo;
};

type Seg = {
  line: SkitProps["lines"][number];
  start: number;
  dur: number;
  zundamonEmotion: Emotion;
  metanEmotion: Emotion;
  startle: Record<Speaker, boolean>;
  // そのセリフの時点で、その立ち絵を画面に出すか。
  // まだ一度も喋っていないキャラは出さない(めたんが解説パートで初登場する回で、
  // 冒頭のコンビニやモールに最初から立っているのを防ぐ)。
  visible: Record<Speaker, boolean>;
  // 立ち絵を左右どちらに置くか。一人語り+パネルのときだけ右に寄せるので、
  // SIDE_OF の既定から外れることがある。
  charSide: Record<Speaker, "left" | "right">;
  /** `drift` を場面単位で連続させるための情報。 */
  drift: DriftScope;
  /** 顔画像を持つモブ役(同僚など)。その場面にいるあいだ立たせる。 */
  portrait: {
    src: string;
    side: "left" | "right";
    speaking: boolean;
    /** 3人並ぶときは画面中央に置く */
    center: boolean;
  } | null;
  /**
   * このセリフで**画面に入ってくる**キャラ。場面の途中から加わったときだけ true。
   * 画面外からスライドインして、登場の効果音が鳴る。
   * 場面の頭から喋っているキャラは「最初からそこにいる」扱いなので false。
   */
  entering: { zundamon: boolean; metan: boolean; portrait: boolean };
  /**
   * このセリフで**画面外へ出ていく**キャラ。
   *
   * 退場するのは「**その場面の途中から入ってきた人**」だけ。立ち寄っただけなので、
   * 用が済んだら帰る。場面の頭からいる人(その場の主)は黙っていても消さない。
   * ずんだもん・めたん・あんこもん、誰でも対象になる(入ってきたかどうかで決まる)。
   */
  exiting: { zundamon: boolean; metan: boolean; portrait: boolean };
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
  entranceSe,
  exitSe,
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
    zundamon: layoutFor(false, 2),
    metan: layoutFor(false, 2),
  };
  // zoomSolo(自分語り)の寄り先は、このセリフの話者ではなく「独白を始めた方」に
  // 固定する。相方が一言だけ相槌を挟む行にも zoomSolo が付くことがあるため、
  // そのときは寄り先を据え置く(コマごとに話者側へ振れ直すと独白の最中にカメラが
  // 揺れ戻ってしまう)。zoomSolo 以外のカメラ値が来たら連続は途切れたとみなす。
  let zoomSoloAnchor: "left" | "right" | null = null;

  // 立ち絵を出すかどうかは**場面(@scene)単位**で決める。
  // 同じ背景が続く区間をひとつの場面とみなし、その場面で一度でも喋ったキャラだけを
  // 場面のあいだずっと出す。場面が変わったら出し直す。
  //   - 冒頭のモールにめたんが立っている、を防ぐ(めたんはそこで喋らない)
  //   - 会話の途中で相方が消える、も防ぐ(同じ場面のあいだは出たままなので)
  //   - 場面が変われば、その場面にいないキャラは残らない
  const sceneVisible: Record<Speaker, boolean>[] = new Array(lines.length);
  const scenePortraitName: (string | null)[] = new Array(lines.length);
  const sceneEntering: { zundamon: boolean; metan: boolean; portrait: boolean }[] =
    new Array(lines.length);
  const sceneExiting: { zundamon: boolean; metan: boolean; portrait: boolean }[] =
    new Array(lines.length);
  /** 各セリフが属する場面(同じ背景が続く区間)の [最初の行, 最後の行]。 */
  const sceneRange: [number, number][] = new Array(lines.length);
  for (let s = 0; s < lines.length; ) {
    let e = s;
    while (e + 1 < lines.length && (lines[e + 1].bg ?? "") === (lines[s].bg ?? "")) e++;
    // その場面で誰が「何行目から何行目まで」喋るか。立ち絵はそのあいだ出す。
    let fz = -1;
    let lz = -1;
    let fm = -1;
    let lm = -1;
    let fp = -1;
    let lp = -1;
    let mob: string | null = null;
    for (let k = s; k <= e; k++) {
      const sp = lines[k].speaker;
      if (sp === "zundamon") {
        if (fz < 0) fz = k;
        lz = k;
      } else if (sp === "metan") {
        if (fm < 0) fm = k;
        lm = k;
      } else if (sp === "mob" && MOB_PORTRAITS[lines[k].name]) {
        if (fp < 0) {
          fp = k;
          mob = lines[k].name;
        }
        if (lines[k].name === mob) lp = k;
      }
    }

    // 退場する行は**台本の `@exit` だけ**で決める。
    //
    // 以前は「最後に喋った次の行で帰る」と推測していたが、黙ったまま最後まで
    // その場にいる演出は普通にあるので、推測で消すと勝手に居なくなる
    // (2026-12-16にユーザー指摘)。**指示が無ければ誰も去らない。**
    // 登場(スライドイン)は指示不要のままで、最初に喋った行から自動で入る。
    const exitFor = (role: string, from: number): number => {
      if (from < 0) return -1;
      for (let k = from; k <= e; k++) if (lines[k].exit === role) return k;
      return -1;
    };
    const exZ = exitFor("ずんだもん", fz);
    const exM = exitFor("四国めたん", fm);
    const exitAt = mob ? exitFor(mob, fp) : -1;
    for (let k = s; k <= e; k++) {
      sceneRange[k] = [s, e];
      sceneVisible[k] = {
        zundamon: fz >= 0 && k >= fz && (exZ < 0 || k <= exZ),
        metan: fm >= 0 && k >= fm && (exM < 0 || k <= exM),
      };
      // 退場する行までは出したまま(その行でスライドアウトする)。
      const portraitOn = fp >= 0 && k >= fp && (exitAt < 0 || k <= exitAt);
      scenePortraitName[k] = portraitOn ? mob : null;

      // 場面の頭から喋っているキャラは「最初からいた」のでスライドさせない。
      sceneEntering[k] = {
        zundamon: k === fz && fz !== s,
        metan: k === fm && fm !== s,
        portrait: k === fp && fp !== s,
      };
      sceneExiting[k] = { zundamon: k === exZ, metan: k === exM, portrait: k === exitAt };
    }
    s = e + 1;
  }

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

    const visible = sceneVisible[i];
    const portraitName = scenePortraitName[i];
    const portraitSrc = portraitName ? MOB_PORTRAITS[portraitName] : undefined;
    // 顔付きモブも「画面にいる人」として数える。
    const figures =
      Number(visible.zundamon) + Number(visible.metan) + (portraitSrc ? 1 : 0);
    const soloScene = figures === 1;
    // 画面中央が「長く」埋まる行だけ、立ち絵を中央から退かす。
    //   - パネル(@image/@bullet/@money/@graph): 説明図は数秒出たままになる
    //   - 顔を持たないモブ(天の声)のキャプション: 画面中央に出る
    // **テロップでは退かさない。** 2.2秒で消える一瞬の演出なので、キャラを中央に
    // どーんと置いたままデカ文字を重ねた方が驚きが伝わる(2026-12-16にユーザー指摘)。
    // 代わりに吹き出しをテロップより下へ逃がす(bubbleTop)。
    const hasPanel =
      !!line.overlay || (line.speaker === "mob" && !MOB_PORTRAITS[line.name]);
    const charLayout = layoutFor(hasPanel, figures);
    const layout: Record<Speaker, CharLayout> = { zundamon: charLayout, metan: charLayout };
    // 一人語り + パネルのときだけ、中央のパネルを避けて右に寄せる。
    const charSide: Record<Speaker, "left" | "right"> = soloScene && hasPanel
      ? { zundamon: "right", metan: "right" }
      : { zundamon: SIDE_OF.zundamon, metan: SIDE_OF.metan };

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
      visible,
      charSide,
      drift: (() => {
        const [ss, se] = sceneRange[i];
        const first = lines[ss];
        return {
          offset: boundaries[i] - boundaries[ss],
          total: boundaries[se + 1] - boundaries[ss],
          side:
            first.speaker === "zundamon" || first.speaker === "metan"
              ? SIDE_OF[first.speaker]
              : "right",
        } as DriftScope;
      })(),
      entering: sceneEntering[i],
      exiting: sceneExiting[i],
      portrait: portraitSrc
        ? {
            src: portraitSrc,
            // 立ち絵が立っていない方の側に置く(ずんだもんは右なので、ふつう左)。
            // 3人のときは真ん中。2人なら立ち絵が立っていない側。
            side: visible.zundamon ? "left" : "right",
            center: figures >= 3,
            speaking: line.speaker === "mob" && line.name === portraitName,
          }
        : null,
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
          <SkitScene
            seg={seg}
            index={i}
            bgVolume={bgVolume}
            fallbackBg={bg}
            entranceSe={entranceSe}
            exitSe={exitSe}
          />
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
const SkitScene: React.FC<{
  seg: Seg;
  index: number;
  bgVolume: number;
  fallbackBg: string;
  entranceSe?: string;
  exitSe?: string;
}> = ({
  seg,
  index,
  bgVolume,
  fallbackBg,
  entranceSe,
  exitSe,
}) => {
  const { line } = seg;
  // "mob"(立ち絵なし)は画面上の体を持たないので、カメラの寄り方向だけ既定値にする。
  const speakerSide: "left" | "right" =
    line.speaker === "zundamon" || line.speaker === "metan" ? SIDE_OF[line.speaker] : "right";
  // zoomSolo の寄り先は seg.cameraAnchorSide (独白を始めた方に固定) を使う。
  // 吹き出しの左右(speakerSide)はこのセリフの話者のまま変えない。
  // **テロップが出ている行では寄らない。** デカ文字が拡大と一緒に動くと読みづらい
  // (2026-12-16にユーザー指摘)。台本に `@camera: zoom` と書かれていても drift に
  // 落とす。`shake` は残す — 大きめの衝撃を受けたときの表現として効くため。
  const rawMove = line.camera as CameraMove;
  const cameraMove: CameraMove =
    line.telop && (rawMove === "zoom" || rawMove === "zoomSolo") ? "drift" : rawMove;
  const camera = useCamera(
    cameraMove,
    seg.cameraAnchorSide ?? speakerSide,
    seg.dur,
    seg.drift
  );
  // 吹き出しの位置は立ち絵の構図に合わせる。
  //  - 高さ: 一人語り(中央に特大)は 540(あごより下・胸の横)。固定値 620 のままだと
  //    吹き出しが腰の横に取り残されて、誰が喋っているのか結びつかない。
  //    テロップが出る行は 800 まで下げる(デカ文字と重ねない)。
  //  - 左右: 画面端ではなく**中央寄り**に置く。右に立つキャラなら口の左下、
  //    左に立つキャラなら口の右下に来るようにする(2026-12-16にユーザー指摘)。
  const lay = seg.layout.zundamon; // 2人とも同じ構図を使うので代表でよい
  const centerSolo = lay.center === true;

  // 吹き出しの位置。画面端からの固定値だと、立ち絵の大きさを変えたときに
  // 話し手の顔を覆ったり、逆に遠くへ取り残されたりする。構図から決める。
  //
  //  - 立ち絵とは**少し重なってよい**。完全に避けると画面の端に寄りすぎて、
  //    誰が喋っているのか分かりにくくなる(2026-12-16にユーザー指摘)。
  //  - ただし**顔は隠さない**。縦位置で逃がす。
  let bubbleBottom: number;
  let bubbleInset: number;
  let bubbleMaxWidth = 1180;
  let bubbleCenterX = false;

  if (line.overlay) {
    // 中央にパネルがあるときは、その下。キャラは外へ寄っているので端寄りでよい。
    bubbleBottom = 100;
    bubbleInset = 80;
  } else if (line.telop) {
    // デカ文字の下。テロップもキャラも画面中央なので、吹き出しも**横中央にそろえる**。
    // 端からの距離で置くと、セリフが短いときだけその端に寄ってしまう。
    bubbleBottom = 70;
    bubbleInset = 80;
    bubbleCenterX = true;
  } else if (line.speaker === "mob" && seg.portrait) {
    // 顔画像のモブ。**高さも横位置も立ち絵と同じ決め方にそろえる**
    // (2026-12-16にユーザー指摘。ずんだもんの吹き出しだけ高くて不揃いだった)。
    // 顔はずんだもんの顔の高さまで上げてあるので、同じ bottom でも顔は隠れない。
    bubbleBottom = 250;
    bubbleInset = Math.round(PORTRAIT_SIDE + PORTRAIT_H * 0.42);
  } else if (centerSolo) {
    // 中央に特大で立っているとき。口の斜め下(本人の内側)に、少し重ねて出す。
    // ずんだもん(右のキャラ)なら左下、めたん(左のキャラ)なら右下になる。
    bubbleBottom = 210;
    bubbleInset = 850;
    bubbleMaxWidth = 860;
  } else {
    // 通常の2人構図。立ち絵の幅の4割ほど重ねる。
    bubbleBottom = 250;
    const sp = line.speaker === "metan" ? "metan" : "zundamon";
    const w = Math.round(lay.height * ASPECT[sp]);
    bubbleInset = Math.max(80, Math.round(lay.sideOffset + w * 0.42));
  }

  return (
    <>
      <Audio src={staticFile(line.audio)} />
      {line.se ? <Audio src={staticFile(line.se)} volume={0.35} /> : null}
      {/* 場面の途中からキャラが入ってくる行では、登場の効果音を自動で鳴らす。
          台本の @se とは別枠なので、作者が書かなくてよい。 */}
      {entranceSe &&
      (seg.entering.zundamon || seg.entering.metan || seg.entering.portrait) ? (
        <Audio src={staticFile(entranceSe)} volume={0.4} />
      ) : null}
      {exitSe && (seg.exiting.zundamon || seg.exiting.metan || seg.exiting.portrait) ? (
        <Audio src={staticFile(exitSe)} volume={0.4} />
      ) : null}

      <AbsoluteFill style={camera}>
        <Background bg={line.bg || fallbackBg} volume={bgVolume} />
        {seg.visible.metan ? (
          <SkitCharacter
            speaker="metan"
            emotion={seg.metanEmotion}
            speaking={line.speaker === "metan"}
            audioSrc={line.audio}
            side={seg.charSide.metan}
            layout={seg.layout.metan}
            prevLayout={seg.prevLayout.metan}
            blinkOffset={23 + index * 5}
            startle={seg.startle.metan}
            zIndex={line.speaker === "metan" ? 5 : 4}
            timeOffset={seg.start}
            entering={seg.entering.metan}
            exiting={seg.exiting.metan}
          />
        ) : null}
        {seg.portrait ? (
          <MobPortrait
            src={seg.portrait.src}
            side={seg.portrait.side}
            height={PORTRAIT_H}
            sideOffset={PORTRAIT_SIDE}
            bottomOffset={portraitBottom(seg.layout.zundamon)}
            speaking={seg.portrait.speaking}
            timeOffset={seg.start}
            entering={seg.entering.portrait}
            exiting={seg.exiting.portrait}
            center={seg.portrait.center}
          />
        ) : null}
        {seg.visible.zundamon ? (
          <SkitCharacter
            speaker="zundamon"
            emotion={seg.zundamonEmotion}
            speaking={line.speaker === "zundamon"}
            audioSrc={line.audio}
            side={seg.charSide.zundamon}
            layout={seg.layout.zundamon}
            prevLayout={seg.prevLayout.zundamon}
            blinkOffset={7 + index * 3}
            startle={seg.startle.zundamon}
            zIndex={line.speaker === "zundamon" ? 5 : 4}
            timeOffset={seg.start}
            entering={seg.entering.zundamon}
            exiting={seg.exiting.zundamon}
          />
        ) : null}
      </AbsoluteFill>

      <CenterOverlay
        overlay={line.overlay as Overlay | undefined}
        isNew={seg.isNewOverlay}
        newIndex={seg.newIndex}
      />
      {line.speaker === "mob" && !MOB_PORTRAITS[line.name] ? (
        // 顔を持たない役(天の声)だけ、点線の中央キャプションにする。
        <VoiceCaption
          text={line.text}
          name={line.name}
          top={bubbleBottom}
          durationFrames={seg.dur}
        />
      ) : (
        <SpeechBubble
          text={line.text}
          color={line.speaker === "mob" ? COLORS.mob : colorOf(line.speaker)}
          side={line.speaker === "mob" && seg.portrait ? seg.portrait.side : speakerSide}
          bottom={bubbleBottom}
          inset={bubbleInset}
          maxWidth={bubbleMaxWidth}
          centerX={bubbleCenterX}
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
