"""台本テキストの共通パーサ(お金チャンネル / 寸劇形式)。

音声合成(synthesize_voice.py)とシーン組み立て(build_scene.py)が同じ解釈をしないと
字幕と音声がずれるため、フォーマットの解釈はこのモジュールに集約している。

本紹介チャンネル(zundamon-jikkyou)から持ってきたが、画面指示は寸劇用に入れ替えてある
(@cover / @profile は本紹介専用だったので廃止。代わりに @scene / @bgm / @telop /
@money / @camera / @se を足した)。

## 基本形

    ずんだもん: セリフ本文
    四国めたん: セリフ本文

`#` から始まる行はコメント、空行は無視。

## 立ち絵なしのモブ役

    天の声: ナレーション的な一言
    妻: 電話口からの一言
    同僚: 画面に出てこない同僚の一言

`天の声` / `妻` / `同僚` は立ち絵を持たない固定の声(Remotion側では話者名タグ付きの
点線キャプションになる)。声の割り当ては `synthesize_voice.py` の `SPEAKERS` を見る。
新しい役を増やすときは `synthesize_voice.py`(SPEAKERS/VOICE_PARAMS)と
`build_scene.py`(SPEAKER_KEY、"mob" にマップする)の両方に登録する。

## 0. 表情指定 話者(表情)

話者名の後ろに括弧で表情を書くと、その行の立ち絵が切り替わる。
省略した行は build_scene.py がセリフのキーワードから推測する(普通になりがちなので、
動かしたいところには明示的に書く)。

    ずんだもん(驚き): え!? そんなことあるのだ!?
    四国めたん(悲しい): それがそうでもないのよ。

使える表情: 普通 / 嬉しい / 驚き / 悲しい / 怒り
(normal / happy / surprised / sad / angry と英語で書いてもよい)

**ずんだもんの「驚き」は自動で両手を挙げるポーズ(handsup)に変わる。** 慌てる場面は
表情を「驚き」にするだけでよく、ポーズ用のディレクティブは要らない。

## 1. 読み指定 {漢字|よみ}

字幕には「漢字」を表示し、読み上げには「よみ」を使う。
VOICEVOXが固有名詞や難読語を読み間違えるのを、字幕をひらがなにせず直せる。

    四国めたん: {元利均等返済|がんりきんとうへんさい}という方式よ。
      → 字幕:   元利均等返済という方式よ。
      → 読み上げ: がんりきんとうへんさいという方式よ。

金額・利率は読み間違えやすいので、桁の大きい数字ほど読み指定を付ける。

    ずんだもん: {18%|じゅうはちパーセント}なんて聞いてないのだ!

字幕側は半角の `!` `?` も自動で全角(`！` `？`)に変換される(読み上げ側は半角のまま)。
台本には半角で書いてよい。

## 2. 画面指示ディレクティブ

セリフ行の「前」に書く。`@scene` / `@bgm` / `@image` / `@bullet` / `@money` は、`@clear` か
別のディレクティブが来るまで表示が続く。`@telop` / `@camera` / `@se` は**その次の
1セリフだけ**に効く(瞬間的な演出のため)。

### 場面を切り替える

    @scene: backgrounds/konbini.png
        背景をこの画像に切り替える。切り替わる瞬間は短い暗転が入る。
        寸劇は「ずんだもんが失敗する現場」と「めたんが解説する部屋」を
        行き来するので、場面が変わったら必ず書く。
        (省略した場合は build_scene.py の --bg で渡した背景のまま)

### BGMを切り替える

    @bgm: panic
        ここからBGMをこの曲に切り替える(`assets/bgm/` 以下を名前で再帰的に探す)。
        切り替わるときは前後0.5秒でフェードするので、ぶつ切りにはならない。
        最初の @bgm より前は build_scene.py の --bgm で渡した曲が鳴る。

        使える曲(用途は tools/fetch_assets.py の表を参照):
          kaisetsu(解説・既定) nichijou(日常) ukiuki(浮かれる) kinchou(緊張)
          panic(慌てる) ochikomi(落ち込む) kaimei(解き明かす) maemuki(対策) shime(〆)

        **1本で使うのは3〜5曲まで。** 場面ごとに全部変えると落ち着かない。

### 画面中央の表示(続く)

    @image: irasutoya/chokin_tsuchou.png
        中央に画像を1枚表示する。白い台紙を敷いてから乗せるので、
        いらすとやの透過PNGでも背景に埋もれない。

    @bullet: リボ払いは残高が減らない
        中央の白いパネルに箇条書きを1行追記する。続けて書くと積み上がる。

    @bullet: irasutoya/chokin_tsuchou.png | 毎月1万円を積み立てる
        画像パス付きで書くと、文言の左にアイコンを添える。

    @money: 借りた額 | 10万円
        金額パネルを1行追記する(ラベルと金額の2列)。続けて書くと積み上がる。
        金額は**計算済みの文字列をそのまま書く**(ここで計算させない)。

    @money: 1年後に返す額 | 11万8千円 | bad
        3つめに `bad` を付けると赤、`good` を付けると緑で出る。
        痛い数字を赤くするために使う(省略時は黒)。

    @graph: bar | 4年5ヵ月の収支 | 使った額=1690000:bad | 払った額=1060000 | 残高=1021038:bad
        中央にグラフを1つ表示する。種類は4つ:
          bar   … 横棒。金額を並べて「どれが大きいか」を見せる
          stack … 積み上げ(合計を100%にした内訳)。「2万円のうち手数料が1.5万」など
          line  … 折れ線。月ごと・年ごとの推移
          donut … ドーナツ(割合)。2〜4項目の構成比
        形式: `種類 | タイトル | ラベル=値 | ラベル=値 ...`
        値は**数値だけ**書く(カンマは入れてよい)。単位は `unit=ヵ月` のように指定する
        (省略時は「円」)。値のあとに `:bad` / `:good` を付けると色が変わる。
        **項目は2つ以上必要**。グラフの数字も台本側で計算済みのものを書く。

    @clear
        中央の表示を消す。

### 瞬間的な演出(次の1セリフだけ)

    @telop: 大失敗なのだ
        画面いっぱいのデカ文字テロップ。ずんだもんがやらかした瞬間に1回だけ使う。
        **回数の上限は無い。衝撃的な数字が出たときに使う。**
        ただし多用すると効かなくなるので、画面の数字を読み上げるだけの行には付けない。

    @telop: 手数料 3000円 | 3000
        `|` のあとに文字を書くと、その部分だけアクセント色(赤)になる。

    @camera: zoom
        そのセリフのカメラワーク。
          zoom     … 寄る(詰め寄る・強調)
          wide     … 引く(場面を見せる・落ち着く)
          shake    … 揺れる(衝撃・ショック)
          drift    … ゆっくり流れる(既定。何も書かないとこれ)
          zoomSolo … (2026-12-15時点、台本では未使用。試作したが見た目が
                     イメージと違ったため保留中。値としては受け付ける)
        **何も書かなければ drift が掛かる**ので、普通のセリフには書かなくてよい。

    @se: shock1
        効果音を鳴らす(`assets/se/` 以下を名前で再帰的に探すのでフォルダ名は要らない)。
        一覧は assets/LICENSES.md を参照。

    @exit: 同僚
        **その役をこのセリフで画面外へ去らせる。** 立ち位置の外側へスライドアウトし、
        退場の効果音が鳴る。以降その場面には出てこない。
        去ると言ったセリフの**次の行**に書く(言い終わってから去るため):

            同僚: あ、用事思い出したから失礼するっす
            @exit: 同僚
            ずんだもん(驚き): 逃げたのだ!?

        役名は話者名と同じ綴りで書く(`ずんだもん` / `四国めたん` / `同僚` など)。
        **指示が無ければ誰も去らない。** 黙ったまま最後までいる演出が普通にあるので、
        「最後に喋ったから帰るだろう」という推測はしない。
        登場(スライドイン)は指示不要で、その場面で最初に喋った行から自動で入る。

画像・背景のパスは `assets/` フォルダからの相対パスで書く
(例: `backgrounds/konbini.png`)。効果音だけは拡張子なしの名前で書く。
"""

