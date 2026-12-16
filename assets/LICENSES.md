# 素材の出典とライセンス

**素材をダウンロードしたら、使う前に必ずここへ追記する。** ここに書いていない素材は
動画に使わない(あとから「これどこから持ってきたんだっけ」が分からなくなると、
公開後に差し替えるはめになる)。

書くこと: 保存先 / 配布元 / ライセンス(商用利用の可否・クレジット表記の要否) / 取得日

## ⚠ このリポジトリは公開リポジトリ (github.com/tonsama-spec/zunda-okane)

**フリー素材サイトの多くは「商用利用OK」でも「素材そのものの再配布」を禁止している。**
公開リポジトリに原本を置くとその再配布に当たりうるため、落としてきた素材は
**git管理に入れず、`tools/fetch_assets.py` で取り直す**運用にしている
(何を使っているかの一覧＝マニフェストだけをgitで持つ)。

- `assets/backgrounds/minchirie/` (116点) — git管理外。`python tools/fetch_assets.py` で取得
- `assets/se/lab/` (33点) — git管理外。同上

**手元の149点はすべて `tools/fetch_assets.py` のマニフェストに載っている**(2026-12-15 時点で
`--list` が149件・欠けなしを確認済み)。消えても `python tools/fetch_assets.py` で元に戻る。

### 背景のファイル名の2つの形式

| 形式 | 例 | 対象 |
| --- | --- | --- |
| `<slug>_<番号>.jpg` | `atm_corner_1.jpg` | マニフェストに枚数(int)で書いてあるセット |
| `<slug>_<時間帯>.jpg` | `apartment_night_lit.jpg` | マニフェストに時間帯名のリストで書いてあるセット |

配布元のURLはどちらも番号で、**1=日中 / 2=夕方 / 3=夜(または夜・照明ON) / 4=夜・照明OFF**
という対応になっている(12セットで実物とバイト比較して確認済み)。
どの絵かが名前で分かるので、**新しく足すなら時間帯名のリストで書く。**
ただし5枚以上のセットはこの規則に当てはまらないため、確認するまで番号で扱う
(`pc_room` 5枚、`cluttered_room` 10枚が該当)。

**本紹介チャンネルから引き継いだ `assets/irasutoya/`(90点)・`assets/bgm/`・`assets/se/*.mp3`
は現状gitに入る設定のままになっている。** いらすとやも再配布を禁止しているので、
公開リポジトリに入れたままでよいかは要判断(gitから外すか、リポジトリを非公開にするか)。

## 立ち絵

| 保存先 | 配布元 | ライセンス | 取得日 |
| --- | --- | --- | --- |
| `character-assets/zundamon/ずんだもん立ち絵素材2.3.psd` | 坂本アヒル氏(公式フリー素材) | 商用利用可。詳細は同梱の readme.txt と https://zunko.jp/guideline.html | 本紹介チャンネルからの引き継ぎ |
| `character-assets/metan/四国めたん立ち絵素材2.1.psd` | 坂本アヒル氏(公式フリー素材) | 商用利用可。詳細は同梱の readme.txt | 本紹介チャンネルからの引き継ぎ |
| `character-assets/ankomon/あんこもん立ち絵素材.psd` | 坂本アヒル氏(SSS合同会社様の依頼により制作) | 商用利用可・改変可。クレジット表記は任意。https://zunko.jp/guideline.html に準ずる | 2026-12-15 |
| `character-assets/tsumugi/春日部つむぎ立ち絵素材.psd` | 坂本アヒル氏(公式フリー素材) | 商用利用可・改変可。クレジット表記は任意。公式利用規約: https://tsukushinyoki10.wixsite.com/ktsumugiofficial/利用規約 | 2026-12-15 |
| `remotion/public/characters/zundamon/`, `metan/` | 上記PSDから `character-assets/extract_*_parts.py` で自前書き出し | 原本に準ずる | 2026-12-15 |

