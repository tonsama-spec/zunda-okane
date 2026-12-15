# ずんだもんとお金の寸劇チャンネル

ずんだもんが無知ゆえにお金で大失敗し、四国めたんが慰めて解説する寸劇形式のYouTubeチャンネル。

解説動画ではなく**寸劇**。視聴者は「失敗した側」の立場で見に来るので、ずんだもんの失敗は
「知らなければ誰でもやる」ものにして、めたんは必ず一度「あなたが悪いんじゃない」側のことを言う。

## パイプライン

```
テーマ
  ↓ ① 数字を確定させる(Pythonで計算・出典付き) … ユーザー承認ゲート
episodes/<スラッグ>/plan.txt
  ↓ ② zundamon-skit-writer  … 寸劇台本にする
episodes/<スラッグ>/script.txt
  ↓ ③ zundamon-video-render … VOICEVOXで音声合成 → Remotionで描画
episodes/<スラッグ>/<スラッグ>.mp4 + thumbnails/
```

### 動かし方

```sh
# 0) 初回だけ: 依存パッケージを入れる + 素材を落とす
cd remotion && npm install
python tools/fetch_assets.py            # 背景116点・BGM9曲・効果音33点を配布元から取得

# 1) VOICEVOXエンジンを起動 (別ウィンドウ)
.claude\skills\zundamon-video-render\scripts\start_voicevox.bat

# 2) 音声合成
python .claude/skills/zundamon-video-render/scripts/synthesize_voice.py episodes/<スラッグ>/script.txt --out episodes/<スラッグ>/audio

# 3) シーン組み立て
python .claude/skills/zundamon-video-render/scripts/build_scene.py episodes/<スラッグ>/script.txt \
  --audio-dir episodes/<スラッグ>/audio \
  --bg assets/backgrounds/<最初の背景> \
  --name <スラッグ> \
  --bgm assets/bgm/maou/kaisetsu.mp3 \
  --remotion remotion

# 4) 書き出し
cd remotion && npx remotion render Skit ../episodes/<スラッグ>/<スラッグ>.mp4 --props=public/data/<スラッグ>.json

# プレビュー(ブラウザで確認しながら直す)
cd remotion && npx remotion studio
```

## フォルダ構成

```
episodes/<スラッグ>/   テーマごと。plan.txt / script.txt / youtube.txt / audio/ / thumbnails/ / mp4
tools/
├── fetch_assets.py       背景・BGM・効果音を配布元から落とし直す(マニフェスト。158点)
└── import_haikei_zips.py 手で落としたみんちりえのzipをASCII名に直して展開する
assets/
├── backgrounds/
│   └── minchirie/    みんちりえの背景116点 1920x1080 (git管理外・スクリプトで再取得)
├── irasutoya/        いらすとやの画像 (@image / @bullet のアイコン)
├── bgm/
│   └── maou/         魔王魂のBGM9曲 (git管理外・スクリプトで取得)
├── se/
│   └── lab/          効果音ラボの効果音33点 (git管理外・スクリプトで取得)
└── LICENSES.md       素材の出典とライセンス (落としたら必ず追記する)
character-assets/     立ち絵の原本PSD + 書き出しスクリプト
remotion/
├── src/Skit.tsx      本編の描画 (台本JSONを受け取って動画にする)
├── src/skit/         立ち絵・カメラ・吹き出し・パネルの部品
├── src/Thumbnail.tsx サムネイル (1280x720)
└── public/           Remotionが読む作業用コピー (characters以外はgit管理外)
.claude/skills/
├── zundamon-skit-writer/    台本の書き方
└── zundamon-video-render/   音声合成・描画・サムネの手順
```

## 決めたこと(と、その理由)

### 本紹介チャンネルとは別リポジトリにした

共通エンジン(Remotion・立ち絵・音声合成)は
`C:\Users\kum\Desktop\Diagol\zundamon-jikkyou`(本紹介チャンネル)からコピーしてきた。
あちらの `another/README.md` には「共通部分が大きいので別リポジトリにしない」と書いてあるが、
**寸劇形式は画面の作りがあちらと根本的に違う**(字幕帯→吹き出し、位置固定→カメラワーク)ため、
同居させると `Main.tsx` を両方の都合で書き換え続けることになる。

そのかわり、**二重管理になるのは `remotion/src/` と立ち絵のPNG**。こちらで立ち絵を
増やしたり抽出スクリプトを直したりしても、あちらには戻らない。

### 寸劇用に作り直した部分