from __future__ import annotations

import re
import sys
from dataclasses import dataclass
from pathlib import Path

LINE_RE = re.compile(
    r"^\s*(?P<name>[^\s:：(（]+)\s*"
    r"(?:[(（](?P<emotion>[^)）]*)[)）])?\s*"
    r"[:：]\s*(?P<text>.+?)\s*$"
)

# 台本に書く表情名 -> 立ち絵のファイル名(base_<emotion>.png など)
EMOTION_ALIASES = {
    "普通": "normal", "ふつう": "normal", "無表情": "normal", "normal": "normal",
    "嬉しい": "happy", "うれしい": "happy", "喜び": "happy", "笑顔": "happy", "happy": "happy",
    "驚き": "surprised", "驚いた": "surprised", "びっくり": "surprised", "surprised": "surprised",
    "悲しい": "sad", "かなしい": "sad", "落ち込み": "sad", "sad": "sad",
    "怒り": "angry", "怒": "angry", "angry": "angry",
}

DIRECTIVE_RE = re.compile(r"^\s*@(?P<key>[A-Za-z0-9_-]+)\s*(?::\s*(?P<arg>.*?))?\s*$")
READING_RE = re.compile(r"\{([^{}|]*)\|([^{}|]*)\}")

# 表示が続くもの / その1セリフだけのもの
PERSISTENT_DIRECTIVES = ("scene", "bgm", "image", "bullet", "money", "graph", "clear")
ONESHOT_DIRECTIVES = ("telop", "camera", "se", "exit")
KNOWN_DIRECTIVES = PERSISTENT_DIRECTIVES + ONESHOT_DIRECTIVES

