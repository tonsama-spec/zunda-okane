"""
`haikei/` に手で落としたみんちりえのzipを `assets/backgrounds/minchirie/` に展開する。

zip内のファイル名は日本語(Shift-JIS)で、そのままだとRemotion側のURL解決で事故るうえ、
build_scene.py がASCIIに潰すときに読めない名前になるので、**ASCIIのスラッグに
付け替えて**展開する(例: `リビング２（夜・照明ON）.jpg` → `living2_night_lit.jpg`)。

使い方:
  python tools/import_haikei_zips.py --list    # 何がどう展開されるか見るだけ
  python tools/import_haikei_zips.py           # 展開する(既存ファイルはスキップ)
  python tools/import_haikei_zips.py --force   # 既存ファイルも上書き

`haikei/` 側のzipは消さない(原本として残す)。

## 命名について

- `tools/fetch_assets.py` で落とした分は配布ページ順の `<slug>_1.jpg`(1が日中)。
- このスクリプトで展開した分は `<slug>_<時間帯>.jpg`。どの絵かが名前で分かるので、
  **新しく足すならこちらの形式が望ましい。**
- 既に `fetch_assets.py` で取得済みのセットは**スキップする**(同じ素材を二重に置かない)。
  `--force` を付けても、重複セットは意図的に飛ばす。
"""

from __future__ import annotations

import argparse
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "haikei"
DST_DIR = ROOT / "assets" / "backgrounds" / "minchirie"

# zipのファイル名(拡張子を除く。「｜みんちりえ」は落として比較する) -> ASCIIスラッグ
SLUGS: dict[str, str] = {
    "アパート": "apartment",
    "ショッピングモール": "mall",
    "ビルの廊下": "building_hallway",
    "ホテルの入り口": "hotel_entrance",
    "住宅街２": "residential_street2",
    "何かの施設２": "facility2",
    "図書室": "library_room",
    "川沿いの土手の遊歩道": "levee_trail",
    "河川敷の橋の下": "under_bridge",
    "田舎道２": "country_road2",
    "都会の街中": "urban_street",
    "飲食店の店内": "casual_restaurant",
    # 以下は tools/fetch_assets.py で取得済み。二重に置かないのでスキップする。
    "リビング２": None,
    "一人部屋３": None,
    "会社のオフィス": None,
    "家２": None,
    "高層ビルの外観": None,
    "コンビニの店内": None,
    "スーパーマーケット": None,
}

# 括弧内の時間帯・状態 -> ファイル名の接尾辞。上から順に当てる(長いものが先)。
VARIANTS: list[tuple[str, str]] = [
    ("夜・照明OFF", "night_dark"),
    ("夜・照明ON", "night_lit"),
    ("夜・灯りあり", "night_lit"),
    ("夜・灯りなし", "night_dark"),
    ("消灯・シャッター閉", "lightsoff_shutter"),
    ("シャッター閉", "shutter"),
    ("消灯", "lightsoff"),
    ("日中", "day"),
    ("夕方", "evening"),
    ("夜", "night"),
]


def decode(name: str) -> str:
    """zip内の日本語ファイル名(cp437として読まれている)をcp932に直す。"""
    try:
        return name.encode("cp437").decode("cp932")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return name


def base_key(stem: str) -> str:
    """「リビング２｜みんちりえ」→「リビング２」"""
    return stem.split("｜")[0].split("|")[0].strip()


def variant_suffix(inner_stem: str, slug_jp: str) -> str:
    """「リビング２（夜・照明ON）」→「night_lit」。括弧が無ければ day 扱い。"""
    rest = inner_stem.replace(slug_jp, "", 1).strip("（）()　 ")
    if not rest:
        return "day"  # 「ショッピングモール.jpg」のような素の1枚
    for jp, en in VARIANTS:
        if jp in rest:
            return en
    # 知らない状態名。日本語を残すと後段で潰れるので、分かるように unknown + 連番で逃がす。
    return "unknown"


def plan() -> tuple[list[tuple[Path, str, Path]], list[str]]:
    """(zip, zip内の名前, 展開先) の一覧と、スキップ/未知の報告を作る。"""
    jobs: list[tuple[Path, str, Path]] = []
    notes: list[str] = []

    for src in sorted(SRC_DIR.iterdir()):
        if src.suffix.lower() == ".jpg":
            key = base_key(src.stem)
            slug = SLUGS.get(key, "MISSING")
            if slug is None:
                notes.append(f"スキップ(取得済み): {src.name}")
            elif slug == "MISSING":
                notes.append(f"**スラッグ未登録**: {src.name} -> SLUGS に追記してください")
            else:
                jobs.append((src, "", DST_DIR / f"{slug}_day{src.suffix.lower()}"))
            continue

        if src.suffix.lower() != ".zip":
            continue

        key = base_key(src.stem)
        slug = SLUGS.get(key, "MISSING")
        if slug is None:
            notes.append(f"スキップ(取得済み): {src.name}")
            continue
        if slug == "MISSING":
            notes.append(f"**スラッグ未登録**: {src.name} -> SLUGS に追記してください")
            continue

        unknown_n = 0
        with zipfile.ZipFile(src) as z:
            for raw in z.namelist():
                inner = decode(raw)
                if not inner.lower().endswith((".jpg", ".jpeg", ".png")):
                    continue
                stem = Path(inner).stem
                suffix = variant_suffix(stem, key)
                if suffix == "unknown":
                    unknown_n += 1
                    suffix = f"unknown{unknown_n}"
                    notes.append(f"**状態名が不明**: {src.name} の「{stem}」-> {slug}_{suffix}")
                ext = Path(inner).suffix.lower()
                jobs.append((src, raw, DST_DIR / f"{slug}_{suffix}{ext}"))

    return jobs, notes


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--list", action="store_true", help="展開せずに一覧だけ表示する")
    ap.add_argument("--force", action="store_true", help="既にあるファイルも上書きする")
    args = ap.parse_args()

    if not SRC_DIR.is_dir():
        print(f"{SRC_DIR} がありません。")
        return 0

    jobs, notes = plan()

    for n in notes:
        print(n)
    if notes:
        print()

    if args.list:
        for src, raw, dst in jobs:
            mark = "有" if dst.is_file() else "--"
            inner = decode(raw) if raw else src.name
            print(f"[{mark}] {dst.name:40s} <- {src.name} / {inner}")
        print(f"\n計 {len(jobs)} 枚")
        return 0

    DST_DIR.mkdir(parents=True, exist_ok=True)
    ok = skip = 0
    for src, raw, dst in jobs:
        if dst.is_file() and not args.force:
            skip += 1
            continue
        if raw:
            with zipfile.ZipFile(src) as z:
                dst.write_bytes(z.read(raw))
        else:
            dst.write_bytes(src.read_bytes())
        ok += 1
        print(f"  展開: {dst.name} ({dst.stat().st_size // 1024} KB)")

    print(f"\n展開 {ok} / スキップ {skip}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