## 音声

| 内容 | 配布元 | ライセンス |
| --- | --- | --- |
| ずんだもん / 四国めたん の音声 | VOICEVOX | 無料で商用利用可。**概要欄に "VOICEVOX:ずんだもん" "VOICEVOX:四国めたん" のクレジット表記が必要**。https://voicevox.hiroshiba.jp/term/ |
| モブ役の音声(`天の声`=No.7 / `妻`=波音リツ / `同僚`=玄野武宏) | VOICEVOX | 同上。**使った回だけ、使った話者のクレジットを概要欄に足す**(例: `VOICEVOX:玄野武宏`)。使っていない話者まで並べない |
| あんこもん の音声 | VOICEVOX 公式キャラクター https://voicevox.hiroshiba.jp/product/ankomon/ | 無料で商用利用可。**概要欄に "VOICEVOX:あんこもん" のクレジット表記が必要**。スタイルは「ノーマル」。規約: https://voicevox.hiroshiba.jp/term/ とキャラクター個別規約 | 2026-12-16 |
| 春日部つむぎ の音声 | VOICEVOX 公式キャラクター | 無料で商用利用可。**概要欄に "VOICEVOX:春日部つむぎ" のクレジット表記が必要**。キャラクター利用規約: https://tsukushinyoki10.wixsite.com/ktsumugiofficial/利用規約 | 2026-12-16 |

> **スタイルIDは未確認。** `python tools/list_voicevox_speakers.py あんこもん` で実物を見てから
> `synthesize_voice.py` の `SPEAKERS` に登録する(推測で書かない。別人の声で合成されても
> エラーにならないので気づけない)。

## BGM

| 保存先 | 配布元 | ライセンス | 取得日 |
| --- | --- | --- | --- |
| `assets/bgm/maou/*.mp3` (9曲) | 魔王魂 https://maou.audio/ | **商用利用可・クレジット表記は任意・YouTubeの収益化も可**。禁止は3つだけ(自作と偽る / 音源そのものの再配布・販売 / AIの学習や生成への利用)。規約: https://maou.audio/rule/ | 2026-12-15 |
| `assets/bgm/昼下がり気分.mp3` | (本紹介チャンネルからの引き継ぎ。**配布元の確認が未了**) | **要確認** | — |

> `昼下がり気分.mp3` は本紹介チャンネルからコピーしてきたもので、配布元の記録が
> 残っていない。公開前に配布元と規約を確認すること(DOVA-SYNDROME系の可能性が高い)。
> 魔王魂の9曲で足りるなら、無理に使わなくてよい。

落としてあるBGM(台本では `@bgm: panic` のように**名前だけ**書く):

| 名前 | 曲名 | 使いどころ |
| --- | --- | --- |
| `kaisetsu` | 至福の隙間 | めたんの解説パート(既定) |
| `nichijou` | いい日になあれ | つかみ・日常の場面 |
| `ukiuki` | Cookie Cookie | ずんだもんが浮かれて買う場面 |
| `kinchou` | 宿命のシナリオ | 請求が来る直前 |
| `panic` | 厳戒態勢 | やらかしが発覚して慌てる場面 |
| `ochikomi` | いつかの秋空 | 落ち込む場面 |
| `kaimei` | 誰も知らない雪の城 | 仕組みを解き明かす |
| `maemuki` | Departure | 対策を話す場面 |
| `shime` | 脈動 | 〆 |

**曲は聴いて選んでいない**(配布元が付けているムードのタグで選んである)。
1本目を作るときに実際に聴いて、合わないものは差し替えること。

> **クレジット表記は任意だが、概要欄に「音楽：魔王魂」と入れておくのが無難。**
> 規約が変わっても揉めにくいうえ、配布元に敬意を示せる。

## 効果音