CAMERA_MOVES = ("zoom", "wide", "shake", "drift", "zoomSolo")
MONEY_TONES = ("good", "bad", "plain")
GRAPH_KINDS = ("bar", "stack", "line", "donut")


class ScriptFormatError(Exception):
    """台本の書式が不正なときに投げる。"""


@dataclass
class Line:
    speaker: str
    text: str  # 字幕用 (漢字のまま)
    speech: str  # 読み上げ用 (読み指定を展開済み)
    overlay: dict | None = None  # 画面中央の表示 (None なら何も出さない)
    emotion: str | None = None  # 立ち絵の表情 (None なら自動判定にまかせる)
    bg: str | None = None  # そのセリフ時点の背景 (assets/ からの相対パス)
    bgm: str | None = None  # そのセリフ時点のBGM (拡張子なしの名前)
    camera: str = "drift"  # カメラワーク
    telop: dict | None = None  # デカ文字テロップ {"text": ..., "emphasis": ...}
    se: str | None = None  # 効果音の名前 (拡張子なし)
    exit: str | None = None  # このセリフで画面外へ去る役名


_SUBTITLE_PUNCT = str.maketrans({"!": "！", "?": "？"})


def to_subtitle(text: str) -> str:
    """{漢字|よみ} を漢字側に展開し、!/? を全角にする(字幕用)。"""
    expanded = READING_RE.sub(lambda m: m.group(1), text)
    return expanded.translate(_SUBTITLE_PUNCT)


def to_speech(text: str) -> str:
    """{漢字|よみ} をよみ側に展開する(読み上げ用)。"""
    return READING_RE.sub(lambda m: m.group(2), text)


def _split_args(arg: str) -> list[str]:
    return [p.strip() for p in arg.split("|")]


