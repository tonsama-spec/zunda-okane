"""
synthesize_voice.py が出した audio/<name>/*.wav と台本テキスト、背景画像/動画を、
Remotion が読める形 (remotion/public/...) にコピー & data JSON を生成する。

本紹介チャンネル(zundamon-jikkyou)の同名スクリプトが元だが、寸劇形式に合わせて
以下を足してある:

  - **背景がセリフごとに変わる**(@scene)。使われた背景を全部コピーし、
    各セリフに「そのとき表示する背景」を持たせる。
  - **BGMが場面ごとに変わる**(@bgm)。背景と同じように、各セリフに
    「そのとき鳴っている曲」を持たせる。
  - カメラワーク(@camera)・デカ文字テロップ(@telop)・効果音(@se)を
    セリフごとの項目として持たせる。
  - 画面中央の表示は image / bullets / money の3種類(本の表紙・人物紹介は廃止)。

台本の書式は script_format.py のdocstringを参照。画像は assets/ からの相対パスで書く。
見つからない場合はどれが足りないかを一覧で出して中断するので、素材をそろえてから再実行する。

使い方:
  python build_scene.py episodes/<スラッグ>/script.txt \
      --audio-dir episodes/<スラッグ>/audio \
      --bg assets/backgrounds/study_room_night.png \
      --name <スラッグ> \
      --bgm "assets/bgm/昼下がり気分.mp3" \
      --remotion remotion
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
import wave
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from script_format import ScriptFormatError, parse_script  # noqa: E402

SPEAKER_KEY = {
    "ずんだもん": "zundamon",
    "四国めたん": "metan",
    # 立ち絵なしのモブ役。表示名は data["lines"][i]["name"] にそのまま入る
    # (Remotion側は speaker=="mob" のとき立ち絵を出さず、役名タグ付きキャプションにする)。
    "天の声": "mob",
    "妻": "mob",
    "同僚": "mob",
}

# 台本に `話者(表情):` の指定が無い行の保険。上から順に当たったものを採用する。
# 誤爆すると表情がチカチカするので、強い語だけを入れている。
# 表情をきちんと動かしたい場合は、台本側で明示的に指定すること。
EMO_KEYWORDS = {
    "surprised": ["!?", "え!", "えっ", "ええ!", "なんと", "まさか", "うそ", "びっくり",
                  "そんなことある", "聞いてない"],
    "happy": ["嬉しい", "うれしい", "やった", "わくわく", "楽しい", "好き", "ありがと",
              "助かった", "得した", "よかった"],
    "angry": ["むかつ", "ふざ", "怒", "ひどい", "許せ", "詐欺"],
    "sad": ["悲しい", "かなしい", "つらい", "ごめん", "残念", "やらかし", "損した",
            "払えない", "無理なのだ"],
}

IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".webp")
VIDEO_EXTS = (".mp4", ".mov", ".webm", ".mkv")
SE_EXTS = (".mp3", ".wav", ".m4a", ".ogg")

# 立ち絵が画面外から入る/出るときに自動で鳴らす効果音(効果音ラボ)。
# 台本の @se とは別枠で、作者が書かなくても鳴る。
ENTRANCE_SE = "machdash1"  # 超高速ダッシュ。シャッと入ってくる
EXIT_SE = "flee1"          # ピューンと逃げる。画面外へ消える


def detect_emotion(text: str) -> str:
    for emo, kws in EMO_KEYWORDS.items():
        if any(k in text for k in kws):
            return emo
    return "normal"


def wav_dur(p: Path) -> float:
    with wave.open(str(p), "rb") as w:
        return w.getnframes() / w.getframerate()


def flat_name(rel: str) -> str:
    """assets/ からの相対パスを、public/ 配下に置くときのファイル名に変換する。

    日本語のファイル名(「コンビニの店内（日中）.jpg」など)はRemotion側のURL解決で
    事故りやすいのでASCIIに潰すが、潰すと別々の素材が同じ名前になって上書きし合う
    (「アパート（日中）.jpg」と「アパート（夜）.jpg」がどちらも `____.jpg` になる)。
    元のパスのハッシュを足して、潰れても衝突しないようにしている。
    """
    clean = re.sub(r"[^A-Za-z0-9._-]", "_", rel.replace("\\", "/").strip("/"))
    stem, dot, ext = clean.rpartition(".")
    digest = hashlib.sha1(rel.encode("utf-8")).hexdigest()[:8]
    if not dot:
        return f"{clean}_{digest}"
    return f"{stem}_{digest}{dot}{ext}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("script")
    ap.add_argument("--audio-dir", required=True)
    ap.add_argument("--bg", required=True,
                    help="最初の背景(台本の最初の @scene より前で使う画像または動画)")
    ap.add_argument("--name", required=True, help="出力名 (data/<name>.json, audio/<name>/...)")
    ap.add_argument("--remotion", default="remotion", help="Remotionプロジェクトの場所")
    ap.add_argument("--assets", default="assets", help="@scene/@bgm/@image/@se の素材を探すフォルダ")
    ap.add_argument("--bg-volume", type=float, default=0.18)
    ap.add_argument("--bgm", help="既定のBGM (台本の最初の @bgm より前で鳴らす曲)")
    ap.add_argument("--bgm-volume", type=float, default=0.0768)
    EMOTIONS = ("normal", "happy", "surprised", "sad", "angry")
    ap.add_argument("--initial-zundamon-emotion", choices=EMOTIONS,
                    help="誰も喋る前の、ずんだもんの立ち絵の表情 (省略時はnormal)")
    ap.add_argument("--initial-metan-emotion", choices=EMOTIONS,
                    help="誰も喋る前の、四国めたんの立ち絵の表情 (省略時はnormal)")
    args = ap.parse_args()

    script_path = Path(args.script)
    audio_dir = Path(args.audio_dir)
    bg_src = Path(args.bg)
    rem = Path(args.remotion)
    assets = Path(args.assets)
    name = args.name

    try:
        items = parse_script(script_path)
    except ScriptFormatError as e:
        raise SystemExit(f"台本の書式エラー: {e}")

    if not items:
        raise SystemExit(f"台本にセリフが1行もありません: {script_path}")

    unknown = sorted({l.speaker for l in items if l.speaker not in SPEAKER_KEY})
    if unknown:
        raise SystemExit(f"SPEAKER_KEYに未登録の話者があります: {unknown}")

    # @exit の役名は話者名と同じ綴りで書く。間違っていると黙って無視されてしまうので先に弾く。
    bad_exit = sorted({l.exit for l in items if l.exit and l.exit not in SPEAKER_KEY})
    if bad_exit:
        raise SystemExit(
            f"@exit の役名が話者名と一致しません: {bad_exit}  "
            f"使える役名: {', '.join(SPEAKER_KEY)}"
        )

    if not bg_src.is_file():
        raise SystemExit(f"--bg の背景ファイルが見つかりません: {bg_src}")

    # ---- 使う素材が全部そろっているかを先に確認する(途中まで作って止まらないように) ----
    needed_images: dict[str, Path] = {}  # @image 用 (public/overlay/<name>/ に置く)
    needed_scenes: dict[str, Path] = {}  # @scene 用 (public/bg/<name>/ に置く)
    needed_se: dict[str, Path] = {}      # @se 用   (public/se/ に置く)
    needed_bgm: dict[str, Path] = {}     # @bgm 用  (public/bgm/ に置く)
    missing: list[str] = []

    def _check(rel: str, bucket: dict[str, Path]) -> None:
        if rel in bucket or rel in missing:
            return
        src = assets / rel
        if src.is_file():
            bucket[rel] = src
        else:
            missing.append(rel)

    def _find_audio(kind: str, audio_name: str, bucket: dict[str, Path]) -> None:
        """効果音とBGMは assets/<kind>/ 以下を再帰的に探す(配布元ごとのサブフォルダに
        入れてあるため、台本には `@se: shock1` のように名前だけ書けばよい)。"""
        if audio_name in bucket or audio_name in missing:
            return
        for ext in SE_EXTS:
            hits = sorted((assets / kind).glob(f"**/{audio_name}{ext}"))
            if hits:
                bucket[audio_name] = hits[0]
                return
        missing.append(f"{kind}/{audio_name}.mp3")

    # キャラの出入りで自動で鳴らす効果音。台本には書かない。
    _find_audio("se", ENTRANCE_SE, needed_se)
    _find_audio("se", EXIT_SE, needed_se)

    for l in items:
        if l.bg:
            _check(l.bg, needed_scenes)
        if l.se:
            _find_audio("se", l.se, needed_se)
        if l.bgm:
            _find_audio("bgm", l.bgm, needed_bgm)
        if not l.overlay:
            continue
        if l.overlay["type"] == "image":
            _check(l.overlay["src"], needed_images)
        elif l.overlay["type"] == "bullets":
            for item in l.overlay["items"]:
                if item.get("icon"):
                    _check(item["icon"], needed_images)

    if missing:
        print(f"台本で指定された素材が {assets} に見つかりません:", file=sys.stderr)
        for rel in missing:
            print(f"  - {assets / rel}", file=sys.stderr)
        raise SystemExit(
            "素材をそろえてから再実行してください"
            "(背景はassets/backgrounds/、挿絵はassets/irasutoya/、"
            "効果音はassets/se/、BGMはassets/bgm/に置く)。"
        )

    # ---- 音声 ----
    wavs = sorted(audio_dir.glob("*.wav"))
    n = min(len(items), len(wavs))
    if len(items) != len(wavs):
        print(f"[warn] 台本のセリフ数({len(items)})と音声ファイル数({len(wavs)})が一致しません。"
              f"先頭 {n} 件だけ使います。")

    pub_audio = rem / "public" / "audio" / name
    pub_audio.mkdir(parents=True, exist_ok=True)
    audio_paths: list[str] = []
    for i, w in enumerate(wavs[:n]):
        dst_name = f"{i + 1:03d}.wav"
        shutil.copy2(w, pub_audio / dst_name)
        audio_paths.append(f"audio/{name}/{dst_name}")

    # ---- 背景 (--bg の1枚 + @scene で使った全部) ----
    pub_bg = rem / "public" / "bg"
    pub_bg.mkdir(parents=True, exist_ok=True)
    bg_dst_name = f"{name}{bg_src.suffix.lower()}"
    shutil.copy2(bg_src, pub_bg / bg_dst_name)
    default_bg_rel = f"bg/{bg_dst_name}"

    scene_rel: dict[str, str] = {}
    if needed_scenes:
        pub_scene = pub_bg / name
        pub_scene.mkdir(parents=True, exist_ok=True)
        for rel, src in needed_scenes.items():
            dst = flat_name(rel)
            shutil.copy2(src, pub_scene / dst)
            scene_rel[rel] = f"bg/{name}/{dst}"

    # ---- BGM (--bgm の既定の1曲 + @bgm で使った全部) ----
    # 場面ごとに曲が変わるので、使った曲を全部コピーして各セリフに持たせる。
    pub_bgm = rem / "public" / "bgm"
    bgm_rel = None
    if args.bgm:
        bgm_src = Path(args.bgm)
        if not bgm_src.is_file():
            raise SystemExit(f"BGMファイルが見つかりません: {bgm_src}")
        pub_bgm.mkdir(parents=True, exist_ok=True)
        bgm_dst_name = f"{name}{bgm_src.suffix.lower()}"
        shutil.copy2(bgm_src, pub_bgm / bgm_dst_name)
        bgm_rel = f"bgm/{bgm_dst_name}"

    bgm_track_rel: dict[str, str] = {}
    if needed_bgm:
        pub_bgm.mkdir(parents=True, exist_ok=True)
        for bgm_name, src in needed_bgm.items():
            dst = f"{bgm_name}{src.suffix.lower()}"
            shutil.copy2(src, pub_bgm / dst)
            bgm_track_rel[bgm_name] = f"bgm/{dst}"

    if not bgm_rel and not bgm_track_rel:
        print("[warn] BGMが1曲も指定されていません(--bgm も @bgm も無し)。無音で書き出します。")

    # ---- 効果音 (作品をまたいで使い回すので public/se/ 直下) ----
    se_rel: dict[str, str] = {}
    if needed_se:
        pub_se = rem / "public" / "se"
        pub_se.mkdir(parents=True, exist_ok=True)
        for se_name, src in needed_se.items():
            dst = f"{se_name}{src.suffix.lower()}"
            shutil.copy2(src, pub_se / dst)
            se_rel[se_name] = f"se/{dst}"

    # ---- 画面中央の画像 ----
    overlay_rel: dict[str, str] = {}
    if needed_images:
        pub_overlay = rem / "public" / "overlay" / name
        pub_overlay.mkdir(parents=True, exist_ok=True)
        for rel, src in needed_images.items():
            dst = flat_name(rel)
            shutil.copy2(src, pub_overlay / dst)
            overlay_rel[rel] = f"overlay/{name}/{dst}"

    # ---- data JSON ----
    lines = []
    for i in range(n):
        l = items[i]
        entry = {
            "speaker": SPEAKER_KEY[l.speaker],
            "name": l.speaker,
            "text": l.text,
            "audio": audio_paths[i],
            "duration": round(wav_dur(wavs[i]), 3),
            # 台本の `話者(表情):` が最優先。書かれていない行だけキーワードで推測する。
            "emotion": l.emotion or detect_emotion(l.text),
            # 背景は「そのセリフ時点の1枚」を毎行持たせる(Remotion側で切り替えを検出する)。
            "bg": scene_rel[l.bg] if l.bg else default_bg_rel,
            "camera": l.camera,
        }
        # BGMも背景と同じく「そのセリフ時点の1曲」を毎行持たせる。
        # Remotion側で同じ曲が続く区間をまとめて1本として鳴らす(毎行鳴らし直さない)。
        track = bgm_track_rel[l.bgm] if l.bgm else bgm_rel
        if track:
            entry["bgm"] = track
        if l.telop:
            entry["telop"] = l.telop
        if l.se:
            entry["se"] = se_rel[l.se]
        if l.exit:
            entry["exit"] = l.exit
        if l.overlay:
            ov = dict(l.overlay)
            if ov["type"] == "image":
                ov["src"] = overlay_rel[ov["src"]]
            elif ov["type"] == "bullets":
                ov["items"] = [
                    {
                        "text": item["text"],
                        "icon": overlay_rel[item["icon"]] if item.get("icon") else None,
                    }
                    for item in ov["items"]
                ]
            entry["overlay"] = ov
        lines.append(entry)

    data = {
        "bg": default_bg_rel,
        "bgVolume": args.bg_volume,
        "entranceSe": se_rel.get(ENTRANCE_SE),
        "exitSe": se_rel.get(EXIT_SE),
        "bgmVolume": args.bgm_volume,
        "lines": lines,
    }
    if args.initial_zundamon_emotion:
        data["initialZundamonEmotion"] = args.initial_zundamon_emotion
    if args.initial_metan_emotion:
        data["initialMetanEmotion"] = args.initial_metan_emotion
    if bgm_rel:
        data["bgm"] = bgm_rel

    out_json = rem / "public" / "data" / f"{name}.json"
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"書き出し: {out_json}")
    print(f"  セリフ {len(lines)} 件 / 合計 {sum(l['duration'] for l in lines):.2f}s")
    print(f"  音声: {pub_audio}")
    print(f"  背景: {pub_bg / bg_dst_name}" + (f" + @scene {len(scene_rel)} 件" if scene_rel else ""))
    if bgm_rel or bgm_track_rel:
        names = ([f"{name}(既定)"] if bgm_rel else []) + sorted(bgm_track_rel)
        print(f"  BGM: {', '.join(names)}")
    if se_rel:
        print(f"  効果音: {', '.join(sorted(se_rel))}")
    if overlay_rel:
        print(f"  画面指示の画像: {len(overlay_rel)} 件 -> {rem / 'public' / 'overlay' / name}")
    # @telop の回数は警告しない(2026-12-16にルール変更。衝撃的な数字が出たら出してよい)。
    telops = sum(1 for l in lines if l.get("telop"))
    if telops:
        print(f"  デカ文字(@telop): {telops} 回")
    print("\n次のコマンドで書き出せます:")
    print(f"  cd {rem} && npx remotion render Skit ../episodes/{name}/{name}.mp4 "
          f"--props=public/data/{name}.json")


if __name__ == "__main__":
    main()
