---
name: zundamon-video-render
description: zundamon-skit-writerが作ったずんだもん/四国めたんの寸劇台本(テキスト)と背景画像を、VOICEVOXでの音声合成とRemotionでの描画によって、口パク・まばたき・吹き出し字幕・カメラワーク付きのMP4動画に変換する。「台本を動画にして」「レンダリングして」「書き出して」といった依頼、または台本と背景素材が揃っていて完成品の動画が欲しいと分かる場合に使う。お金の寸劇チャンネルのパイプライン第2段階(台本→動画化)で、全工程コマンドラインで完結し、GUI操作は不要。
---

# 動画レンダリングスキル (zundamon-video-render)

## 全体の流れ

```
episodes/<スラッグ>/script.txt (ずんだもん:/四国めたん: 形式)
   │
   ├─(1) VOICEVOXエンジンが起動していることを確認
   │
   ├─(2) scripts/synthesize_voice.py  → episodes/<スラッグ>/audio/ に wav を生成
   │
   ├─(3) scripts/build_scene.py       → wav+背景をRemotionにコピーし、data/<スラッグ>.jsonを生成
   │
   ├─(4) remotion render Skit         → episodes/<スラッグ>/<スラッグ>.mp4 を書き出し
   │
   └─(5) scripts/build_thumbnail.py   → サムネイルを書き出し (文言は3案出して選んでもらう)
```

1テーマにつき1フォルダで管理する。入力(台本)も中間生成物(音声)も完成動画も、すべて
`episodes/<スラッグ>/` の中に入れる。

```
episodes/<スラッグ>/
├── plan.txt          ← 企画メモ(何を失敗させて何を教えるか)
├── script.txt        ← 台本スキルの成果物 = このスキルの入力
├── youtube.txt       ← タイトル案と概要欄
├── audio/            ← (2) で作る音声 (git管理外、VOICEVOXから再生成できる)
├── thumbnails/       ← (5) で作るサムネイル (git管理する)
└── <スラッグ>.mp4     ← (4) の完成動画 (git管理外、再レンダリングできる)
```

画像・音の素材はテーマをまたいで使い回すので、エピソードのフォルダには入れず
`assets/` にまとめている。

```
assets/
├── backgrounds/minchirie/  背景116点 1920x1080 (@scene で指定)
├── irasutoya/              いらすとやの画像 (@image / @bullet のアイコンで指定)
├── bgm/maou/               BGM9曲 (@bgm で指定。拡張子なしの名前で書く)
└── se/lab/                 効果音33点 (@se で指定。拡張子なしの名前で書く)
```

**`assets/backgrounds/minchirie/` `assets/se/lab/` `assets/bgm/maou/` はgit管理外**(公開リポジトリに
再配布禁止の素材を置かないため)。無い場合は `python tools/fetch_assets.py` で落とし直す。
どんな素材があるかは `assets/LICENSES.md` の一覧を見る。

`remotion/public/` 配下(audio, bg, bgm, se, overlay, data)はRemotionが読むための
**作業用コピー**なので、素材の保管場所としては扱わない(git管理外)。
`remotion/public/characters/` だけは立ち絵の本体なのでgit管理している。

## 前提条件

- **VOICEVOXエンジンが起動していること**。`scripts/start_voicevox.bat` を実行するか、
  VOICEVOX本体を起動しておく。`http://127.0.0.1:50021/version` にアクセスできれば起動済み。
  起動していないと(2)が失敗する。
