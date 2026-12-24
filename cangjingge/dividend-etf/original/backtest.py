"""配息 ETF vs 0050 回測（證交所資料，到 2026-12-24 收盤）。
用法：python3 backtest.py  （讀 data/，寫 results/）
規則同 0050回測：每月 1 萬、買在當月最高、賣在當月最低（期末用 12/24 收盤）、
手續費 0.1425%、ETF 證交稅 0.1%、可買零股；配息下個月再投入（或領出來）。
"""
import csv, os, statistics as st
B = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(B, 'data'); R = os.path.join(B, 'results'); os.makedirs(R, exist_ok=True)
FEE, TAX, M, LUMP = 0.001425, 0.001, 10000, 1_000_000
FINAL = {'0050': 89.25, '0056': 44.76, '00713': 57.80, '00878': 27.71, '00919': 26.16}
LIST = {'0050': '2003-06', '0056': '2007-12', '00713': '2017-09', '00878': '2020-07', '00919': '2022-10'}
NAME = {'0050': '0050 元大台灣50', '0056': '0056 元大高股息', '00713': '00713 元大高息低波',
        '00878': '00878 國泰永續高股息', '00919': '00919 群益精選高息'}
CODES = list(LIST)

def nxt(ym):
    y, m = map(int, ym.split('-')); m += 1
    if m > 12: y += 1; m = 1
    return f'{y}-{m:02d}'

PX, DIV = {}, {}
for c in CODES:
    px = {}
    for r in csv.DictReader(open(f'{D}/fmsrfk_{c}.csv')):
        h, l, a = float(r['high']), float(r['low']), float(r['avg'])
        if c == '0050' and r['ym'] < '2025-06': h, l, a = h / 4, l / 4, a / 4
        px[r['ym']] = (h, l, a)
    PX[c] = px
    dv = {}
    fn = f'{D}/div_0050_raw.csv' if c == '0050' else f'{D}/div_{c}.csv'
    for r in csv.DictReader(open(fn)):
        amt = float(r.get('amount') or r['amount_per_unit_raw'])
        if c == '0050' and r.get('note') == 'pre-split': amt /= 4
        dv[r['exdate'][:7]] = dv.get(r['exdate'][:7], 0) + amt
    DIV[c] = dv

def irr(f):
    lo, hi = -0.99, 1.0
    for _ in range(200):
        mid = (lo + hi) / 2
        if sum(x / (1 + mid) ** i for i, x in enumerate(f)) > 0: lo = mid
        else: hi = mid
    return (1 + mid) ** 12 - 1

def sim(c, start, end=None, kind='dca', reinvest=True, dip=False):
    """kind dca: 每月 1 萬；lump: 第一個月一次 100 萬。dip=True 為方法4c（回落20%期間定額加倍）。"""
    px, dv = PX[c], DIV[c]
    ms = [m for m in sorted(px) if m >= start and (end is None or m <= end)]
    sh = pend = cashout = prin = 0.0
    flows, navs, yr_cash = [], [], {}
    nav, prev, under, peak = 1.0, None, 0.0, None
    navs_ym = []
    for k, m in enumerate(ms):
        h, l, a = px[m]
        if kind == 'dca':
            amt = M
            if dip and k > 0 and peak is not None and px[ms[k - 1]][1] <= peak * 0.8: amt = 2 * M
        else:
            amt = LUMP if k == 0 else 0
        prin += amt; flow = -amt
        buy = amt
        if pend:
            if reinvest: buy += pend
            else:
                cashout += pend; flow += pend
                yr_cash[m[:4]] = yr_cash.get(m[:4], 0) + pend
            pend = 0.0
        flows.append(flow)
        if buy > 0: sh += buy / (h * (1 + FEE))
        if m in dv: pend += sh * dv[m]
        peak = h if peak is None else max(peak, h)
        v = sh * l + pend  # value at month low (cash already paid out excluded)
        if prev:
            nav *= (v - amt + (flow + amt)) / prev  # flow+amt = 本月領出的現金（再投入時為0）
        navs.append(nav); navs_ym.append(m); prev = v
        if prin: under = min(under, (v + cashout) / prin - 1)
    last = ms[-1]
    endpx = FINAL[c] if last == '2026-12' else px[last][1]
    mv = sh * endpx * (1 - FEE - TAX)
    if not reinvest and pend:
        cashout += pend; yr_cash[last[:4]] = yr_cash.get(last[:4], 0) + pend
    flows[-1] += mv + pend
    fin = mv + (cashout if not reinvest else pend)
    pk, mdd = navs[0], 0.0
    for n in navs: pk = max(pk, n); mdd = min(mdd, n / pk - 1)
    # worst calendar year (TWR, year-end nav / previous year-end nav)
    ye = {str(int(navs_ym[0][:4]) - 1): 1.0}  # 起點視為前一年底 = 1
    for n, m in zip(navs, navs_ym): ye[m[:4]] = n
    ys = sorted(ye); worst = None
    for i in range(1, len(ys)):
        rr = ye[ys[i]] / ye[ys[i - 1]] - 1
        worst = rr if worst is None else min(worst, rr)
    return dict(prin=prin, fin=fin, mv=mv, irr=irr(flows), mdd=mdd,
                under=under, worst=worst, cash=cashout, yr_cash=yr_cash, months=len(ms), shares=sh)

