# -*- coding: utf-8 -*-
"""リボ払い(ショッピングリボ)の手数料計算 / ribo-barai
手数料 = 前月末残高 × 実質年率 ÷ 12 (三井住友カード・楽天カードの公表式)
元利定額方式: 毎月の支払額から手数料を引いた残りが元金に充当される
金額は円未満切り捨て
"""
import sys
sys.stdout.reconfigure(encoding="utf-8")

RATE = 0.18          # 実質年率 18.0%
ZUNDA = 150          # ずんだ餅1個の想定単価(円)


def fee_of(balance, rate=RATE):
    return int(balance * rate / 12)


def payoff(principal, payment, rate=RATE, max_months=1200):
    """返済のみ(新たに使わない)。完済までの月数・手数料総額・各月の明細"""
    bal, total_fee, rows, m = principal, 0, [], 0
    while bal > 0 and m < max_months:
        m += 1
        fee = fee_of(bal, rate)
        to_principal = payment - fee
        if to_principal <= 0:
            return None, None, rows
        if bal <= to_principal:
            to_principal = bal
        bal -= to_principal
        total_fee += fee
        rows.append((m, fee, to_principal, bal))
    return m, total_fee, rows


def grow(start, monthly_use, payment, target, rate=RATE, max_months=1200):
    """毎月 monthly_use 円使い、毎月 payment 円払う。target 円に届くまで"""
    bal, used, paid, total_fee, rows, m = start, start, 0, 0, [], 0
    while bal < target and m < max_months:
        m += 1
        fee = fee_of(bal, rate)
        bal = bal - (payment - fee) + monthly_use
        used += monthly_use
        paid += payment
        total_fee += fee
        rows.append((m, bal, used, paid, total_fee))
    return m, bal, used, paid, total_fee, rows


print("=" * 70)
print("① 最初の1回 : 10万円の買い物 / 毎月の支払額 5,000円 / 実質年率18.0%")
print("=" * 70)
f = fee_of(100_000)
print(f"  翌月の請求        : 5,000円")
print(f"  うち手数料        : {f:,}円")
print(f"  元金に充当        : {5_000 - f:,}円")
print(f"  → 10万円の買い物の翌月の請求が 5,000円。ここで「魔法」に見える")

print()
print("=" * 70)
print("④ 使い続けた経路 : 毎月30,000円使い、毎月20,000円払う(残高スライドで")
print("   支払額が20,000円まで上がったところで固定)。残高10万円スタート")
print("=" * 70)
m, bal, used, paid, tfee, rows = grow(100_000, 30_000, 20_000, 1_000_000)
print(f"  残高が100万円を超えるまで : {m}ヵ月 ({m // 12}年{m % 12}ヵ月)")
print(f"  その時点の残高            : {bal:,}円")
print(f"  買い物に使った合計        : {used:,}円")
print(f"  カード会社に払った合計    : {paid:,}円")
print(f"  うち手数料                : {tfee:,}円")
for mm, b, u, p, tf in rows:
    if mm % 6 == 0 or mm == m:
        print(f"    {mm:>3}ヵ月後 残高 {b:>9,}円 / 払った累計 {p:>9,}円 / 手数料累計 {tf:>8,}円")

print()
print("=" * 70)
print("⑤⑥ 衝撃の現在地 : 残高100万円 / 実質年率18.0%")
print("=" * 70)
BAL = 1_000_000
f100 = fee_of(BAL)
print(f"  毎月の手数料              : {f100:,}円  (1,000,000 × 18.0% ÷ 12)")
print(f"  毎月20,000円払った場合")
print(f"    → 手数料 {f100:,}円 / 元本に充当 {20_000 - f100:,}円")
print(f"    → 1年(240,000円)払って元本が減る額は約 {(20_000 - f100) * 12:,}円")
print(f"  毎月{f100:,}円ちょうど払った場合 : 元本は1円も減らない(手数料と同額)")
print(f"  ずんだ餅換算: 毎月の手数料 {f100:,}円 = {f100 // ZUNDA}個 / 月")

print()
print("=" * 70)
print("⑤ 元本が減らない実感 : 残高100万円を毎月20,000円で返し続けると")
print("=" * 70)
months, total_fee, rows2 = payoff(BAL, 20_000)
print(f"  完済まで      : {months}ヵ月 ({months // 12}年{months % 12}ヵ月)")
print(f"  手数料の総額  : {total_fee:,}円")
print(f"  支払総額      : {BAL + total_fee:,}円 (元本の {(BAL + total_fee) / BAL:.2f}倍)")
for mm, fee, tp, b in rows2:
    if mm in (1, 12, 24, 36, 60) or mm == months:
        print(f"    {mm:>3}回目まで終えた時点の残高 {b:>9,}円 "
              f"(払った額 {20_000 * mm:>9,}円)")

print()
print("=" * 70)
print("⑧ 対策 : 毎月の支払額を上げた場合 (残高100万円 / 実質年率18.0%)")
print("=" * 70)
base = total_fee
for pay in [20_000, 30_000, 50_000, 100_000]:
    ms, tf, _ = payoff(BAL, pay)
    diff = base - tf
    print(f"  毎月{pay:>7,}円 → {ms:>3}ヵ月({ms // 12}年{ms % 12:>2}ヵ月)で完済 / "
          f"手数料 {tf:>8,}円 / 20,000円の時より {diff:>8,}円 少ない")

print()
print("=" * 70)
print("⑨ 一括払いと比べると")
print("=" * 70)
print(f"  一括払いの手数料          : 0円")
print(f"  リボで100万円を毎月2万円  : 手数料 {total_fee:,}円")
print(f"  ポイント還元1%(100万円分) : {BAL // 100:,}円")
print(f"  → 還元の約 {total_fee / (BAL // 100):.1f}倍 の手数料")
print(f"  ずんだ餅換算              : 手数料 {total_fee:,}円 = {total_fee // ZUNDA:,}個")

print()
print("=" * 70)
print("参考 : 契約時期による差 (残高100万円・毎月20,000円)")
print("=" * 70)
for label, r in [("18.0%(2026/3/31以降の新規リボ枠設定)", 0.18),
                 ("15.0%(2026/3/30以前の設定)", 0.15)]:
    ms, tf, _ = payoff(BAL, 20_000, rate=r)
    if ms is None:
        print(f"  {label:<40} : 毎月20,000円では減らない")
    else:
        print(f"  {label:<40} : {ms:>3}ヵ月 / 手数料 {tf:>8,}円")
