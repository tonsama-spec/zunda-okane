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
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const settle = Math.round(0.33 * fps);

  const height = useSettle(prevLayout.height, layout.height, settle);
  const sideOffset = useSettle(prevLayout.sideOffset, layout.sideOffset, settle);
  const bottomOffset = useSettle(prevLayout.bottomOffset, layout.bottomOffset, settle);
  const width = Math.round(height * ASPECT[speaker]);

  // 喋っている側だけ、ゆっくり上下に揺れる(立ち絵が完全に静止していると人形に見える)。
  const bob = speaking ? Math.sin((frame / fps) * 2.6) * 7 : Math.sin((frame / fps) * 1.6) * 3;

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

  const flip = side === "left"; // 左に置く側だけ反転して向かい合わせる

  return (
    <div
      style={{
        position: "absolute",
        bottom: bottomOffset,
        [side]: sideOffset,
        width,
        height,
        transform: `translateY(${bob + hop}px)`,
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