def market_yield(c):
    """每年配息率 = 當年除息合計 ÷ 當年月均價平均（只算整年、且有配息制度的年度）。"""
    px, dv = PX[c], DIV[c]
    out = {}
    for y in range(int(LIST[c][:4]) + 1, 2027):
        ms = [m for m in px if m.startswith(str(y))]
        if len(ms) < 12: continue
        d = sum(v for k, v in dv.items() if k.startswith(str(y)))
        out[y] = d / (sum(px[m][2] for m in ms) / 12)
    return out

rows = []
def add(section, c, start, label, **kw):
    r = sim(c, start, **kw)
    rows.append([section, NAME[c], start, label, r['months'], round(r['prin']), round(r['fin']),
                 round(r['irr'] * 100, 2), round(r['mdd'] * 100, 1),
                 '' if r['worst'] is None else round(r['worst'] * 100, 1), round(r['under'] * 100, 1),
                 round(r['cash']), round(r['mv'])])
    return r

own = {c: nxt(LIST[c]) for c in CODES}
starts = [('各自上市隔月起', own), ('同起點 2020-08（00878 上市隔月）', {c: '2020-08' for c in ('0050', '0056', '00713', '00878')}),
          ('同起點 2008-01（0056 上市隔月）', {c: '2008-01' for c in ('0050', '0056')}),
          ('同起點 2022-11（00919 上市隔月）', {c: '2022-11' for c in CODES})]
for sec, sd in starts:
    for c, s in sd.items():
        add(sec, c, s, '方法1 只買不賣・配息再投入')
        add(sec, c, s, '方法4c 回落20%加倍・配息再投入', dip=True)
        add(sec, c, s, '方法1 只買不賣・配息領出來', reinvest=False)
        add(sec, c, s, '方法4c 回落20%加倍・配息領出來', dip=True, reinvest=False)
        ls = LIST[c] if sd is own else s  # 各自上市：一次投入在上市首月；同起點：同一個月
        add(sec, c, ls, '一次投入100萬・配息再投入', kind='lump')
        add(sec, c, ls, '一次投入100萬・配息領出來', kind='lump', reinvest=False)
hdr = ['比較', 'ETF', '起點', '做法', '月數', '投入本金', '期末總值(含已領現金)', '年化IRR%', '最大回撤%', '最差年度%',
       '帳面最差%', '累計領現金', '期末股票市值']
w = csv.writer(open(f'{R}/回測結果_總表.csv', 'w')); w.writerow(hdr); w.writerows(rows)

# 配息領出來：每年領多少（一次投入100萬、上市首月買進）
w = csv.writer(open(f'{R}/領息_一次投入100萬_每年現金.csv', 'w'))
w.writerow(['ETF', '年', '當年領現金', '占100萬%', '當年配息率%(除息合計÷年均價)'])
summ = {}
for c in CODES:
    r = sim(c, LIST[c], kind='lump', reinvest=False)
    my = market_yield(c)
    for y in sorted(set(list(r['yr_cash']) + [str(k) for k in my])):
        cv = r['yr_cash'].get(y, 0)
        w.writerow([NAME[c], y, round(cv), round(cv / LUMP * 100, 2), round(my.get(int(y), 0) * 100, 2) if int(y) in my else ''])
    full = [v for k, v in my.items() if k <= 2026]
    summ[c] = dict(lump=r, avg_yield=st.mean(full) if full else None, med_yield=st.median(full) if full else None,
                   y2026=my.get(2026), y2025=my.get(2025))

