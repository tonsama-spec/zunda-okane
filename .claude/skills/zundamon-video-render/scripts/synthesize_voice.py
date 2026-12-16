"""
台本テキスト(ずんだもん:/四国めたん: 形式)から VOICEVOX で音声(wav)を一括生成するスクリプト。
もう一方のチャンネル(C:\\Users\\とん\\Desktop\\ずんだ\\generate.py)と同じ仕組みの流用で、
声の割り当ても同じ本家の組み合わせ(ずんだもん=ノーマル, 四国めたん=ノーマル)にしている。

使い方:
  1. VOICEVOXエンジンを起動しておく (VOICEVOX.exe を起動するか、
     "C:\\Program Files\\VOICEVOX\\vv-engine\\run.exe" を直接実行)
  2. python synthesize_voice.py script.txt --out audio/<name>
  3. audio/<name>/ に 001.wav, 002.wav, ... が出力される

台本フォーマット (1行1セリフ):
  ずんだもん: セリフ本文
  四国めたん: セリフ本文
  # から始まる行はコメントとして無視、空行は無視

読み指定 {漢字|よみ} と画面指示ディレクティブ(@cover, @bullet, @profile, @clear)は
script_format.py が解釈する。このスクリプトは読み指定を「よみ」側に展開した文を
VOICEVOXに渡すので、字幕を漢字のままにしても読み間違いが起きない。

声の割り当ては SPEAKERS を見て調整してください。
http://127.0.0.1:50021/speakers で全話者・スタイルの一覧とIDが見られます。
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from urllib import request
from urllib.parse import urlencode

sys.path.insert(0, str(Path(__file__).resolve().parent))
from script_format import ScriptFormatError, parse_script  # noqa: E402

ENGINE = "http://127.0.0.1:50021"

# ずんだもん・四国めたん本来のVOICEVOX話者id(もう一方のチャンネルと同じ)。
SPEAKERS: dict[str, int] = {
    "ずんだもん": 3,  # ずんだもん(ノーマル)
    "四国めたん": 2,  # 四国めたん(ノーマル)
    # 立ち絵なしのモブ役(固定)。IDは `http://127.0.0.1:50021/speakers` で確認・変更できる。
    "天の声": 30,  # No.7(アナウンス) — ナレーション・神視点用
    "妻": 9,       # 波音リツ(ノーマル) — 落ち着いた大人の女性
    "同僚": 11,    # 玄野武宏(ノーマル) — 標準的な成人男性
}

VOICE_PARAMS: dict[str, dict[str, float]] = {
    "ずんだもん": {"speedScale": 1.21, "intonationScale": 1.30, "pitchScale": 0.0,
                   "volumeScale": 1.0, "prePhonemeLength": 0.05, "postPhonemeLength": 0.20},
    "四国めたん": {"speedScale": 1.155, "intonationScale": 1.20, "pitchScale": 0.0,
                   "volumeScale": 1.0, "prePhonemeLength": 0.05, "postPhonemeLength": 0.20},
    # モブ役はずんだもん/めたんほど誇張しない(地の声に近い落ち着いたテンポ)。
    "天の声": {"speedScale": 1.05, "intonationScale": 1.0, "pitchScale": 0.0,
               "volumeScale": 1.0, "prePhonemeLength": 0.05, "postPhonemeLength": 0.20},
    "妻": {"speedScale": 1.1, "intonationScale": 1.05, "pitchScale": 0.0,
           "volumeScale": 1.0, "prePhonemeLength": 0.05, "postPhonemeLength": 0.20},
    "同僚": {"speedScale": 1.1, "intonationScale": 1.05, "pitchScale": 0.0,
             "volumeScale": 1.0, "prePhonemeLength": 0.05, "postPhonemeLength": 0.20},
}
DEFAULT_PARAMS = {"speedScale": 1.155, "intonationScale": 1.2, "pitchScale": 0.0,
                   "volumeScale": 1.0, "prePhonemeLength": 0.05, "postPhonemeLength": 0.2}

def http_post(path: str, params: dict, body: bytes | None = None) -> bytes:
    url = f"{ENGINE}{path}?{urlencode(params)}"
    req = request.Request(url, data=body if body is not None else b"", method="POST")
    if body is not None:
        req.add_header("Content-Type", "application/json")
    with request.urlopen(req, timeout=60) as resp:
        return resp.read()


def load_yomi(path: Path) -> list[tuple[str, str]]:
    """その回だけの読み置換(`表記<TAB>よみ`)を読む。

    台本本体にフリガナを書かないためのファイル。毎回出る語は
    `assets/yomi/dictionary.tsv` + `tools/sync_voicevox_dict.py` で
    VOICEVOXのユーザー辞書に登録する。こちらは文脈で読みが変わる語
    (「今日」きょう/こんにち など)や、その回限りの固有名詞に使う。

    長い表記から先に置換するので、部分一致で壊れない。
    """
    pairs: list[tuple[str, str]] = []
    for lineno, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        s = raw.strip()
        if not s or s.startswith("#"):
            continue
        parts = raw.split("	")
        if len(parts) < 2 or not parts[0].strip() or not parts[1].strip():
            raise SystemExit(
                f"{path.name}:{lineno} `表記<TAB>よみ` の2列で書きます: {raw!r}"
            )
        pairs.append((parts[0].strip(), parts[1].strip()))
    pairs.sort(key=lambda kv: len(kv[0]), reverse=True)
    return pairs


def apply_yomi(text: str, pairs: list[tuple[str, str]]) -> str:
    for surface, yomi in pairs:
        text = text.replace(surface, yomi)
    return text


def synth(text: str, style_id: int, params: dict[str, float]) -> bytes:
    query = json.loads(http_post("/audio_query", {"text": text, "speaker": style_id}))
    for k, v in params.items():
        if k in query:
            query[k] = v
    return http_post("/synthesis", {"speaker": style_id}, json.dumps(query).encode("utf-8"))


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("script", help="台本テキスト (ずんだもん:/四国めたん: 形式)")
    p.add_argument("--out", default="audio", help="出力フォルダ")
    p.add_argument("--yomi", default=None,
                   help="その回だけの読み置換ファイル(既定: 台本と同じフォルダの yomi.tsv)")
    p.add_argument("--no-yomi", action="store_true", help="読み置換を使わない")
    args = p.parse_args()

    script_path = Path(args.script)
    if not script_path.exists():
        print(f"台本が見つかりません: {script_path}", file=sys.stderr)
        return 1

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    # その回だけの読み置換。既定では台本と同じフォルダの yomi.tsv を自動で見る。
    yomi_pairs: list[tuple[str, str]] = []
    if not args.no_yomi:
        yomi_path = Path(args.yomi) if args.yomi else script_path.parent / "yomi.tsv"
        if yomi_path.is_file():
            yomi_pairs = load_yomi(yomi_path)
            print(f"読み置換: {yomi_path} ({len(yomi_pairs)}件)")
        elif args.yomi:
            print(f"読み置換ファイルが見つかりません: {yomi_path}", file=sys.stderr)
            return 1

    try:
        request.urlopen(f"{ENGINE}/version", timeout=2).read()
    except Exception:
        print("VOICEVOXエンジンに接続できません。先にエンジンを起動してください。", file=sys.stderr)
        return 2

    try:
        items = parse_script(script_path)
    except ScriptFormatError as e:
        print(f"台本の書式エラー: {e}", file=sys.stderr)
        return 4

    if not items:
        print("セリフが1件も見つかりませんでした。", file=sys.stderr)
        return 3

    for i, line in enumerate(items, start=1):
        sid = SPEAKERS.get(line.speaker)
        if sid is None:
            print(f"  [skip] 未登録の話者: {line.speaker} (SPEAKERSに追加してください)", file=sys.stderr)
            continue
        out = out_dir / f"{i:03d}.wav"
        params = VOICE_PARAMS.get(line.speaker, DEFAULT_PARAMS)
        speech = apply_yomi(line.speech, yomi_pairs) if yomi_pairs else line.speech
        if speech != line.speech:
            print(f"[{i:03d}] {line.speaker} -> {out.name}: {speech}  (読み置換あり)")
        else:
            print(f"[{i:03d}] {line.speaker} -> {out.name}: {speech}")
        out.write_bytes(synth(speech, sid, params))

    print(f"完了: {out_dir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
