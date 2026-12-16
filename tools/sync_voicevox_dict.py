# -*- coding: utf-8 -*-
"""assets/yomi/dictionary.tsv を VOICEVOX のユーザー辞書に同期する。

台本本体にフリガナ(読み指定)を書かずに読み間違いを直すための仕組み。
ここで登録した語は**エンジン側に残る**ので、以後の全エピソードで効く。

使い方:
    python tools/sync_voicevox_dict.py            # 追加・更新だけ(既定)
    python tools/sync_voicevox_dict.py --dry-run  # 何をするかだけ表示
    python tools/sync_voicevox_dict.py --prune    # tsvに無い語を削除(下記の注意)

注意:
  VOICEVOXのユーザー辞書は**エンジンのインストール単位**で共有される。
  本紹介チャンネル(zundamon-jikkyou)も同じエンジンを使っているなら、
  --prune はあちらが登録した語まで消しかねないので、既定では無効にしてある。
  消したい語がはっきりしているときだけ --prune を付ける。
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from urllib import error, parse, request

sys.stdout.reconfigure(encoding="utf-8")

ENGINE = "http://127.0.0.1:50021"
TSV_PATH = Path(__file__).resolve().parent.parent / "assets" / "yomi" / "dictionary.tsv"

WORD_TYPES = {"PROPER_NOUN", "COMMON_NOUN", "VERB", "ADJECTIVE", "SUFFIX"}


def http(method: str, path: str, params: dict | None = None) -> bytes:
    url = f"{ENGINE}{path}"
    if params:
        url += "?" + parse.urlencode(params)
    req = request.Request(url, method=method)
    with request.urlopen(req, timeout=30) as resp:
        return resp.read()


def load_tsv(path: Path) -> list[dict]:
    """辞書tsvを読む。書式が壊れている行はその場で止める(黙って飛ばさない)。"""
    rows: list[dict] = []
    seen: set[str] = set()
    for lineno, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        s = raw.strip()
        if not s or s.startswith("#"):
            continue
        parts = raw.split("\t")
        if len(parts) < 4:
            raise SystemExit(
                f"{path.name}:{lineno} 列が足りません"
                f"(表記/よみ/アクセント/品詞 の4列が必要): {raw!r}"
            )
        surface, yomi, accent, word_type = (p.strip() for p in parts[:4])
        note = parts[4].strip() if len(parts) > 4 else ""
        if not surface or not yomi:
            raise SystemExit(f"{path.name}:{lineno} 表記またはよみが空です: {raw!r}")
        if surface in seen:
            raise SystemExit(f"{path.name}:{lineno} 表記が重複しています: {surface}")
        seen.add(surface)
        if not accent.isdigit():
            raise SystemExit(f"{path.name}:{lineno} アクセントは整数で書きます: {accent!r}")
        if word_type not in WORD_TYPES:
            raise SystemExit(
                f"{path.name}:{lineno} 品詞が不正です: {word_type!r} "
                f"(使えるのは {', '.join(sorted(WORD_TYPES))})"
            )
        # VOICEVOXのユーザー辞書は読みを全角カタカナしか受け付けない
        ng = [c for c in yomi if not ("\u30a1" <= c <= "\u30fc")]
        if ng:
            raise SystemExit(
                f"{path.name}:{lineno} よみは全角カタカナだけで書きます"
                f"(問題の文字: {''.join(ng)}): {yomi!r}"
            )
        rows.append({
            "surface": surface, "yomi": yomi,
            "accent": int(accent), "word_type": word_type, "note": note,
        })
    return rows


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="変更せず、やることだけ表示する")
    ap.add_argument("--prune", action="store_true",
                    help="tsvに無い語をエンジンから削除する(共有辞書なので既定は無効)")
    ap.add_argument("--tsv", default=str(TSV_PATH), help="読み辞書のパス")
    args = ap.parse_args()

    tsv = Path(args.tsv)
    if not tsv.is_file():
        print(f"辞書が見つかりません: {tsv}", file=sys.stderr)
        return 1

    try:
        http("GET", "/version")
    except Exception:
        print("VOICEVOXエンジンに接続できません。先にエンジンを起動してください。",
              file=sys.stderr)
        return 2

    rows = load_tsv(tsv)
    current: dict[str, dict] = json.loads(http("GET", "/user_dict"))
    by_surface = {w["surface"]: (uuid, w) for uuid, w in current.items()}

    added = updated = kept = 0
    for r in rows:
        params = {
            "surface": r["surface"],
            "pronunciation": r["yomi"],
            "accent_type": r["accent"],
            "word_type": r["word_type"],
        }
        hit = by_surface.get(r["surface"])
        if hit is None:
            print(f"  + 追加  {r['surface']} -> {r['yomi']} (アクセント{r['accent']})")
            if not args.dry_run:
                http("POST", "/user_dict_word", params)
            added += 1
            continue

        uuid, w = hit
        same = (w.get("pronunciation") == r["yomi"]
                and int(w.get("accent_type", -1)) == r["accent"])
        if same:
            kept += 1
            continue
        print(f"  * 更新  {r['surface']}: {w.get('pronunciation')}"
              f"(アクセント{w.get('accent_type')}) -> {r['yomi']}(アクセント{r['accent']})")
        if not args.dry_run:
            http("PUT", f"/user_dict_word/{uuid}", params)
        updated += 1

    removed = 0
    if args.prune:
        wanted = {r["surface"] for r in rows}
        for uuid, w in current.items():
            if w["surface"] not in wanted:
                print(f"  - 削除  {w['surface']} ({w.get('pronunciation')})")
                if not args.dry_run:
                    http("DELETE", f"/user_dict_word/{uuid}")
                removed += 1

    head = "[dry-run] " if args.dry_run else ""
    print(f"{head}追加 {added} / 更新 {updated} / 変更なし {kept} / 削除 {removed}"
          f"  (辞書 {len(rows)}語)")
    if not args.prune:
        print("  ※ tsvに無い語は残したままにしている(--prune で削除。共有辞書なので注意)")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except error.HTTPError as e:
        print(f"VOICEVOX APIエラー: {e.code} {e.reason}\n{e.read().decode('utf-8', 'replace')}",
              file=sys.stderr)
        sys.exit(5)
