import React from "react";
import {
  Img,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  interpolate,
  Easing,
} from "remotion";
import { useAudioData, getWaveformPortion } from "@remotion/media-utils";
import { ASPECT, type Emotion, type Speaker } from "./theme";

type MouthState = "closed" | "mid" | "open";

// 口パク: 音声振幅を 3フレーム単位で量子化 (~10Hz更新) して closed / mid / open に振り分ける。
// 波形(時間領域)の平均振幅を見る。FFTのbin(周波数領域)は分析窓が32サンプル程度と極端に短く、
// 声の高さによってどのbinにエネルギーが乗るかが変わるため、声が高いキャラほど口が開かなく
// なる問題があった(本紹介チャンネルで踏んだ罠。ここでも同じ方式を踏襲する)。
// talkDelayFrames: このセリフの音声が何フレーム遅れて始まるか。口パクのサンプリング位置も
// 同じだけ遅らせないと、声が鳴る前に口が動いてしまう。
const useMouthState = (audioSrc: string, speaking: boolean, talkDelayFrames = 0): MouthState => {
  const rawFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const audioData = useAudioData(staticFile(audioSrc));

  const frame = rawFrame - talkDelayFrames;
  if (!speaking || !audioData || frame < 0) return "closed";

  const tickFrames = 3;
  const lockedFrame = Math.floor(frame / tickFrames) * tickFrames;
  const windowSec = 0.1;
  const startTimeInSeconds = Math.max(0, lockedFrame / fps - windowSec / 2);

  try {
    const [{ amplitude }] = getWaveformPortion({
      audioData,
      startTimeInSeconds,
      durationInSeconds: windowSec,
      numberOfSamples: 1,
      normalize: false,
    });

    if (amplitude < 0.012) return "closed";
    if (amplitude < 0.035) return "mid";
    return "open";
  } catch {
    return "closed";
  }
};

// まばたき: 一定周期で短く目を閉じる。キャラごとに位相をずらして同時まばたきを避ける。
const useBlink = (offsetFrames: number): boolean => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cycle = Math.round(3.2 * fps);
  const blinkLen = Math.max(3, Math.round(0.12 * fps));
  return (frame + offsetFrames) % cycle < blinkLen;
};

// 土台 / 目 / 口 の重ね描き。
// poseMix(0〜1): ずんだもんだけに用意した「両手を挙げる」ポーズ(base_<emotion>_handsup.png)
// とのクロスフェード。1で完全に手を挙げた状態。途中の値を渡すと手を上げる動作に見える。
// 四国めたんには handsup 素材が無いので、呼び出し側で0のままにしておくこと。
const LayeredCharacter: React.FC<{
  speaker: Speaker;
  emotion: Emotion;
  speaking: boolean;
  audioSrc: string;
  blinkOffset: number;
  talkDelayFrames?: number;
  poseMix?: number;
}> = ({ speaker, emotion, speaking, audioSrc, blinkOffset, talkDelayFrames = 0, poseMix = 0 }) => {
  const blinking = useBlink(blinkOffset);
  const mouthState = useMouthState(audioSrc, speaking, talkDelayFrames);
  const stack: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%" };

  return (
    <>
      <Img
        src={staticFile(`characters/${speaker}/base_${emotion}.png`)}
        style={{ ...stack, opacity: 1 - poseMix }}
      />
      {poseMix > 0 ? (
        <Img
          src={staticFile(`characters/${speaker}/base_${emotion}_handsup.png`)}
          style={{ ...stack, opacity: poseMix }}
        />
      ) : null}
      <Img
        src={staticFile(
          `characters/${speaker}/${blinking ? "eyes_closed" : `eyes_open_${emotion}`}.png`
        )}
        style={stack}
      />
      <Img src={staticFile(`characters/${speaker}/mouth_${mouthState}.png`)} style={stack} />
    </>
  );
};

export type CharLayout = {
  height: number; // 全身の高さ(px)。大きいほど大写しになる
  sideOffset: number; // 画面端からの位置。負の値で画面外にはみ出して見切れる
  bottomOffset: number; // 画面下端からの沈み込み。負の値で脚が見切れる
  /** 画面中央に置く(その場面に1人しかいない「一人語り」用)。side/sideOffsetは無視される */
  center?: boolean;
};

