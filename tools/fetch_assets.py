"""
背景・BGM・効果音を配布元からダウンロードする。

**このリポジトリは公開リポジトリなので、落としてきた素材そのものはgit管理に入れない。**
みんちりえも効果音ラボもいらすとやも「素材の再配布」を禁止しており、公開リポジトリに
原本を置くと再配布に当たりうるため、「何を使っているか」をこのスクリプト(マニフェスト)
として持ち、素材本体は各自がここから取り直す運用にしている。

使い方:
  python tools/fetch_assets.py              # 未取得のものだけ落とす
  python tools/fetch_assets.py --list       # 何を落とすかだけ表示する
  python tools/fetch_assets.py --only se    # 効果音だけ (backgrounds / bgm も指定できる)
  python tools/fetch_assets.py --force      # 既にあるファイルも上書きする

保存先:
  assets/backgrounds/minchirie/<スラッグ>_<時間帯>.jpg
  assets/bgm/maou/<名前>.mp3
  assets/se/lab/<名前>.mp3

台本からの書き方:
  @scene: backgrounds/minchirie/atm_corner_day.jpg
  @bgm: panic        ← BGMと効果音は assets/ 以下を再帰的に探すのでフォルダ名は要らない
  @se: shock1

## 配布元とライセンス

- みんちりえ (https://min-chi.material.jp/) — 背景イラスト(1920x1080 JPEG)。
  商用利用可・クレジット表記不要・改変可。**素材そのものの再配布/再販は禁止。**
- 効果音ラボ (https://soundeffect-lab.info/) — 効果音。
  商用利用無料・クレジット表記不要。**素材そのものの再配布は禁止。**
- 魔王魂 (https://maou.audio/) — BGM。
  商用利用可・クレジット表記は任意・YouTubeの収益化も可。
  **禁止は3つ: 自作と偽る / 音源そのものの再配布・販売 / AIの学習や生成への利用。**

新しい素材を足すときは、下の表に1行足してから実行する。
"""

from __future__ import annotations

import argparse
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# 効果音ラボは直リンクを弾く(ホットリンク防止)ので、配布ページを参照元として送る。
# ブラウザで配布ページの「ダウンロード」を押したときと同じリクエストになる。
# みんちりえはブラウザのUAだけで通る。
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

# ---------------------------------------------------------------- 背景 (みんちりえ)
#
# 直リンクの形: https://min-chi.material.jp/mc/materials/background-c/<slug>/<slug>_<n>.jpg
# <n> は時間帯違いなどの枚数ぶん(1始まり)。枚数は配布ページの「(3枚)」などの表記に合わせる。
#
# **先頭にアンダースコアが付いたファイル名(_<slug>_<n>.jpg)はページ掲載用のプレビュー
# (900x506)で、動画には小さすぎる。** 本体はアンダースコア無しの1920x1080。
# 最初プレビューの方を落としてしまい、73枚すべて取り直した(2026-12-15)。
MINCHIRIE_BASE = "https://min-chi.material.jp/mc/materials/background-c"

# (スラッグ, 時間帯名のリスト, 用途メモ)
#
# 配布元のURLは番号(`<slug>_1.jpg`)だが、**保存するときは時間帯の名前を付ける**
# (`<slug>_day.jpg`)。番号のままだと台本を書くときにどれが夜か分からないため。
# 番号と時間帯の対応は配布ページで1セットずつ確認済み:
#   1=日中 / 2=夕方 / 3=夜(または夜・照明ON) / 4=夜・照明OFF
# 5枚以上のセットはこの規則から外れるので、そのセットだけ個別に並べてある。
THREE = ["day", "evening", "night"]  # 日中 / 夕方 / 夜
FOUR = ["day", "evening", "night_lit", "night_dark"]  # 夜は照明ON/OFFの2枚