def _directive_to_overlay(key: str, arg: str, bullets: list[dict], moneys: list[dict]) -> dict:
    """表示が続く系のディレクティブ(image / bullet / money)を overlay 辞書に変換する。"""
    if key == "image":
        parts = _split_args(arg)
        if not parts or not parts[0]:
            raise ScriptFormatError("@image: に画像のパスがありません")
        return {"type": "image", "src": parts[0]}

    if key == "bullet":
        if not arg:
            raise ScriptFormatError("@bullet: に本文がありません")
        if "|" in arg:
            icon_part, text_part = arg.split("|", 1)
            icon, text = icon_part.strip(), text_part.strip()
            if not icon or not text:
                raise ScriptFormatError(
                    "@bullet: アイコン付きは `画像パス | 文言` の形式で書きます: " + arg
                )
            bullets.append({"text": text, "icon": icon})
        else:
            bullets.append({"text": arg, "icon": None})
        return {"type": "bullets", "items": list(bullets)}

    if key == "money":
        parts = _split_args(arg)
        if len(parts) < 2 or not parts[0] or not parts[1]:
            raise ScriptFormatError(
                "@money: は `ラベル | 金額` の形式で書きます"
                "(3つめに good/bad を付けてもよい): " + arg
            )
        tone = parts[2] if len(parts) > 2 and parts[2] else "plain"
        if tone not in MONEY_TONES:
            raise ScriptFormatError(
                "@money: の3つめは " + "/".join(MONEY_TONES) + " のどれかです: " + tone
            )
        moneys.append({"label": parts[0], "value": parts[1], "tone": tone})
        return {"type": "money", "items": list(moneys)}

    if key == "graph":
        parts = _split_args(arg)
        if len(parts) < 3:
            raise ScriptFormatError(
                "@graph: は `種類 | タイトル | ラベル=値 | ラベル=値 ...` の形式で書きます"
                "(種類は " + "/".join(GRAPH_KINDS) + "): " + arg
            )
        kind, title = parts[0], parts[1]
        if kind not in GRAPH_KINDS:
            raise ScriptFormatError(
                "@graph: の種類は " + "/".join(GRAPH_KINDS) + " のどれかです: " + kind
            )
        unit = "円"
        items: list[dict] = []
        for part in parts[2:]:
            if part.startswith("unit="):
                unit = part[len("unit="):].strip()
                continue
            if "=" not in part:
                raise ScriptFormatError(
                    "@graph: の各項目は `ラベル=値` の形式で書きます"
                    "(値のあとに :good / :bad を付けてもよい): " + part
                )
            label, rest = part.split("=", 1)
            tone = "plain"
            if ":" in rest:
                rest, tone = rest.rsplit(":", 1)
                tone = tone.strip()
                if tone not in MONEY_TONES:
                    raise ScriptFormatError(
                        "@graph: の項目の色は " + "/".join(MONEY_TONES) + " のどれかです: " + tone
                    )
            raw = rest.strip().replace(",", "")
            try:
                value = float(raw)
            except ValueError:
                raise ScriptFormatError(
                    "@graph: の値は数値で書きます(単位は unit= で指定する): " + part
                ) from None
            if not label.strip():
                raise ScriptFormatError("@graph: のラベルが空です: " + part)
            items.append({"label": label.strip(), "value": value, "tone": tone})
        if len(items) < 2:
            raise ScriptFormatError("@graph: は項目が2つ以上必要です: " + arg)
        if kind in ("stack", "donut") and any(i["value"] < 0 for i in items):
            raise ScriptFormatError("@graph: " + kind + " に負の値は使えません: " + arg)
        return {"type": "graph", "kind": kind, "title": title, "unit": unit, "items": items}

    raise ScriptFormatError("不明なディレクティブです: @" + key)