// セリフが切り替わった瞬間に大きさ・位置が飛ばないよう、最初の数フレームで前の値から寄せる。
const useSettle = (from: number, to: number, settleFrames: number): number => {
  const frame = useCurrentFrame();
  return interpolate(frame, [0, settleFrames], [from, to], {
    easing: Easing.bezier(0.16, 1, 0.3, 1),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
};

// 寸劇用の立ち絵。全身を大きめに描画し、脚を画面下端の外に沈めて見切れさせる。
//
// かつて overflow:hidden で下を切る(バストアップ)方式を試して失敗している:
// 「見える高さ」と「切り取り前の全身の高さ」を別々に指定する計算だと、頭を大きく
// 見せようとするほど全身の横幅まで一緒に広がり、めたんの髪が画面を埋め尽くして
// ずんだもんが隠れる事故が起きた。ここでは「全身を height の高さで描き、その分だけ
// 下にずらす」だけにして、横幅が高さに比例する以上には増えないようにしている。
/**
 * 立ち絵を持たないモブ役のうち、顔画像が登録されているもの(同僚など)。
 *
 * 丸く切り抜いた小さいアイコンではなく、**画像をそのまま**キャラと同じくらいの
 * 大きさで、キャラと同じように床に立たせる(2026-12-16にユーザー指摘で変更)。
 * 口パク・まばたきの素材は無いので、喋っているあいだだけゆっくり上下に揺らす。
 */
/**
 * 立ち絵の待機モーション(ゆっくりした上下のゆらぎ)。
 *
 * **セリフをまたいで位相を連続させる**のが肝。`useCurrentFrame()` はセリフごとの
 * Sequence の中では 0 から数え直すので、そのまま使うと行が変わるたびに揺れが
 * 初期位置へ戻り、立ち位置が数px飛んでちらつく(2026-12-16にユーザー指摘)。
 * 呼び出し側から `timeOffset`(そのセリフが動画全体の何フレーム目から始まるか)を
 * もらって足し、動画の頭から通した時計で揺らす。
 *
 * 速さと振れ幅は喋っていても変えない。変えるとその瞬間に位置が飛ぶため。
 * 「今喋っているのは誰か」は口パクと吹き出しで分かる。
 */
/**
 * 場面の途中から入ってくるときの、画面外からのスライドイン。
 * 立ち位置の外側(右のキャラは画面右外、左のキャラは左外)から 0.3 秒で定位置に入る。
 * 戻り値はそのセリフ時点の横ずれ(px)。`entering` でないときは 0。
 */
const useSlideIn = (
  entering: boolean,
  side: "left" | "right",
  width: number,
  sideOffset: number
): number => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!entering) return 0;
  const away = width + Math.abs(sideOffset) + 80; // 完全に画面の外へ出る距離
  const t = interpolate(frame, [0, Math.round(0.3 * fps)], [1, 0], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (side === "right" ? away : -away) * t;
};

/**
 * 画面外へ出ていくときのスライドアウト。入ってきた向きへ 0.3 秒で戻る。
 * 入りは減速(out)、出は加速(in)にして「シャッと来て、ピューンと去る」感じを出す。
 */
const useSlideOut = (
  exiting: boolean,
  side: "left" | "right",
  width: number,
  sideOffset: number
): number => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!exiting) return 0;
  const away = width + Math.abs(sideOffset) + 80;
  const t = interpolate(frame, [0, Math.round(0.3 * fps)], [0, 1], {
    easing: Easing.in(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (side === "right" ? away : -away) * t;
};

const useIdleBob = (timeOffset: number, phase: number): number => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return Math.sin(((frame + timeOffset) / fps) * 1.9 + phase) * 5;
};

export const MobPortrait: React.FC<{
  src: string;
  side: "left" | "right";
  height: number;
  sideOffset: number;
  bottomOffset: number;
  speaking: boolean;
  /** そのセリフが動画全体の何フレーム目から始まるか(揺れを行またぎで連続させる) */
  timeOffset: number;
  /** この行で画面外から入ってくる(場面の途中から加わったとき) */
  entering?: boolean;
  /** この行で画面外へ出ていく */
  exiting?: boolean;
  /** 画面中央に置く(3人並ぶときの真ん中) */
  center?: boolean;
}> = ({
  src,
  side,
  height,
  sideOffset,
  bottomOffset,
  speaking,
  timeOffset,
  entering = false,
  exiting = false,
  center = false,
}) => {
  const bob = useIdleBob(timeOffset, 2.2);
  // 顔画像は正方形なので、幅は高さと同じとみなす。
  const slideX =
    useSlideIn(entering, side, height, sideOffset) +
    useSlideOut(exiting, side, height, sideOffset);

  return (
    <div
      style={{
        position: "absolute",
        bottom: bottomOffset,
        ...(center
          ? { left: "50%", marginLeft: -Math.round(height / 2) }
          : { [side]: sideOffset }),
        height,
        transform: `translate(${slideX}px, ${bob}px)`,
        transformOrigin: "bottom center",
        zIndex: speaking ? 5 : 4,
      }}
    >
      <Img src={staticFile(src)} style={{ height: "100%", width: "auto", display: "block" }} />
    </div>
  );
};

export const SkitCharacter: React.FC<{
  speaker: Speaker;
  emotion: Emotion;
  speaking: boolean;
  audioSrc: string;
  side: "left" | "right";
  layout: CharLayout;
  prevLayout: CharLayout;
  blinkOffset: number;
  talkDelayFrames?: number;
  /** 驚いた瞬間に跳ねる + ずんだもんは手を挙げる */
  startle?: boolean;
  zIndex?: number;
  /** そのセリフが動画全体の何フレーム目から始まるか(揺れを行またぎで連続させる) */
  timeOffset: number;
  /** この行で画面外から入ってくる(場面の途中から加わったとき) */
  entering?: boolean;
  /** この行で画面外へ出ていく */
  exiting?: boolean;
}> = ({
  speaker,
  emotion,
  speaking,
  audioSrc,
  side,
  layout,
  prevLayout,
  blinkOffset,
  talkDelayFrames = 0,
  startle = false,
  zIndex = 4,
  timeOffset,
  entering = false,
  exiting = false,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const settle = Math.round(0.33 * fps);

  const height = useSettle(prevLayout.height, layout.height, settle);
  const sideOffset = useSettle(prevLayout.sideOffset, layout.sideOffset, settle);
  const bottomOffset = useSettle(prevLayout.bottomOffset, layout.bottomOffset, settle);
  const width = Math.round(height * ASPECT[speaker]);

  // 喋っている側だけ、ゆっくり上下に揺れる(立ち絵が完全に静止していると人形に見える)。
  // 待機の揺れ。左右で位相をずらして、2人が同じ動きで揃わないようにする。
  const bob = useIdleBob(timeOffset, speaker === "metan" ? 1.1 : 0);
  const slideX =
    useSlideIn(entering, side, width, sideOffset) +
    useSlideOut(exiting, side, width, sideOffset);

  // 驚いた瞬間のひと跳ね。最初の0.5秒で跳ねて着地する。
  const hop = startle
    ? -interpolate(frame, [0, Math.round(0.14 * fps), Math.round(0.45 * fps)], [0, 54, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 0;

  // 手を挙げるポーズはずんだもんの素材にしか無い。
  const canHandsUp = speaker === "zundamon";
  const poseMix =
    startle && canHandsUp
      ? interpolate(frame, [0, Math.round(0.2 * fps)], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 0;

  // 左に置く側だけ反転して向かい合わせる。中央配置のときは反転しない
  // (向かい合う相手がいないので、素材そのままの向きが自然)。
  const flip = !layout.center && side === "left";

  // 中央配置は marginLeft で寄せる。transform は揺れ(bob/hop)で使っているので、
  // ここで translateX を足すと打ち消し合って縦揺れが壊れる。
  const posStyle: React.CSSProperties = layout.center
    ? { left: "50%", marginLeft: -Math.round(width / 2) }
    : { [side]: sideOffset };

  return (
    <div
      style={{
        position: "absolute",
        bottom: bottomOffset,
        ...posStyle,
        width,
        height,
        transform: `translate(${slideX}px, ${bob + hop}px)`,
        transformOrigin: "bottom center",
        zIndex,
      }}
    >
      <div style={{ position: "absolute", inset: 0, transform: flip ? "scaleX(-1)" : undefined }}>
        <LayeredCharacter
          speaker={speaker}
          emotion={emotion}
          speaking={speaking}
          audioSrc={audioSrc}
          blinkOffset={blinkOffset}
          talkDelayFrames={talkDelayFrames}
          poseMix={poseMix}
        />
      </div>
    </div>
  );
};