MINCHIRIE: list[tuple[str, list[str], str]] = [
    # お金の現場
    ("atm_corner", THREE, "ATMコーナー。引き出し・振込の失敗"),
    ("in_convenience_store", ["day"], "コンビニの店内。ついで買い・電子マネー"),
    ("convenience_store", THREE, "コンビニ外観"),
    ("supermarket", ["day"], "スーパーマーケット。食費"),
    ("vending_machine", THREE, "自動販売機。小銭の浪費"),
    ("shopping_arcade", THREE, "アーケード商店街"),
    ("mall2", ["day"], "ショッピングモール。衝動買い"),
    ("restaurant", THREE, "レストラン。外食費"),
    ("cafe", THREE, "喫茶店。サブスク・交際費の話にも"),
    # 解説の場所(めたんが落ち着いて話す部屋)
    ("living2", FOUR, "リビング。解説パートの定位置"),
    ("retro_living", ["lit", "dark"], "昭和レトロな茶の間。昔話・年金の話(照明ON/OFF)"),
    ("single_room3", FOUR, "一人部屋。ずんだもんの部屋"),
    ("cluttered_room", [
        "day", "evening", "night_lit", "night_dark_open", "night_dark_closed",
        # 6枚目以降は「少し散らかった部屋」。散らかり具合の差分として使える。
        "light_day", "light_evening", "light_night_lit",
        "light_night_dark_open", "light_night_dark_closed",
    ], "散らかった部屋。浪費の結果(light_* は少し散らかった版)"),
    ("pc_room", ["day", "evening", "night_lit", "night_dark", "night_screen"],
     "パソコン部屋。ネット通販・ネット証券(night_screen は画面だけ光っている)"),
    # 制度・大きい買い物
    ("medium_office", FOUR, "会社のオフィス。給料・社会保険・年末調整"),
    ("high_rise_building", THREE, "高層ビル外観。金融機関っぽい絵"),
    ("condominium", THREE, "マンション。住宅ローン・家賃"),
    ("house2", FOUR, "一戸建て。持ち家"),
    ("hospital_lobby", THREE, "病院の受付。医療費・高額療養費"),
    ("hospital", FOUR, "病院。医療保険"),
    ("police_station", THREE, "警察署。詐欺・トラブル"),
    ("city_station", THREE, "繁華街の駅前。つかみの引きの絵"),
    # --- もともと haikei/ のzipで手に入れた分。zipの中身と配布元の番号付きURLが
    #     バイト一致することを確認済みなので、zipが無くてもここから同じ名前で復元できる。
    ("apartment", FOUR, "アパート外観。家賃・初期費用"),
    ("mall", ["day", "shutter", "lightsoff", "lightsoff_shutter"], "ショッピングモール。衝動買い"),
    ("building_hallway", FOUR, "ビルの廊下。会社・窓口"),
    ("hotel_entrance", THREE, "ホテルの入り口。旅行費"),
    ("residential_street2", FOUR, "住宅街。持ち家・近所"),
    ("facility2", FOUR, "何かの施設。役所・窓口っぽい絵"),
    ("library_room", FOUR, "図書室。調べる・勉強する"),
    ("levee_trail", THREE, "土手の遊歩道。落ち込んで歩く"),
    ("under_bridge", THREE, "橋の下。どん底"),
    ("country_road2", FOUR, "田舎道。実家・帰省"),
    ("urban_street", THREE, "都会の街中。出費のきっかけ"),
    ("casual_restaurant", THREE, "飲食店の店内。外食費・おごり"),
]

# ---------------------------------------------------------------- BGM (魔王魂)
#
# 直リンクの形: https://maou.audio/dl/<スラッグ>/maou_<スラッグ>.mp3
# 商用利用可・クレジット表記は任意・YouTubeの収益化も可。
# 禁止は3つだけ: 自作と偽る / 音源そのものの再配布・販売 / AIの学習や生成への利用。
MAOU_BASE = "https://maou.audio/dl"