def parse_text(text: str, *, warn: bool = True) -> list[Line]:
    out: list[Line] = []
    overlay: dict | None = None
    bullets: list[dict] = []
    moneys: list[dict] = []
    bg: str | None = None
    bgm: str | None = None
    # その1セリフだけに効く指示。セリフ行を1つ食べたらリセットする。
    camera = "drift"
    telop: dict | None = None
    se: str | None = None
    exit_role: str | None = None

    for lineno, raw in enumerate(text.splitlines(), start=1):
        s = raw.strip()
        if not s or s.startswith("#"):
            continue

        d = DIRECTIVE_RE.match(s)
        if d:
            key = d.group("key").lower()
            arg = (d.group("arg") or "").strip()

            if key not in KNOWN_DIRECTIVES:
                raise ScriptFormatError(
                    f"{lineno}行目: 不明なディレクティブ @{key} "
                    f"(使えるのは {', '.join('@' + k for k in KNOWN_DIRECTIVES)})"
                )

            if key == "exit":
                if not arg:
                    raise ScriptFormatError(f"{lineno}行目: @exit: に役名がありません")
                exit_role = arg
                continue

            if key == "clear":
                overlay, bullets, moneys = None, [], []
                continue
            if key == "scene":
                if not arg:
                    raise ScriptFormatError(f"{lineno}行目: @scene: に背景のパスがありません")
                bg = _split_args(arg)[0]
                continue
            if key == "bgm":
                if not arg:
                    raise ScriptFormatError(f"{lineno}行目: @bgm: に曲の名前がありません")
                bgm = _split_args(arg)[0]
                continue
            if key == "camera":
                if arg not in CAMERA_MOVES:
                    raise ScriptFormatError(
                        f"{lineno}行目: @camera: は {'/'.join(CAMERA_MOVES)} のどれかです: {arg}"
                    )
                camera = arg
                continue
            if key == "telop":
                if not arg:
                    raise ScriptFormatError(f"{lineno}行目: @telop: に文言がありません")
                parts = _split_args(arg)
                telop = {"text": parts[0], "emphasis": parts[1] if len(parts) > 1 else None}
                continue
            if key == "se":
                if not arg:
                    raise ScriptFormatError(f"{lineno}行目: @se: に効果音の名前がありません")
                se = _split_args(arg)[0]
                continue

            # ここに来るのは image / bullet / money
            if key != "bullet":
                bullets = []
            if key != "money":
                moneys = []
            try:
                overlay = _directive_to_overlay(key, arg, bullets, moneys)
            except ScriptFormatError as e:
                raise ScriptFormatError(f"{lineno}行目: {e}") from None
            continue

        m = LINE_RE.match(s)
        if not m:
            if warn:
                print(f"  [skip] {lineno}行目をパースできませんでした: {raw}", file=sys.stderr)
            continue

        raw_emotion = (m.group("emotion") or "").strip()
        emotion = None
        if raw_emotion:
            emotion = EMOTION_ALIASES.get(raw_emotion)
            if emotion is None:
                raise ScriptFormatError(
                    f"{lineno}行目: 知らない表情です: ({raw_emotion}) "
                    f"使えるのは {', '.join(dict.fromkeys(EMOTION_ALIASES.values()))} "
                    f"(日本語なら 普通/嬉しい/驚き/悲しい/怒り)"
                )

        body = m.group("text")
        out.append(
            Line(
                speaker=m.group("name"),
                text=to_subtitle(body),
                speech=to_speech(body),
                overlay=overlay,
                emotion=emotion,
                bg=bg,
                bgm=bgm,
                camera=camera,
                telop=telop,
                se=se,
                exit=exit_role,
            )
        )
        # 瞬間的な演出は1セリフで使い切る。
        camera, telop, se, exit_role = "drift", None, None, None

    return out


def parse_script(path: str | Path, *, warn: bool = True) -> list[Line]:
    return parse_text(Path(path).read_text(encoding="utf-8"), warn=warn)
