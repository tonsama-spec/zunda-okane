"""
四国めたん立ち絵素材2.1 (PSD) を、まばたき・口パクできるよう
パーツごとに透過PNGとして書き出す。

出力先: remotion/public/characters/metan/

  base_<emotion>.png        本体+服+髪+頭部+眉+顔色 (目・口なし)
  eyes_open_<emotion>.png   感情ごとの目 (開) を描画した透過PNG
  eyes_closed.png           まばたき用の閉じ目 (目閉じ)
  mouth_closed.png          口パク用の閉じ口 (ほほえみ)
  mouth_open.png            口パク用の開いた口 (お)

使い方:
  python extract_metan_parts.py
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

from psd_tools import PSDImage

PSD_PATH = Path(__file__).parent / "metan" / "四国めたん立ち絵素材2.1.psd"
OUT_DIR = Path(__file__).parent.parent / "remotion" / "public" / "characters" / "metan"
OUT_DIR.mkdir(parents=True, exist_ok=True)

BODY_PATHS = [
    "ツインドリル右",
    "ツインドリル左",
    "*白ロリ服",
    "*白ロリ服/!体",
    "*白ロリ服/!右腕",
    "*白ロリ服/!右腕/*指差す",
    "*白ロリ服/!左腕",
    "*白ロリ服/!左腕/*マイク",
    "頭部アクセサリ",
    "頭部アクセサリ/髪留めハート",
    "頭部アクセサリ/ヘッドドレス",
    "!前髪もみあげ",
]

EMOTIONS: dict[str, dict[str, list[str]]] = {
    "normal": {
        "brow": ["!眉", "!眉/*太眉ごきげん"],
        "face": ["!顔色", "!顔色/*普通2"],
        "eyes": [
            "!目", "!目/*目セット",
            "!目/*目セット/*普通白目",
            "!目/*目セット/!黒目", "!目/*目セット/!黒目/*カメラ目線",
        ],
    },
    "happy": {
        "brow": ["!眉", "!眉/*太眉ごきげん"],
        "face": ["!顔色", "!顔色/*赤面"],
        "eyes": ["!目", "!目/*><"],
    },
    "surprised": {
        "brow": ["!眉", "!眉/*ややおこ"],
        "face": ["!顔色", "!顔色/*普通2"],
        "eyes": ["!目", "!目/*○○"],
    },
    "sad": {
        "brow": ["!眉", "!眉/*太眉こまり"],
        "face": ["!顔色", "!顔色/*青ざめ"],
        "eyes": ["!目", "!目/*目閉じ"],
    },
    "angry": {
        "brow": ["!眉", "!眉/*太眉おこ"],
        "face": ["!顔色", "!顔色/*赤面"],
        "eyes": [
            "!目", "!目/*目セット",
            "!目/*目セット/*普通白目",
            "!目/*目セット/!黒目", "!目/*目セット/!黒目/*目そらし",
        ],
    },
}

EYES_CLOSED = ["!目", "!目/*目閉じ"]
MOUTH_CLOSED = ["!口", "!口/*ほほえみ"]
MOUTH_MID = ["!口", "!口/*ゆ"]
MOUTH_OPEN = ["!口", "!口/*お"]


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
    for p in path.split("/"):
        cur = find_layer(cur, p)
        if cur is None:
            raise KeyError(f"レイヤー未発見: {path} (segment '{p}')")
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
        base_paths = list(BODY_PATHS) + parts["brow"] + parts["face"]
        render(psd, base_paths, f"base_{emo}.png")
        render(psd, parts["eyes"], f"eyes_open_{emo}.png")

    print("done.")


if __name__ == "__main__":
    main()