# (スラッグ, 保存名, 曲名と使いどころ)
#
# **曲は聴いて決めていない**(配布元が付けているムードのタグで選んである)。
# 1本目を作るときに実際に聴いて、合わないものは差し替えること。
BGM: list[tuple[str, str, str]] = [
    ("bgm_acoustic50", "kaisetsu", "至福の隙間。のどか・午後。めたんの解説パート(既定)"),
    ("bgm_acoustic27", "nichijou", "いい日になあれ。明るい・爽やか。つかみ・日常の場面"),
    ("bgm_piano25", "ukiuki", "Cookie Cookie。元気・軽快。ずんだもんが浮かれて買う場面"),
    ("bgm_piano36", "kinchou", "宿命のシナリオ。緊張・荘厳。請求が来る直前"),
    ("bgm_neorock83", "panic", "厳戒態勢。切迫。やらかしが発覚して慌てる場面"),
    ("bgm_piano24", "ochikomi", "いつかの秋空。悲しい・敗北。落ち込む場面"),
    ("bgm_piano17", "kaimei", "誰も知らない雪の城。シリアス・推理。仕組みを解き明かす"),
    ("bgm_piano30", "maemuki", "Departure。明るい・元気。対策を話す場面"),
    ("bgm_piano32", "shime", "脈動。クライマックス・勇気。〆"),
]

# ---------------------------------------------------------------- 効果音 (効果音ラボ)
#
# 直リンクの形: https://soundeffect-lab.info/sound/<category>/mp3/<name>.mp3
SE_BASE = "https://soundeffect-lab.info/sound"

# (カテゴリ, ファイル名, 用途メモ)
SOUND_EFFECTS: list[tuple[str, str, str]] = [
    # お金まわり (various)
    ("various", "clearing1", "レジスターで精算"),
    ("various", "money1", "お金がジャラジャラ"),
    ("various", "money-drop1", "お金を落とす(1枚)"),
    ("various", "money-drop2", "お金をばらまく"),
    ("various", "wallet-open1", "財布を開ける"),
    ("various", "wallet-close1", "財布を閉じる"),
    ("various", "purse-in1", "財布からお金を取り出す"),
    ("various", "doorchime1", "ドアチャイム(店に入る)"),
    # 寸劇の演出 (anime)
    ("anime", "shock1", "ショック。請求を見た瞬間"),
    ("anime", "levelup1", "レベルアップ。対策が分かった"),
    ("anime", "chan-chan1", "ちゃんちゃん♪ オチ"),
    ("anime", "drum-roll1", "ドラムロール。金額発表の前"),
    ("anime", "correct1", "クイズ正解(ピンポン)"),
    ("anime", "incorrect1", "クイズ不正解(ブブー)"),
    ("anime", "shakin1", "シャキーン。決め台詞"),
    ("anime", "shine1", "きらきら。お得な話"),
    ("anime", "heart1", "心臓の鼓動。嫌な予感"),
    ("anime", "jump-anime1", "ジャンプ。慌てる"),
    # 画面演出 (anime)
    ("anime", "amount-display1", "金額表示。@money を出す瞬間"),
    ("anime", "text-impact1", "文字表示の衝撃音。@telop のデカ文字"),
    ("anime", "sceneswitch1", "シーン切り替え。@scene の場面転換"),
    ("anime", "jean1", "ジャン。何かを出す(旧 jaan.mp3 の原本)"),
    ("anime", "nyu1", "ニュッ。登場(旧 nyu.mp3 の原本)"),
    # 立ち絵の出入り (Skit.tsx が自動で鳴らす。台本の @se とは別枠)
    ("anime", "machdash1", "超高速ダッシュ。キャラが画面外からシャッと入ってくる"),
    ("anime", "pa1", "パッ。登場の候補(machdash1 より軽い)"),
    ("anime", "flee1", "ピューンと逃げる。キャラが画面外へ消える"),
    # ずんだもんの反応 (anime)
    ("anime", "surprise1", "驚く"),
    ("anime", "despair1", "絶望。請求額を見て崩れ落ちる"),
    ("anime", "drop1", "落ち込む"),
    ("anime", "stupid1", "間抜け。軽い気持ちでやらかす"),
    ("anime", "flash1", "ひらめく。対策が分かった"),
    ("anime", "tsukkomi-1", "ビシッとツッコミ。めたんが止める"),
    ("anime", "tin1", "チーン。終わった感"),
    # 事務・連絡 (machine)
    ("machine", "phone-ringtone1", "電話の着信音。督促"),
    ("machine", "printer-print1", "プリンタで印刷。明細"),
    ("machine", "keyboard1", "キーボード。ネットで申し込む"),
]