# 入場時機（配息再投入）
def sim_entry(c, i0, n, kind):
    px, dv = PX[c], DIV[c]; ms = sorted(px)
    sh = pend = prin = 0.0; flows = []; rec = None
    for k in range(n):
        m = ms[i0 + k]; h, l, a = px[m]
        inv = M if kind == 'dca' else (LUMP if k == 0 else 0)
        prin += inv; flows.append(-inv)
        b = inv + pend; pend = 0
        if b > 0: sh += b / (h * (1 + FEE))
        if m in dv: pend += sh * dv[m]
        if rec is None and k > 0 and sh * l + pend >= prin: rec = k
    last = ms[i0 + n - 1]
    endpx = FINAL[c] if last == '2026-12' else px[last][1]
    v = sh * endpx * (1 - FEE - TAX) + pend; flows[-1] += v
    return irr(flows), v / prin - 1, rec

w = csv.writer(open(f'{R}/入場時機.csv', 'w'))
w.writerow(['ETF', '區塊', '起點', '做法', '持有', '年化%', '總報酬%', '回本月數'])
entry_sum = {}
for c in CODES:
    ms = sorted(PX[c]); px = PX[c]; start = ms.index(nxt(LIST[c]))
    peaks = []; pk = start
    for j in range(start, len(ms)):
        if px[ms[j]][0] > px[ms[pk]][0]: pk = j
        if px[ms[j]][1] <= px[ms[pk]][0] * 0.8 and (not peaks or peaks[-1] != pk): peaks.append(pk)
    for p in peaks:
        for kind in ('dca', 'lump'):
            for yrs in (5, 10):
                n = yrs * 12; lab = f'{yrs}年'
                if p + n > len(ms): n = len(ms) - p; lab = f'到今天({n // 12}年{n % 12}月)'
                r, t, rec = sim_entry(c, p, n, kind)
                w.writerow([NAME[c], '高點進場', ms[p], kind, lab, round(r * 100, 2), round(t * 100, 1), rec if rec is not None else '未回本'])
                if lab.startswith('到今天'): break
    entry_sum[c] = {}
    for yrs in (5, 10):
        n = yrs * 12
        for kind in ('dca', 'lump'):
            rs = []; neg = 0
            for i0 in range(start, len(ms) - n + 1):
                r, t, _ = sim_entry(c, i0, n, kind); rs.append((r, ms[i0]))
                if t < 0: neg += 1
            if not rs:
                w.writerow([NAME[c], '固定持有', '歷史不夠', kind, f'{yrs}年', '', '', '']); continue
            rs.sort(); med = st.median([x[0] for x in rs])
            entry_sum[c][(yrs, kind)] = (rs[0], med, rs[-1], neg / len(rs), len(rs))
            w.writerow([NAME[c], '固定持有', f'{len(rs)}個起點', kind, f'{yrs}年',
                        f'最差{rs[0][0]*100:.2f}({rs[0][1]})/中位{med*100:.2f}/最好{rs[-1][0]*100:.2f}({rs[-1][1]})', '',
                        f'虧錢比例{neg/len(rs)*100:.0f}%'])

if __name__ == '__main__':
    for r in rows:
        if r[3].startswith('方法1 只買不賣・配息再投入') or r[3].startswith('一次投入100萬・配息領出來'):
            print(r)
    for c in CODES:
        s = summ[c]; L = s['lump']
        print(c, '一次100萬領息: 累計現金', round(L['cash']), '期末市值', round(L['mv']), '年均配息率', s['avg_yield'] and round(s['avg_yield'] * 100, 2),
              '2025', s['y2025'] and round(s['y2025'] * 100, 2), '2026', s['y2026'] and round(s['y2026'] * 100, 2))
        print('  entry', {k: (round(v[0][0]*100,1), v[0][1], round(v[1]*100,1), round(v[3]*100)) for k, v in entry_sum[c].items()})
