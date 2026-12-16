# -*- coding: utf-8 -*-
"""VOICEVOXエンジンに入っている話者とスタイルIDを一覧する。

`synthesize_voice.py` の `SPEAKERS` に新しい役を足すとき、
スタイルIDを目で確認するためのツール。

使い方:
    python tools/list_voicevox_speakers.py              # 全話者
    python tools/list_voicevox_speakers.py つむぎ        # 名前で絞り込み
"""

from __future__ import annotations

import json
import sys
from urllib import request

sys.stdout.reconfigure(encoding="utf-8")

ENGINE = "http://127.0.0.1:50021"


def main() -> int:
    needle = sys.argv[1] if len(sys.argv) > 1 else ""
    try:
        with request.urlopen(f"{ENGINE}/speakers", timeout=5) as r:
            speakers = json.load(r)
    except Exception as e:
        print("VOICEVOXエンジンに接続できません。先にエンジンを起動してください。",
              file=sys.stderr)
        print(f"  ({type(e).__name__}: {e})", file=sys.stderr)
        return 2

    hit = 0
    for s in speakers:
        if needle and needle not in s["name"]:
            continue
        hit += 1
        styles = "  ".join(f"{st['id']}:{st['name']}" for st in s["styles"])
        print(f"{s['name']}")
        print(f"    {styles}")

    if needle and hit == 0:
        print(f"「{needle}」に当たる話者は見つかりませんでした。")
        print("引数なしで実行すると全話者を一覧できます。")
    else:
        print(f"\n{hit}話者")
    return 0


if __name__ == "__main__":
    sys.exit(main())
