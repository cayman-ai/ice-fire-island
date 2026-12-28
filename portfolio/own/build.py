"""把 raw/ 的月底收盤與事件，組成配息再投入的月報酬，寫成網頁用的小檔：
  data/meta.json   月份、每個代號的名稱／市場／種類／起始月／提醒，資料日期
  data/h/XX.json   代號前兩碼一包（ETF 用前四碼），{代號: [起始月序號, 月報酬×10000 ...]}
  data/est.json    料敵機先（tw-stock-data stocks.json）的今年預估 EPS、預估現金股利、股價
規則：
  - 月報酬 = 本月底收盤 ÷ 上月底收盤 × 期間內每個事件的（事件前收盤 ÷ 參考價）- 1
    事件：除權息、減資、變更面額、ETF 分割（證交所、櫃買中心官方表）
  - 月底沒成交：沿用上一個收盤，最多 2 個月；更久就從斷掉之後重新起算
  - 單月 > +200% 或 < -67%（官方減資表還沒有的年份：上市 2011 前、上櫃 2013 前，用 +80%／-50%）：視為資料斷點，從斷點之後重新起算，並加提醒
  - 最近一個月沒有收盤（已下市、停牌）的代號不收
"""
import csv, gzip, io, json, os, re, sys
from collections import defaultdict

D = os.path.dirname(os.path.abspath(__file__))
RAW, OUT = os.path.join(D, 'raw'), os.path.join(D, 'data')
PF = os.path.join(D, '..', 'data')


def key(c): return c[:4] if c.startswith('00') else c[:2]


def main(stocks_json=None):
    pm = {}
    for r in csv.DictReader(open(os.path.join(PF, 'prices.csv'), encoding='utf-8')):
        if r['code'] == '0050': pm[r['month']] = r['date']
    months = sorted(pm); dates = [pm[m] for m in months]
    px = defaultdict(dict)
    for r in csv.reader(io.TextIOWrapper(gzip.open(os.path.join(RAW, 'closes.csv.gz')), encoding='utf-8')):
        if r[0] != 'date': px[r[1]][r[0]] = float(r[2])
    ev = defaultdict(list); evd = set()
    for r in csv.DictReader(open(os.path.join(RAW, 'events.csv'), encoding='utf-8')):
        x = float(r['factor'])
        if 0.05 < x < 50: ev[r['code']].append((r['date'], x)); evd.add((r['code'], r['date'][:6]))
    # 聚寶盆人工維護的分割（官方表沒列到的才補）
    for r in csv.DictReader(open(os.path.join(PF, 'splits.csv'), encoding='utf-8')):
        if not any(c == r['code'] and abs(int(d) - int(r['date'])) < 40 for c, d in [(r['code'], d) for d, _ in ev[r['code']]]):
            ev[r['code']].append((r['date'], float(r['factor'])))
    names = {r['code']: r for r in csv.DictReader(open(os.path.join(RAW, 'names.csv'), encoding='utf-8'))}
    last = dates[-1]
    meta, shards, notes = {}, defaultdict(dict), []
    for c, P in px.items():
        if c not in names or last not in P: continue
        seq = []  # (index, close) carried
        start, prev, gap, breaks = None, None, 0, 0
        R = []
        for i, d in enumerate(dates):
            p = P.get(d)
            if p is None:
                if prev is None: continue
                gap += 1
                if gap > 2: start, prev, R, gap = None, None, [], 0; breaks += 1
                continue
            if prev is None:
                start, prev, R, gap = i, (d, p), [], 0; continue
            f = 1.0
            for ed, x in ev.get(c, []):
                if prev[0] < ed <= d: f *= x
            r = p / prev[1] * f - 1
            k = i - start - len(R) - 1  # 補上沒成交的月份（報酬 0，最後一個月吃下整段）
            strict = d < ('20130101' if names[c]['market'] == '上櫃' else '20110101')  # 官方減資表從這天起才有
            if (r > 0.8 or r < -0.5) if strict else (r > 2.0 or r < -0.67):
                start, prev, R, gap = i, (d, p), [], 0; breaks += 1; notes.append(f'{c} {months[i]} {r:+.0%} 斷點'); continue
            R += [0.0] * k + [r]; prev, gap = (d, p), 0
        if not R: continue
        n = names[c]; nm = n['name']
        kind = 'b' if c.startswith('00') and (c.endswith('B') or '債' in nm) else 'e' if c.startswith('00') else 's'
        s0 = start + 1
        meta[c] = [nm, 1 if n['market'] == '上市' else 2, kind, s0, len(R), breaks, P[last]]  # 最後一欄：最新收盤（股數換金額用）
        shards[key(c)][c] = [s0] + [round(x * 10000) for x in R]
    os.makedirs(os.path.join(OUT, 'h'), exist_ok=True)
    for f in os.listdir(os.path.join(OUT, 'h')): os.remove(os.path.join(OUT, 'h', f))
    for k, v in shards.items():
        json.dump(v, open(os.path.join(OUT, 'h', k + '.json'), 'w'), separators=(',', ':'))
    asof = f'{last[:4]}-{last[4:6]}-{last[6:]}'
    json.dump({'asOf': asof, 'months': months, 'codes': meta}, open(os.path.join(OUT, 'meta.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    if stocks_json and os.path.exists(stocks_json):
        sj = json.load(open(stocks_json, encoding='utf-8')); est = {}
        for s in sj['stocks']:
            e = s.get('eps') or {}; dv = s.get('dividend') or {}
            if s.get('price') and e.get('forecast') is not None:
                est[s['code']] = [e['forecast'], s['price'], dv.get('cash'), dv.get('stock')]
        json.dump({'asOf': sj.get('as_of'), 'year': sj.get('target_year'), 'est': est}, open(os.path.join(OUT, 'est.json'), 'w'), separators=(',', ':'))
    print('代號', len(meta), '個（股票', sum(v[2] == 's' for v in meta.values()), '、ETF', sum(v[2] == 'e' for v in meta.values()), '、債券 ETF', sum(v[2] == 'b' for v in meta.values()), '）；斷點', len(notes))
    for x in notes[:40]: print(' ', x)
    return meta


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else None)