def targets(only: str | None) -> list[tuple[str, Path, str, str]]:
    """(URL, 保存先, 参照元, メモ) の一覧を作る。"""
    out: list[tuple[str, Path, str, str]] = []
    if only in (None, "backgrounds"):
        for slug, labels, note in MINCHIRIE:
            page = f"https://min-chi.material.jp/fm/bg_c/{slug}/"
            # 配布元のURLは番号、保存名は時間帯名。
            for n, label in enumerate(labels, start=1):
                url = f"{MINCHIRIE_BASE}/{slug}/{slug}_{n}.jpg"
                dst = ROOT / "assets" / "backgrounds" / "minchirie" / f"{slug}_{label}.jpg"
                out.append((url, dst, page, note))
    if only in (None, "se"):
        for category, name, note in SOUND_EFFECTS:
            url = f"{SE_BASE}/{category}/mp3/{name}.mp3"
            dst = ROOT / "assets" / "se" / "lab" / f"{name}.mp3"
            out.append((url, dst, f"{SE_BASE}/{category}/", note))
    if only in (None, "bgm"):
        for slug, name, note in BGM:
            url = f"{MAOU_BASE}/{slug}/maou_{slug}.mp3"
            dst = ROOT / "assets" / "bgm" / "maou" / f"{name}.mp3"
            out.append((url, dst, f"https://maou.audio/{slug}/", note))
    return out


def fetch(url: str, dst: Path, referer: str) -> tuple[bool, str]:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Referer": referer})
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            data = res.read()
    except urllib.error.HTTPError as e:
        return False, f"HTTP {e.code}"
    except Exception as e:  # ネットワーク断・タイムアウトなど
        return False, str(e)
    if len(data) < 1024:
        return False, f"中身が小さすぎます ({len(data)} bytes)"
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_bytes(data)
    return True, f"{len(data) // 1024} KB"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=("backgrounds", "se", "bgm"), help="種類を絞って落とす")
    ap.add_argument("--force", action="store_true", help="既にあるファイルも上書きする")
    ap.add_argument("--list", action="store_true", help="落とさずに一覧だけ表示する")
    ap.add_argument("--sleep", type=float, default=0.6,
                    help="1件ごとの待ち時間(秒)。配布元に負荷を掛けないため")
    args = ap.parse_args()

    items = targets(args.only)

    if args.list:
        for url, dst, _ref, note in items:
            mark = "有" if dst.is_file() else "--"
            print(f"[{mark}] {dst.relative_to(ROOT)}  <- {url}  ({note})")
        print(f"\n計 {len(items)} 件")
        return 0

    ok = skip = fail = 0
    failures: list[tuple[str, str]] = []
    for url, dst, ref, _note in items:
        rel = dst.relative_to(ROOT)
        if dst.is_file() and not args.force:
            skip += 1
            continue
        good, info = fetch(url, dst, ref)
        if good:
            ok += 1
            print(f"  取得: {rel} ({info})")
        else:
            fail += 1
            failures.append((url, info))
            print(f"  失敗: {rel} ({info})", file=sys.stderr)
        time.sleep(args.sleep)

    print(f"\n取得 {ok} / スキップ {skip} / 失敗 {fail}")
    if failures:
        print("\n失敗したもの(配布元でファイル名が変わった可能性があります。"
              "配布ページを開いて直リンクを確認してください):", file=sys.stderr)
        for url, info in failures:
            print(f"  - {url} ({info})", file=sys.stderr)
        print("\nみんちりえ: https://min-chi.material.jp/category/fm/bg_c/", file=sys.stderr)
        print("効果音ラボ: https://soundeffect-lab.info/sound/", file=sys.stderr)
    return 1 if fail and not ok else 0


if __name__ == "__main__":
    raise SystemExit(main())
