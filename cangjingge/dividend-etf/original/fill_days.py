# 填息天數：2026 年每次除息，從除息日(算第1天)起，收盤價 >= 除息前一日收盤價的第幾個交易日
# 資料：data/daily/closes.csv（證交所 STOCK_DAY 每日收盤，抓的是每次除息前後到填息為止的區間）
import csv, statistics, os
B = os.path.dirname(os.path.abspath(__file__))
closes = {}
for r in csv.DictReader(open(f'{B}/data/daily/closes.csv')):
    closes.setdefault(r['code'], []).append((r['date'], float(r['close'])))
for c in closes: closes[c].sort()
divs = {'0050': [('2026-01-22', None), ('2026-07-21', None)]}
for c in ['0056', '00713', '00878', '00919']:
    divs[c] = [(r['exdate'], float(r['amount'])) for r in csv.DictReader(open(f'{B}/data/div_{c}.csv')) if r['exdate'].startswith('2026')]
rows = []
for c, lst in divs.items():
    for ex, amt in lst:
        ser = closes[c]
        pre = [x for x in ser if x[0] < ex][-1]
        after = [x for x in ser if x[0] >= ex]
        fill = None
        for i, (d, p) in enumerate(after, 1):
            if p >= pre[1]: fill = (i, d); break
        rows.append(dict(code=c, exdate=ex, amount=amt or '', pre_close=pre[1],
                         fill_date=fill[1] if fill else '', trading_days=fill[0] if fill else '',
                         status='已填息' if fill else '截至2026-12-24未填息'))
with open(f'{B}/results/填息_2026.csv', 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
for c in divs:
    rs = [r for r in rows if r['code'] == c]
    ds = [r['trading_days'] for r in rs if r['trading_days'] != '']
    within = sum(1 for d in ds if d <= 21)
    print(c, [(r['exdate'][5:], r['trading_days'] or '未填') for r in rs],
          '中位數', statistics.median(ds) if ds else '-', f'一個月內 {within}/{len(rs)}', f'未填 {len(rs)-len(ds)}')