| 部品 | 本紹介チャンネル | このチャンネル |
| --- | --- | --- |
| 字幕 | 画面下固定の黒帯 | 喋っているキャラのそばの**吹き出し** |
| 立ち絵 | 位置・大きさ完全固定(高さ680) | **固定しない**。喋る側が前に出て大きくなる(1340/1120) |
| カメラ | 背景のゆるいKen Burnsのみ | **セリフごとにカメラワーク**(drift/zoom/wide/shake) |
| 画面中央 | 本の表紙・人物紹介 | **金額パネル**・箇条書き・1枚絵 |
| 場面転換 | 背景1枚で固定 | `@scene` で**何度でも切り替わる**(暗転0.22秒を挟む) |
| BGM | 全話同じ1曲で固定 | `@bgm` で**場面ごとに切り替える**(前後0.5秒でフェード) |

### 立ち絵は「全身を大きく描いて脚を見切れさせる」

顔を大きく見せるために overflow:hidden でバストアップに切る方式は**本紹介チャンネル側で
一度失敗している**。「見える高さ」と「切り取り前の全身の高さ」を別々に指定する計算だと、
頭を大きくしようとするほど全身の横幅まで一緒に広がり、めたんの髪が画面を埋め尽くして
ずんだもんが隠れる事故が起きた。

いまは単純に「全身を height の高さで描画し、その分だけ画面下にずらして脚を見切れさせる」
だけにしている(横幅は高さに比例する以上には増えない)。

### 計算はPythonでやる

金利・手数料・複利の計算をLLMにさせない。画面に出る金額が1円でもおかしいと、
このジャンルはコメント欄で検算されて終わる。数字は先に確定させて `plan.txt` に
出典と取得日を残し、台本はそれを**読むだけ**にする(足し算も割り算もしない)。

### ディレクティブは9つで打ち止め

`@scene` `@bgm` `@image` `@bullet` `@money` `@telop` `@camera` `@se` `@clear`。
種類が10〜15を超えると台本を書くのとコードを書くのが変わらなくなるので、増やすときは相談する。

## 現状(2026-12-15)

| 段階 | 状態 |
| --- | --- |
| 共通エンジンのコピー | **完了**(立ち絵・PSD・BGM・いらすとや90点) |
| 素材の調達 | **完了**(背景116点 1920x1080 / BGM9曲 / 効果音33点。全点がマニフェスト登録済み) |
| 寸劇用の描画 | **実装済み・描画確認済み**(型チェック通過、静止画を書き出して構図を調整) |
| 台本スキル | **完了**(`zundamon-skit-writer`) |
| レンダリングスキル | **完了**(`zundamon-video-render`。Python側は疎通確認済み) |
| 1本目のテーマ | **未着手** |

`.claude/skills/zundamon-video-render/evals/_smoke_test.txt` が疎通確認用の短い台本
(ディレクティブを一通り使う6行)。無音wavを食わせて `build_scene.py` が通り、
場面転換2回・BGM4曲・効果音4つ・デカ文字・金額パネル・挿絵がすべて解決することを確認済み。
Remotion側も `tsc --noEmit` が通り、`remotion still` で静止画を書き出して構図を確認済み
(その結果、立ち絵の見切れとテロップの見せ方を直した)。**通しのレンダリングはまだ**
(音声が無音wavのため)。

## 次にやること

1. **BGM9曲を実際に聴いて、合わないものを差し替える。** 曲は配布元のムードのタグだけで
   選んであり、聴いて決めていない(`tools/fetch_assets.py` の `BGM` を書き換えて再取得)。
2. `npx remotion studio` で動きを見る。カメラの寄り・立ち絵の動き・BGMの切り替わりは
   静止画では確認できない。疎通テストのJSONが `remotion/public/data/_smoke.json` にある。
3. サムネイルの立ち絵の位置(`zundamonBottom` / `metanBottom`)を実際に書き出して合わせる。
   2人のPSDはキャンバス比が違う(めたん 1082x1820 / ずんだもん 1082x1650)ので、
   同じ高さで並べると目の位置がずれる。
4. 1本目のテーマを決めて `plan.txt` を書く。
5. **`assets/bgm/昼下がり気分.mp3` の配布元を確認する**(使うなら)。本紹介チャンネルから
   引き継いだもので出典の記録が残っていない。魔王魂の9曲で足りるなら不要。
   効果音の `jaan` / `nyu` は効果音ラボ(`jean1` / `nyu1`)と判明したので解決済み。

## クレジット・ライセンス

- **VOICEVOX:ずんだもん / VOICEVOX:四国めたん** — 動画の概要欄に必ず記載する。
  https://zunko.jp/guideline.html
- **音楽:魔王魂** — 表記は任意だが、概要欄に入れておく。https://maou.audio/
- 立ち絵素材 — 坂本アヒル氏作成の公式フリー素材(商用利用可)。
  原本と各readme.txtは `character-assets/` にある。
- その他の素材 — `assets/LICENSES.md` を参照。