| 保存先 | 配布元 | ライセンス | 取得日 |
| --- | --- | --- | --- |
| `assets/se/lab/*.mp3` (33点) | 効果音ラボ https://soundeffect-lab.info/ | **商用利用無料・クレジット表記/リンク不要**。素材そのものの再配布は不可。利用規約: https://soundeffect-lab.info/agreement/ | 2026-12-15 |

> 本紹介チャンネルから引き継いだ `jaan.mp3` / `nyu.mp3` も配布元は効果音ラボだった。
> 配布元のファイルとバイト一致することを確認したうえで、正式名の
> `lab/jean1.mp3`(ジャン) / `lab/nyu1.mp3`(ニュッ1) に移してある(2026-12-15)。
> **台本で `@se: jaan` / `@se: nyu` とは書けない。`jean1` / `nyu1` を使う。**

落としてある効果音(用途は `tools/fetch_assets.py` の表を参照):

| 系統 | 名前 |
| --- | --- |
| お金 | `clearing1`(レジ精算) `money1`(ジャラジャラ) `money-drop1/2`(落とす/ばらまく) `wallet-open1` `wallet-close1` `purse-in1` |
| 店・連絡 | `doorchime1`(入店) `phone-ringtone1`(督促) `printer-print1`(明細) `keyboard1` |
| 画面演出 | `amount-display1`(金額表示) `text-impact1`(デカ文字) `sceneswitch1`(場面転換) `jean1`(ジャン) `nyu1`(登場) `drum-roll1`(発表前) `chan-chan1`(オチ) |
| 反応 | `shock1`(衝撃) `surprise1`(驚く) `despair1`(絶望) `drop1`(落ち込む) `stupid1`(間抜け) `flash1`(ひらめく) `tsukkomi-1`(ツッコミ) `tin1`(チーン) `heart1`(鼓動) `jump-anime1` |
| 解決 | `levelup1`(解決) `correct1`/`incorrect1`(ピンポン/ブブー) `shakin1` `shine1` |

台本では `@se: shock1` のように**名前だけ**書く(`assets/se/` 以下を再帰的に探す)。

## 画像

| 保存先 | 配布元 | ライセンス | 取得日 |
| --- | --- | --- | --- |
| `assets/backgrounds/minchirie/*.jpg` (116点) | みんちりえ https://min-chi.material.jp/ | **商用利用可・クレジット表記不要・改変可**。素材そのものの再配布/再販は不可。1920x1080 JPEG | 2026-12-15 |
| `assets/irasutoya/*.png` (90点) | いらすとや https://www.irasutoya.com/ | 無料。ただし**商用利用は1素材21点まで**、素材自体の販売・再配布は不可。利用規約: https://www.irasutoya.com/p/terms.html | 本紹介チャンネルからの引き継ぎ |
| `assets/irasutoya/icon_business_man07.png` | いらすとや https://www.irasutoya.com/ | 同上(無料・商用利用は1素材21点まで)。モブ役「同僚」の顔アイコンとして使用。`remotion/public/characters/mob/colleague_business_man.png` に同じ画像のgit管理コピーあり | 2026-12-16 |
| `assets/irasutoya/apron_woman_smile.png` | いらすとや https://www.irasutoya.com/2015/03/blog-post_121.html | 同上(無料・商用利用は1素材21点まで)。モブ役「妻」の立ち絵として使用。`remotion/public/characters/mob/wife_apron_woman.png` に同じ画像のgit管理コピーあり | 2026-12-15 |
| `assets/backgrounds/study_room_night.png` | (本紹介チャンネルからの引き継ぎ。生成画像の可能性あり) | **要確認** | — |
| `assets/backgrounds/rokunin-no-usotsuki.png` | (同上) | **要確認** | — |

> いらすとやは「1つの作品内で21点以上使う場合は有償」という規約がある。
> **1本の動画で使ういらすとやの画像は20点までに抑える**(90点を保管していること自体は問題ない)。
