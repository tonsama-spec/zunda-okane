# -*- coding: utf-8 -*-
"""台本から「仮の音声」を作る。画面の確認(remotion still)用。

VOICEVOXが使えない環境でも、吹き出し・立ち絵・テロップ・カメラワークを
目で確認できるようにするためのもの。**本番の音声ではない。**

  - 尺はセリフの文字数から見積もる(本物の合成とは±数割ずれる)
  - 口パクは音声の振幅で動く実装(`characters.tsx` の useMouthState)なので、
    無音だと口が閉じたままになる。そこで「喋っているっぽい振幅」を入れてある
  - 標準ライブラリの wave モジュールだけで書いているので追加パッケージは不要

使い方:
  python tools/make_dummy_audio.py episodes/<スラッグ>/script.txt --out <出力先>
"""

from __future__ import annotations

import argparse
import math
import re
import struct
import sys
import wave
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(
    0,
    str(Path(__file__).resolve().parent.parent
        / ".claude" / "skills" / "zundamon-video-render" / "scripts"),
)
from script_format import parse_script  # noqa: E402

RATE = 24000
SEC_PER_CHAR = 0.105   # VOICEVOXのspeedScale 1.15〜1.21 でのおおよその読み上げ速度
TAIL_SEC = 0.35        # 行末の間
MIN_SEC = 0.8

# 100msごとの振幅(peak)。useMouthStateの閾値(0.012/0.035、RMSで判定)をまたぐように
# 散らして、口が開く/半開き/閉じるを混ぜる。喋っている見た目を作るためだけの値。
ENVELOPE = [0.060, 0.030, 0.065, 0.010, 0.050, 0.025, 0.070, 0.015, 0.045, 0.035]


def estimate_sec(text: str) -> float:
    """読み上げ尺の見積もり。記号は数えない。"""
    body = re.sub(r"[、。!?！？「」『』()（）\s・…]", "", text)
    return max(MIN_SEC, len(body) * SEC_PER_CHAR + TAIL_SEC)


def write_dummy_wav(path: Path, seconds: float) -> None:
    n = int(seconds * RATE)
    chunk = int(0.1 * RATE)
    frames = bytearray()
    for i in range(n):
        peak = ENVELOPE[(i // chunk) % len(ENVELOPE)]
        # 180Hzの正弦波。RMS = peak/√2 なので 0.06 -> 約0.042(open) 相当になる
        v = int(peak * 32767 * math.sin(2 * math.pi * 180 * i / RATE))
        frames += struct.pack("<h", v)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(bytes(frames))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("script")
    ap.add_argument("--out", required=True, help="仮wavの出力先フォルダ")
    args = ap.parse_args()

    script_path = Path(args.script)
    if not script_path.is_file():
        print(f"台本が見つかりません: {script_path}", file=sys.stderr)
        return 1

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("*.wav"):
        old.unlink()

    items = parse_script(script_path)
    total = 0.0
    for i, line in enumerate(items, start=1):
        sec = estimate_sec(line.speech)
        write_dummy_wav(out_dir / f"{i:03d}.wav", sec)
        total += sec

    print(f"仮音声を作成: {out_dir} ({len(items)}件 / 合計 {total:.1f}秒 "
          f"= {total/60:.1f}分)")
    print("※ これは画面確認用の仮音声です。本番の音声ではありません。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
