"""把官方月底收盤 + 除權息 + 分割，組成配息再投入的月報酬，寫成網頁用的 data.js。
輸入：data/prices.csv（month,date,code,close）、data/dividends.csv（date,code,pre,ref）、data/splits.csv
輸出：data.js；有異常月報酬（可能是分割、減資沒處理到）就停下來不寫。
"""
import csv, json, os, sys
from collections import defaultdict

D = os.path.dirname(os.path.abspath(__file__))
POOL = ['0050', '0056', '00713', '00646', '00662', '00635U', '00679B', '00687B', '00720B']
START = '2018-03'          # 9 檔都有資料的第一個月報酬
LONG_START = '2004-03'     # 0050 長期參考


def main():
    px = defaultdict(dict)  # code -> {month: (date, close)}
    for r in csv.DictReader(open(os.path.join(D, 'data/prices.csv'), encoding='utf-8')):
        px[r['code']][r['month']] = (r['date'], float(r['close']))
    ev = defaultdict(list)
    for r in csv.DictReader(open(os.path.join(D, 'data/dividends.csv'), encoding='utf-8')):
        pre, ref = float(r['pre']), float(r['ref'])
        if ref > 0: ev[r['code']].append((r['date'], pre / ref))
    for r in csv.DictReader(open(os.path.join(D, 'data/splits.csv'), encoding='utf-8')):
        ev[r['code']].append((r['date'], float(r['factor'])))

    ret = {}
    bad = []
    for c in POOL:
        ms = sorted(px[c]); out = {}
        for a, b in zip(ms, ms[1:]):
            (da, pa), (db, pb) = px[c][a], px[c][b]
            f = 1.0
            for d, x in ev.get(c, []):
                if da < d <= db: f *= x
            r = pb / pa * f - 1
            if r < -0.4 or r > 0.8: bad.append(f'{c} {b} {r:+.1%}')
            out[b] = r
        ret[c] = out
    if bad:
        sys.exit('異常月報酬（可能有分割或減資沒處理）：' + '；'.join(bad))

    last = min(max(ret[c]) for c in POOL)
    months = [m for m in sorted(ret['0050']) if START <= m <= last and all(m in ret[c] for c in POOL)]
    long_months = [m for m in sorted(ret['0050']) if LONG_START <= m <= last]
    as_of = max(px['0050'][last][0], *[px[c][last][0] for c in POOL])
    as_of = f'{as_of[:4]}-{as_of[4:6]}-{as_of[6:]}'
    data = {'asOf': as_of, 'months': months, 'assets': POOL,
            'R': {c: [round(ret[c][m], 6) for m in months] for c in POOL},
            'longMonths': long_months, 'L0050': [round(ret['0050'][m], 6) for m in long_months]}
    s = '/* 自動產生，請勿手改：python build.py */\nconst DATA=' + json.dumps(data, separators=(',', ':')) + ';\n'
    open(os.path.join(D, 'data.js'), 'w', encoding='utf-8').write(s)
    print('data.js 更新到', as_of, '共', len(months), '個月（2018 起）、', len(long_months), '個月（2004 起）')


if __name__ == '__main__':
    main()
