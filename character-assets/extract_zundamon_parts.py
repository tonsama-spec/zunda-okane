"""
ずんだもん立ち絵素材2.3 (PSD) を、まばたき・口パクできるよう
パーツごとに透過PNGとして書き出す。

出力先: remotion/public/characters/zundamon/

  base_<emotion>.png            本体+服+眉+顔色、腕は基本ポーズ (目・口は無し)
  base_<emotion>_handsup.png    同上、左右の腕だけ「手を挙げる」ポーズ
                                (アナザーずんだもんの慌てるシーンなどで使う。
                                PSD内に !左腕/*手を挙げる, !右腕/*手を挙げる が
                                用意されているのでそれを使うだけで、新規お絵描きはしていない)
  eyes_open_<emotion>.png   感情ごとの目 (開) を描画した透過PNG
  eyes_closed.png           まばたき用の閉じ目 (にっこり)
  mouth_closed.png          口パク用の小さい口 (△)
  mouth_open.png            口パク用の開いた口 (ほあー)

使い方:
  python extract_zundamon_parts.py
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

from psd_tools import PSDImage

PSD_PATH = Path(__file__).parent / "zundamon" / "ずんだもん立ち絵素材2.3.psd"
OUT_DIR = Path(__file__).parent.parent / "remotion" / "public" / "characters" / "zundamon"
OUT_DIR.mkdir(parents=True, exist_ok=True)

# 共通で常に表示しておく身体・服パーツ。腕のポーズだけ差し替えられるよう関数にしてある。
# PSD内の !左腕 / !右腕 グループには 基本/手を挙げる/腰/考える/苦しむ 等が入っている。
def body_paths(arm_pose: str = "基本") -> list[str]:
    return [
        "尻尾的なアレ",
        "*服装1",
        "*服装1/*いつもの服",
        "*服装1/!左腕",
        f"*服装1/!左腕/*{arm_pose}",
        "*服装1/!右腕",
        f"*服装1/!右腕/*{arm_pose}",
        "!枝豆",
        "!枝豆/*枝豆通常",
    ]

# 感情ごとの 眉・顔色・目(開) のレイヤー指定
EMOTIONS: dict[str, dict[str, list[str]]] = {
    "normal": {
        "brow":  ["!眉", "!眉/*普通眉"],
        "face":  ["!顔色", "!顔色/*ほっぺ"],
        "eyes":  [
            "!目", "!目/*目セット",
            "!目/*目セット/*普通白目",
            "!目/*目セット/!黒目", "!目/*目セット/!黒目/*普通目",
        ],
    },
    "happy": {
        "brow":  ["!眉", "!眉/*普通眉"],
        "face":  ["!顔色", "!顔色/*ほっぺ赤め"],
        "eyes":  ["!目", "!目/*にっこり"],
    },
    "surprised": {
        "brow":  ["!眉", "!眉/*上がり眉"],
        "face":  ["!顔色", "!顔色/*ほっぺ"],
        "eyes":  ["!目", "!目/*〇〇"],
    },
    "sad": {
        "brow":  ["!眉", "!眉/*困り眉1"],
        "face":  ["!顔色", "!顔色/*ほっぺ"],
        "eyes":  ["!目", "!目/*なごみ目"],
    },
    "angry": {
        "brow":  ["!眉", "!眉/*怒り眉"],
        "face":  ["!顔色", "!顔色/*青ざめ"],
        "eyes":  ["!目", "!目/*ジト目"],
    },
}

# 共通 (感情に依存させない) パーツ
EYES_CLOSED = ["!目", "!目/*にっこり"]
MOUTH_CLOSED = ["!口", "!口/*△"]
MOUTH_MID = ["!口", "!口/*ゆ"]
MOUTH_OPEN = ["!口", "!口/*ほあー"]


def find_layer(parent, name: str):
    for c in parent:
        if c.name == name:
            return c
    return None


def reset_psd(psd):
    def walk(l):
        l.visible = False
        if l.is_group():
            for c in l:
                walk(c)
    for l in psd:
        walk(l)


def show_path(psd, path: str):
    cur = psd
    parts = path.split("/")
    for p in parts:
        cur = find_layer(cur, p)
        if cur is None:
            raise KeyError(f"レイヤー未発見: {path}  (segment '{p}')")
        cur.visible = True


def show_paths(psd, paths: list[str]):
    for p in paths:
        try:
            show_path(psd, p)
        except KeyError as e:
            print(f"  warn: {e}")


def render(psd, paths: list[str], out_name: str):
    reset_psd(psd)
    show_paths(psd, paths)
    img = psd.composite()
    if img is None:
        print(f"  ERROR: composite returned None for {out_name}")
        return
    out = OUT_DIR / out_name
    img.save(out)
    print(f"  -> {out_name}  ({img.size[0]}x{img.size[1]})")


def main():
    print(f"open: {PSD_PATH}")
    psd = PSDImage.open(PSD_PATH)
    print(f"size: {psd.size}")

    print("[common]")
    render(psd, EYES_CLOSED,  "eyes_closed.png")
    render(psd, MOUTH_CLOSED, "mouth_closed.png")
    render(psd, MOUTH_MID,    "mouth_mid.png")
    render(psd, MOUTH_OPEN,   "mouth_open.png")

    for emo, parts in EMOTIONS.items():
        print(f"[{emo}]")
        render(psd, body_paths("基本") + parts["brow"] + parts["face"], f"base_{emo}.png")
        render(psd, body_paths("手を挙げる") + parts["brow"] + parts["face"], f"base_{emo}_handsup.png")
        render(psd, parts["eyes"], f"eyes_open_{emo}.png")

    print("done.")


if __name__ == "__main__":
    main()
