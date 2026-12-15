"""
サムネイル用の props JSON を作る。実際の書き出しは Remotion の Thumbnail コンポジション
(remotion/src/Thumbnail.tsx)で行う。画像編集ソフトは使わない。

使い方:
  python build_thumbnail.py \
      --bg backgrounds/study_room_night.png \
      --name <スラッグ> \
      --line1 "リボ払いの罠" --emphasis "罠" \
      --badge "利息 18%" \
      --band "クレジットカード" \
      --variant a

  cd remotion
  npx remotion still Thumbnail ../episodes/<スラッグ>/thumbnails/thumb_a.png \
      --props=public/data/thumb_<スラッグ>_a.json

--bg は assets/ からの相対パス。実体を remotion/public/bg/ にコピーしたうえで、
Remotionから見た相対パスに書き換える。

**文言は3案つくって3枚とも書き出し、ユーザーに選んでもらう。** 構図は固定なので、
--line1 / --badge / --band を変えて --variant a / b / c で3回実行すればよい。
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

EMOTIONS = ("normal", "happy", "surprised", "sad", "angry")


def flat_name(rel: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]", "_", rel.replace("\\", "/").strip("/"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", required=True, help="スラッグ (data/thumb_<name>_<variant>.json)")
    ap.add_argument("--bg", required=True, help="背景 (assets/ からの相対パス)")
    ap.add_argument("--line1", required=True, help="キャッチ1行 (7〜12文字)")
    ap.add_argument("--emphasis", help="キャッチの中でアクセント色にする文字")
    ap.add_argument("--badge", help="金額バッジ (例: 手数料3万円)。省略すると出ない")
    ap.add_argument("--band", required=True, help="下の帯の文言 (テーマ名)")
    ap.add_argument("--accent", default="#e0394b", help="アクセント色")
    ap.add_argument("--variant", default="a", help="案の識別子 (a / b / c)")
    ap.add_argument("--zundamon-emotion", choices=EMOTIONS, default="surprised")
    ap.add_argument("--metan-emotion", choices=EMOTIONS, default="normal")
    ap.add_argument("--zundamon-height", type=int, default=1180)
    ap.add_argument("--zundamon-bottom", type=int, default=-470)
    ap.add_argument("--metan-height", type=int, default=1300)
    ap.add_argument("--metan-bottom", type=int, default=-520)
    ap.add_argument("--remotion", default="remotion")
    ap.add_argument("--assets", default="assets")
    args = ap.parse_args()

    rem = Path(args.remotion)
    assets = Path(args.assets)

    bg_src = assets / args.bg
    if not bg_src.is_file():
        raise SystemExit(f"背景が見つかりません: {bg_src}")

    pub_bg = rem / "public" / "bg"
    pub_bg.mkdir(parents=True, exist_ok=True)
    bg_dst = flat_name(args.bg)
    shutil.copy2(bg_src, pub_bg / bg_dst)

    if len(args.line1) > 14:
        print(f"[warn] キャッチが {len(args.line1)} 文字あります。検索結果のサムネは横246px"
              f"程度しかないので、7〜12文字に削ったほうが読めます。", file=sys.stderr)
    if args.emphasis and args.emphasis not in args.line1:
        print(f"[warn] --emphasis の「{args.emphasis}」がキャッチに含まれていません"
              f"(アクセント色が付きません)。", file=sys.stderr)

    props = {
        "bg": f"bg/{bg_dst}",
        "line1": args.line1,
        "band": args.band,
        "accent": args.accent,
        "zundamonEmotion": args.zundamon_emotion,
        "metanEmotion": args.metan_emotion,
        "zundamonHeight": args.zundamon_height,
        "zundamonBottom": args.zundamon_bottom,
        "metanHeight": args.metan_height,
        "metanBottom": args.metan_bottom,
    }
    if args.emphasis:
        props["emphasis"] = args.emphasis
    if args.badge:
        props["badge"] = args.badge

    out = rem / "public" / "data" / f"thumb_{args.name}_{args.variant}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(props, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"書き出し: {out}")
    print("\n次のコマンドで書き出せます:")
    print(f"  cd {rem} && npx remotion still Thumbnail "
          f"../episodes/{args.name}/thumbnails/thumb_{args.variant}.png --props=public/data/{out.name}")


if __name__ == "__main__":
    main()