- **背景画像が用意されていること**。寸劇は場面転換が多いので1本につき2〜4枚使う。
  `assets/backgrounds/minchirie/` に116点(ATMコーナー・コンビニ・リビング・オフィス・
  病院・マンションなど)あるので、**まずここから選ぶ**。ファイル名の末尾が時間帯
  (`_day` / `_evening` / `_night` / `_night_lit`(夜・照明ON) / `_night_dark`(夜・照明OFF))。
  **室内の夜は `_night_lit` を使う。** `_night_dark` は真っ暗で立ち絵だけが浮く。
  無い場所が必要になったら みんちりえ(https://min-chi.material.jp/category/fm/bg_c/)から
  探し、`tools/fetch_assets.py` の `MINCHIRIE` に1行足して実行する。
  画像生成ツールで作る選択肢もあるが、費用がかかるため生成前に必ずユーザーに確認を取ること。
- `remotion/` で一度 `npm install` 済みであること(初回だけ)。

## 進め方

### 1. 台本を用意する

`episodes/<スラッグ>/script.txt` をそのまま使う。`ずんだもん: セリフ` /
`四国めたん: セリフ` の形式であればよい。画面指示
`@scene` / `@bgm` / `@image` / `@bullet` / `@money` / `@telop` / `@camera` / `@se` / `@clear`
が使える(**書式は `scripts/script_format.py` のdocstringが正**)。

**台本本体にフリガナ(読み指定)は書かない**(CLAUDE.mdの固定ルール)。
読み間違いは読み辞書で直す — 次の「1.5. 読み辞書を同期する」を見る。
`{漢字|よみ}` の書式はパーサに残っているが、既定では使わない。

### 1.5. 読み辞書を同期する(音声合成の前に1回)

```bash
python tools/sync_voicevox_dict.py --dry-run   # 何が登録されるか確認
python tools/sync_voicevox_dict.py             # VOICEVOXのユーザー辞書に登録
```

`assets/yomi/dictionary.tsv`(表記/よみ/アクセント/品詞)の内容をVOICEVOXエンジンの
ユーザー辞書に流し込む。**一度登録すればエンジン側に残るので、以後の全エピソードで効く。**
新しい語で読み間違いが出たら、このtsvに1行足して再実行する。

- アクセントは既定で `0`(平板)にしてある。聞いて不自然なら数字を直して再同期する。
- ユーザー辞書は**エンジンのインストール単位で共有**される。本紹介チャンネルと同じ
  エンジンを使っているなら、`--prune` はあちらの登録語まで消しかねないので既定は無効。
- **文脈で読みが変わる語**(「今日」きょう/こんにち など)は辞書では直せない。
  その回だけの読みは `episodes/<スラッグ>/yomi.tsv` に `表記<TAB>よみ` の2列で書く。
  `synthesize_voice.py` が台本と同じフォルダの `yomi.tsv` を自動で読んで置換する
  (字幕は置換しない。読み上げだけに効く)。

### 2. 音声合成

```bash
python .claude/skills/zundamon-video-render/scripts/synthesize_voice.py episodes/<スラッグ>/script.txt --out episodes/<スラッグ>/audio
```

話者ごとのVOICEVOX話者IDは `synthesize_voice.py` 内の `SPEAKERS` 辞書で管理している
(ずんだもん=ノーマル(id:3), 四国めたん=ノーマル(id:2))。基本的に変更不要。

**立ち絵なしのモブ役も同じ辞書に固定で登録済み**: `天の声`(No.7・アナウンス id:30、
ナレーション/神視点用)、`妻`(波音リツ・ノーマル id:9)、`同僚`(玄野武宏・ノーマル id:11)。
台本で `天の声: 〜` のように書けばそのまま声が付く。新しい役を増やしたいときは
`python tools/list_voicevox_speakers.py <名前>` で話者一覧とスタイルIDを確認し、
`SPEAKERS`/`VOICE_PARAMS`(このファイル)と `SPEAKER_KEY`(`build_scene.py`)に追加する。

**スタイルIDを推測で書かない。** 存在するIDなら別人の声で合成されてもエラーにならないので、
書き出した動画を見るまで気づけない。必ず一覧で現物を確認してから登録する。

> **未対応(2026-12-16時点): あんこもん / 春日部つむぎ**
> どちらもVOICEVOXの公式キャラクターで、立ち絵PSDも `character-assets/` にある。
> 残っているのは ①パーツ書き出し(`psd_tools` が未導入) ②スタイルIDの確認
> ③`SPEAKERS`/`SPEAKER_KEY`/`theme.ts` への登録 の3つ。
> Remotion側は現在 `Speaker = "zundamon" | "metan"` の2人固定なので、
> 立ち絵で出すなら「画面には常に最大2人、相手役を入れ替える」方式に直す必要がある
> (`ASPECT` の寸法は書き出したPNGを見ないと決められない)。
> **登録が済むまで台本に書かせない。** 未登録の話者があると `build_scene.py` が止まる。

### 3. シーン組み立て

```bash
python .claude/skills/zundamon-video-render/scripts/build_scene.py episodes/<スラッグ>/script.txt \
  --audio-dir episodes/<スラッグ>/audio \
  --bg assets/backgrounds/<最初の背景> \
  --name <スラッグ> \
  --bgm assets/bgm/maou/kaisetsu.mp3 \
  --remotion remotion
```

- `--bg` は**台本の最初の `@scene` より前で使う背景**。`@scene` で指定した背景は
  自動で全部コピーされるので、ここに並べる必要はない。
- `--bgm` も同じく**最初の `@bgm` より前で鳴らす既定の曲**。台本の `@bgm` で切り替えた
  曲は自動でコピーされる。既定には `assets/bgm/maou/kaisetsu.mp3` を渡しておけばよい。
  **同じ曲が続くセリフはひとまとまりにして1本として鳴らす**(セリフごとに鳴らし直すと
  曲が毎回頭からになる)。切り替わりは前後0.5秒でフェードする。
- **素材が1つでも見つからない場合はここで中断し、足りないファイルを一覧表示する。**
  勝手に別の画像で代用しない。
- 話者が `天の声`/`妻`/`同僚`(`SPEAKER_KEY` で `"mob"` にマップされる名前)の行は、
  立ち絵を出さず、役名タグ付きの点線キャプション(`VoiceCaption`)になる。
  ずんだもん・めたんの立ち絵はどちらも「聞き役」のポーズのまま変わらない
  (その行の直後にどちらかのリアクション行を書けば、通常どおり表情が切り替わる)。
  - **`妻` だけ静止画の似顔絵付き。** `remotion/src/skit/theme.ts` の `MOB_PORTRAITS`
    に登録した役は、キャプションの上に丸いポートレート(いらすとや素材)が出る。
    画像は `remotion/public/characters/mob/`(git管理、立ち絵と同じ扱い)。
    新しい役に似顔絵を足すときは画像を同じフォルダに置いて `MOB_PORTRAITS` に1行足す。
- `@telop` の回数は警告しない(2026-12-16にルール変更。衝撃的な数字が出たら出してよい)。
- 表情(`emotion`)は台本の `話者(表情):` の指定を最優先で使い、**書かれていない行だけ**
  セリフ中のキーワードから簡易判定する。自動判定はほとんどの行が normal になるので、
  表情は台本側で指定しておくこと(台本スキルの役割)。

### 4. 動画を書き出す

```bash
cd remotion
npx remotion render Skit ../episodes/<スラッグ>/<スラッグ>.mp4 --props=public/data/<スラッグ>.json
```

コンポジション名は **`Skit`**(本紹介チャンネルの `Main` ではない)。尺は台本の合計セリフ
時間から自動計算される(`src/Root.tsx` の `calculateMetadata` が --props の中身を見て
毎回計算し直すので、台本の長さを変えても末尾が切れない)。

途中経過を1枚だけ確認したいとき(構図やカメラの寄りの確認)は:

```bash
npx remotion still Skit out/check.png --props=public/data/<スラッグ>.json --frame=<フレーム番号>
```

### 5. サムネイルをつくる

```bash
python .claude/skills/zundamon-video-render/scripts/build_thumbnail.py \
  --name <スラッグ> \
  --bg backgrounds/study_room_night.png \
  --line1 "<キャッチ(7〜12文字)>" --emphasis "<強調する文字>" \
  --badge "<いちばん痛い金額>" \
  --band "<テーマ名>" \
  --variant a
```

```bash
cd remotion
npx remotion still Thumbnail ../episodes/<スラッグ>/thumbnails/thumb_a.png --props=public/data/thumb_<スラッグ>_a.json
```

**書き出したら、確認用のArtifactを必ず発行し直す。** 画像を作り直しただけで発行を
忘れると、ユーザーの画面には前の版が表示されたままになる。「更新しました」と言う前に、
発行まで終わっているか確認する。

#### 毎回変えるのはこの4つだけ

| 項目 | 指定 | 備考 |
| --- | --- | --- |
| キャッチ1行 | `--line1` / `--emphasis` | 7〜12文字。数字が入ると強い |
| 金額バッジ | `--badge` | いちばん痛い数字を1つだけ。省略可 |
| 帯の文言 | `--band` | テーマ名(「クレジットカード」「住宅ローン」など) |
| アクセント色 | `--accent` | 既定は赤 `#e0394b` |

#### キャッチの作り方

- **7〜12文字の1行。** 検索結果でのサムネは横246px程度しかないので、それ以上は読めない。
- **動画タイトルと同じ文字を繰り返さない。** タイトルはサムネの横(PC)・下(スマホ)に必ず出る。
- 数字が入ると強い(「手数料3万円」「金利18%」)。`--emphasis` に数字を渡すとそこだけ赤くなる。
- **台本で言っていない煽りは書かない。** 視聴維持率が落ちる。

#### 文言は3案出して選んでもらう

構図は固定なので、`--line1` / `--badge` を変えて `--variant a / b / c` で3回実行し、
3枚とも書き出してユーザーに選んでもらう。1案だけ出して「これでどうですか」と聞かない。

## 画面の作り

画面のルール(立ち絵の大きさ・位置、吹き出し、テロップ、グラフ、カメラ、出入りのアニメ)は
**`reference/screen-rules.md`** にまとめてある。

- **レンダリングを回すだけなら読まなくてよい。** 台本側でやることは無く、全部自動で決まる。
- **`remotion/src/` を触るときは必ず読む。** どの数値にも「なぜそうしたか」が書いてある。
  実物を書き出して直した結果なので、思いつきで戻さない。
- **数値を変えたら必ず静止画で確認する。** 手順は同ファイルの冒頭にある
  (このチャンネルの不具合は全部、書き出して初めて見つかっている)。

## 注意点

- ずんだもん・四国めたんはVOICEVOXの公式キャラクターで、立ち絵素材(坂本アヒル氏作成)・
  音声とも商用利用可能(各readme.txt、https://zunko.jp/guideline.html 参照)。
  **動画の概要欄には "VOICEVOX:ずんだもん" "VOICEVOX:四国めたん" のクレジット表記を入れる**
  (無料で使う条件のひとつ)。
- 音声合成の読み間違いは**台本ではなく読み辞書で直す**(「1.5. 読み辞書を同期する」)。
  毎回出る語は `assets/yomi/dictionary.tsv`、その回だけの語は
  `episodes/<スラッグ>/yomi.tsv`。台本本体にフリガナを書き足さない。
- **画面に出る金額は台本に書かれた文字列をそのまま出す。** このスキルは計算も四捨五入も
  しない。数字の正しさは台本側(と、その前の計算)の責任。
