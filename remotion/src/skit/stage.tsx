import React from "react";
import {
  AbsoluteFill,
  Img,
  Video,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  interpolate,
  Easing,
} from "remotion";

export type CameraMove = "drift" | "zoom" | "wide" | "shake" | "zoomSolo";

/**
 * カメラワーク。セリフ1本ぶんの中で、背景と立ち絵をまとめて動かす。
 *
 * 画面を飽きさせないために「何も指定しなければ drift(ゆっくり流れる)」を既定にしてある。
 * 完全な静止画は1カットも作らない方針。
 *
 * 倍率の原点(transformOrigin)は常に画面下端。立ち絵は脚を画面外に沈めて立たせているので、
 * 原点を中央にすると寄るたびに足元が浮いて見える。寄り(zoom)のときだけ、喋っている側に
 * 原点を寄せて「その人に詰め寄る」ように見せる。
 */
export const useCamera = (
  move: CameraMove,
  speakerSide: "left" | "right",
  durationFrames: number
): React.CSSProperties => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = durationFrames > 0 ? Math.min(1, frame / durationFrames) : 0;
  const dir = speakerSide === "right" ? 1 : -1;

  if (move === "zoom") {
    const scale = interpolate(p, [0, 1], [1.03, 1.2], {
      easing: Easing.out(Easing.cubic),
      extrapolateRight: "clamp",
    });
    return {
      transform: `scale(${scale})`,
      transformOrigin: `${speakerSide === "right" ? 68 : 32}% bottom`,
    };
  }

  if (move === "zoomSolo") {
    // 自分語り(モノローグ)用。キャラのサイズを変えるのではなく、カメラだけを
    // 強く寄せて相方を画面外に押し出す(「ずんだもんの末路」0:24〜0:27を参考)。
    // speakerSide は呼び出し側で「独白している方のキャラ」に固定して渡す
    // (相方が一言だけ相槌を挟む行でも、寄り先は独白側のまま変えない)。
    // 原点は他の動きと違って bottom ではなく顔の高さ(上から30%)に置く。
    // bottom のまま強く寄ると、脚側に引っ張られて顔が画面上に突き抜ける
    // (2026-12-15、実際に書き出して気づいた)。
    const scale = interpolate(p, [0, 1], [1.4, 1.9], {
      easing: Easing.out(Easing.cubic),
      extrapolateRight: "clamp",
    });
    return {
      transform: `scale(${scale})`,
      transformOrigin: `${speakerSide === "right" ? 84 : 16}% 30%`,
    };
  }

  if (move === "wide") {
    const scale = interpolate(p, [0, 1], [1.22, 1.03], {
      easing: Easing.out(Easing.cubic),
      extrapolateRight: "clamp",
    });
    return { transform: `scale(${scale})`, transformOrigin: "center bottom" };
  }

  if (move === "shake") {
    // 衝撃。最初が一番大きく、1秒ほどで収まる。
    const decay = interpolate(frame, [0, Math.round(1.0 * fps)], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    const t = (frame / fps) * 34;
    const x = Math.sin(t) * 26 * decay;
    const y = Math.cos(t * 1.37) * 16 * decay;
    const rot = Math.sin(t * 0.8) * 0.8 * decay;
    return {
      transform: `scale(1.13) translate(${x}px, ${y}px) rotate(${rot}deg)`,
      transformOrigin: "center bottom",
    };
  }

  // drift(既定): ゆっくり寄りながら、喋っている側へわずかに流れる。
  const scale = interpolate(p, [0, 1], [1.05, 1.11]);
  const x = interpolate(p, [0, 1], [0, -16 * dir]);
  return {
    transform: `scale(${scale}) translateX(${x}px)`,
    transformOrigin: "center bottom",
  };
};

/**
 * 背景。静止画にはゆっくりしたパン&ズーム(Ken Burns風)を掛ける。
 * progress は動画全体ではなくそのセリフの中の進み具合なので、セリフをまたぐと
 * 位置がリセットされる。カメラワーク側で大きく動かすため、ここは控えめにしてある。
 */
export const Background: React.FC<{ bg: string; volume: number }> = ({ bg, volume }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const isVideo = /\.(mp4|mov|webm|mkv)$/i.test(bg);

  if (isVideo) {
    return (
      <AbsoluteFill style={{ background: "black" }}>
        <Video
          src={staticFile(bg)}
          volume={volume}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
          muted={false}
        />
      </AbsoluteFill>
    );
  }

  const p = durationInFrames > 0 ? frame / durationInFrames : 0;
  const scale = interpolate(p, [0, 1], [1.02, 1.06]);

  return (
    <AbsoluteFill style={{ background: "black", overflow: "hidden" }}>
      <Img
        src={staticFile(bg)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${scale})`,
        }}
      />
    </AbsoluteFill>
  );
};

/**
 * 場面転換の暗転。@scene で背景が変わったセリフの頭で一瞬だけ黒を被せる。
 * 背景が切り替わる瞬間をそのまま見せると、別の場所に移ったのか同じ場所なのか
 * 分からないまま絵だけ入れ替わるので、短く(0.22秒)挟んで区切りを作る。
 */
export const SceneCut: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const opacity = interpolate(frame, [0, Math.round(0.22 * fps)], [1, 0], {
    easing: Easing.out(Easing.quad),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  if (opacity <= 0) return null;
  return <AbsoluteFill style={{ background: "#000", opacity, zIndex: 20, pointerEvents: "none" }} />;
};
