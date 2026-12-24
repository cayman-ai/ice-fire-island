"""藏經閣・0050 定時定額回測引擎。

讀 data/ 的證交所月資料、配息、央行定存利率，跑方法一～八，
輸出 data.json（網頁用）與 results/*.csv（和原始腳本同欄位，供核對）。
計算邏輯逐行沿用 original/ 的四支原始腳本（verify.py 會拿兩邊結果比對）。

用法：python backtest.py
"""
import csv, json, os

HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, 'data')
FEE, TAX = 0.001425, 0.001
MONTHLY = 10000
LUMP = 120000

meta = json.load(open(os.path.join(D, 'meta.json'), encoding='utf-8'))
FINAL_CLOSE = float(meta['last_close'])
LAST_DATE = meta['last_date']

px = {}
for r in csv.DictReader(open(os.path.join(D, 'fmsrfk.csv'), encoding='utf-8')):
    ym = r['ym']; h, l, a = float(r['high']), float(r['low']), float(r['avg'])
    if ym < '2025-06':  # 2025/6/18 一拆四，之前價格除以 4（2025-06 已存調整後數字）
        h, l, a = h / 4, l / 4, a / 4
    px[ym] = (h, l, a)
months = sorted(px)
div = {}
for r in csv.DictReader(open(os.path.join(D, 'div.csv'), encoding='utf-8')):
    amt = float(r['amount_per_unit_raw'])
    if r['note'] == 'pre-split': amt /= 4
    div[r['exdate'][:7]] = div.get(r['exdate'][:7], 0) + amt
rate = {int(r['year']): float(r['rate_pct']) / 100 for r in csv.DictReader(open(os.path.join(D, 'rate.csv'), encoding='utf-8'))}

dca_months = [m for m in months if m >= '2003-07']


def irr(flows):
    lo, hi = -0.99, 1.0
    def npv(r):
        return sum(f / (1 + r) ** i for i, f in enumerate(flows))
    for _ in range(200):
        mid = (lo + hi) / 2
        if npv(mid) > 0: lo = mid
        else: hi = mid
    return (1 + mid) ** 12 - 1


def ma12(i):
    ms = months[max(0, i - 11):i + 1]
    return sum(px[m][2] for m in ms) / len(ms)


def worst_year(ms, navs):
    yr = {}
    for m, n in zip(ms, navs): yr.setdefault(m[:4], []).append(n)
    ys = sorted(yr); worst = 0
    for k in range(1, len(ys)):
        worst = min(worst, yr[ys[k]][-1] / yr[ys[k - 1]][-1] - 1)
    return worst


def summarize(ms, flows, final, principal, navs, under, series, extra=None):
    flows[-1] += final
    pk = navs[0]; mdd = 0; dds = []
    for n in navs:
        pk = max(pk, n); mdd = min(mdd, n / pk - 1); dds.append(n / pk - 1)
    out = dict(principal=principal, final=final, total=final / principal - 1, irr=irr(flows), mdd=mdd,
               under=under, worst=worst_year(ms, navs), ms=ms, val=[s[0] for s in series],
               prin=[s[1] for s in series], dd=dds)
    if extra: out.update(extra)
    return out


# ---- 方法一～六（沿用 sim.py / sim_回落加碼.py / sim_方法6.py 的 run） ----
def run(kind, X=None, start=None):
    sh = 0.0; cash = 0.0; ref = 0.0; principal = 0.0
    pend_div = 0.0
    parked = 0.0; peak = None; queue = []
    trades = 0; sells = 0
    flows = []
    nav = 1.0; navs = []; series = []
    worst_under = 0.0
    if start is None:
        start = '2003-06' if kind == 'lump' else '2003-07'
    ms = [m for m in months if m >= start]
    total_principal_s1 = MONTHLY * len(dca_months)
    prev_val = None
    peak_run = None; armed = True; lumps = 0
    for k, m in enumerate(ms):
        h, l, a = px[m]
        if peak_run is not None and h > peak_run and kind in ('lump10', 'lump20') and not armed:
            armed = True
        i = months.index(m)
        y = int(m[:4])
        r = rate.get(y, rate[max(rate)])
        cash *= (1 + r / 12)
        inflow = 0.0
        buy_amt = 0.0
        if kind == 'lump':
            if k == 0:
                inflow = total_principal_s1
                buy_amt = inflow
        else:
            amt = MONTHLY
            if kind == 'dip2x':
                prev_i = i - 1
                if prev_i >= 11 and px[months[prev_i]][2] < ma12(prev_i):
                    amt = 2 * MONTHLY
            if kind in ('ddca10', 'ddca20') and peak_run is not None and px[months[i - 1]][1] <= peak_run * (1 - X):
                amt = 2 * MONTHLY
            inflow = amt; buy_amt = amt
            if kind in ('lump10', 'lump20') and peak_run is not None and armed and l <= peak_run * (1 - X):
                inflow += LUMP; buy_amt += LUMP; armed = False; lumps += 1
        principal += inflow
        flows.append(-inflow)
        buy_amt += pend_div; pend_div = 0.0
        if kind == 's3' and queue:
            add = 0.0
            for q in queue:
                add += q[0]; q[1] -= 1
            queue = [q for q in queue if q[1] > 0]
            add = min(add, cash); cash -= add; buy_amt += add
        if kind == 's2' and parked > 0 and peak is not None:
            peak = max(peak, h)
            if l <= 0.9 * peak:
                add = min(parked, cash); cash -= add; parked = 0; peak = None
                buy_amt += add
        if buy_amt > 0:
            sh += buy_amt / (h * (1 + FEE)); ref += buy_amt; trades += 1
        if m in div:
            pend_div += sh * div[m]
        if kind in ('s2', 's3') and sh > 0:
            v_low = sh * l
            if v_low >= ref * (1 + X):
                sell_val = v_low - ref
                sell_sh = sell_val / l
                proceeds = sell_sh * l * (1 - FEE - TAX)
                sh -= sell_sh; cash += proceeds; sells += 1; trades += 1
                if kind == 's2':
                    parked += proceeds; peak = h
                else:
                    queue.append([proceeds / 12, 12])
        peak_run = h if peak_run is None else max(peak_run, h)
        val_low = sh * l + cash + pend_div
        if prev_val is not None and prev_val > 0:
            nav *= (val_low - inflow) / prev_val
        navs.append(nav)
        series.append((val_low, principal))
        prev_val = val_low
        if principal > 0:
            worst_under = min(worst_under, val_low / principal - 1)
    final = sh * FINAL_CLOSE * (1 - FEE - TAX) + cash + pend_div
    return summarize(ms, flows, final, principal, navs, worst_under, series,
                     dict(trades=trades, sells=sells, cash=cash, lumps=lumps))


# ---- 方法七、八（沿用 sim_方法7-8.py 的 run） ----
def run78(kind, start='2003-07', w=1.0):
    M = MONTHLY
    sh = cash = 0.0; pend = 0.0; flows = []; nav = 1; navs = []; prev = None; prin = 0; under = 0; trades = 0
    series = []
    invested = True
    ms = [m for m in months if m >= start]
    for m in ms:
        h, l, a = px[m]; i = months.index(m); y = int(m[:4])
        cash *= 1 + rate.get(y, rate[max(rate)]) / 12
        prin += M; flows.append(-M)
        buy = pend; pend = 0
        if kind == 's1': buy += M
        elif kind == 'ma':
            sig = i >= 12 and px[months[i - 1]][2] < ma12(i - 1)
            if invested and sig:
                if sh > 0: cash += sh * l * (1 - FEE - TAX); sh = 0; trades += 1
                invested = False
            elif not invested and not sig:
                invested = True; buy += cash; cash = 0
            if invested: buy += M
            else: cash += M + buy; buy = 0
        elif kind == 'mix':
            buy += M * w; cash += M * (1 - w)
            if m[5:] == '01' and sh > 0:
                tot = sh * a + cash; tgt = tot * w; cur = sh * a
                if cur > tgt:
                    s = (cur - tgt) / a; sh -= s; cash += s * l * (1 - FEE - TAX); trades += 1
                else:
                    add = min(cash, tgt - cur); cash -= add; buy += add
        if buy > 0: sh += buy / (h * (1 + FEE)); trades += 1
        if m in div: pend += sh * div[m]
        v = sh * l + cash + pend
        if prev: nav *= (v - M) / prev
        navs.append(nav); prev = v
        series.append((v, prin))
        under = min(under, v / prin - 1)
    fin = sh * FINAL_CLOSE * (1 - FEE - TAX) + cash + pend
    return summarize(ms, flows, fin, prin, navs, under, series, dict(trades=trades))


# id, 招式組, 顯示名稱（使用者定名）, 計算
METHODS = [
    ('1', '1', '方法一　只買不賣定時定額', lambda: run('s1')),
    ('2-20', '2', '方法二　獲利20%贖回至成本，等壓回10%再加碼', lambda: run('s2', 0.2)),
    ('2-30', '2', '方法二　獲利30%贖回至成本，等壓回10%再加碼', lambda: run('s2', 0.3)),
    ('2-50', '2', '方法二　獲利50%贖回至成本，等壓回10%再加碼', lambda: run('s2', 0.5)),
    ('3-20', '3', '方法三　獲利20%贖回至成本，分12個月直接再投入', lambda: run('s3', 0.2)),
    ('3-30', '3', '方法三　獲利30%贖回至成本，分12個月直接再投入', lambda: run('s3', 0.3)),
    ('3-50', '3', '方法三　獲利50%贖回至成本，分12個月直接再投入', lambda: run('s3', 0.5)),
    ('4a', '4', '方法四a　越跌越加碼：跌破年線月份買2倍', lambda: run('dip2x')),
    ('4b', '4', '方法四b　越跌越加碼：從高點跌10%期間每月買2倍', lambda: run('ddca10', 0.10)),
    ('4c', '4', '方法四c　越跌越加碼：從高點跌20%期間每月買2倍', lambda: run('ddca20', 0.20)),
    ('5a', '5', '方法五a　回落時單筆投入12萬：跌10%', lambda: run('lump10', 0.10)),
    ('5b', '5', '方法五b　回落時單筆投入12萬：跌20%', lambda: run('lump20', 0.20)),
    ('7', '7', '方法七　年線停損', lambda: run78('ma')),
    ('8-73', '8', '方法八　股債配比 7:3', lambda: run78('mix', w=0.7)),
    ('8-55', '8', '方法八　股債配比 5:5', lambda: run78('mix', w=0.5)),
    ('8-37', '8', '方法八　股債配比 3:7', lambda: run78('mix', w=0.3)),
    ('lump', 'L', '對照　一次投入（上市首月）', lambda: run('lump')),
]
# ---- 入場時機（沿用 sim_進場時機.py） ----
def entry_sim(i0, n, kind, lump=1_000_000):
    M = MONTHLY
    sh = 0; pend = 0; flows = []; prin = 0; rec = None
    for k in range(n):
        m = months[i0 + k]; h, l, a = px[m]
        inv = M if kind == 'dca' else (lump if k == 0 else 0)
        prin += inv; flows.append(-inv)
        b = inv + pend; pend = 0
        if b > 0: sh += b / (h * (1 + FEE))
        if m in div: pend += sh * div[m]
        v = sh * l + pend
        if rec is None and k > 0 and v >= prin: rec = k
    v = sh * px[months[i0 + n - 1]][1] * (1 - FEE - TAX) + pend
    flows[-1] += v
    return irr(flows), v / prin - 1, rec


def entry():
    import statistics as st
    start = months.index('2003-07')
    peaks = []; pk_i = start
    for j in range(start, len(months)):
        if px[months[j]][0] > px[months[pk_i]][0]: pk_i = j
        if px[months[j]][1] <= px[months[pk_i]][0] * 0.8 and (not peaks or peaks[-1] != pk_i):
            peaks.append(pk_i)
    peaks = sorted(set(peaks))
    hi = []
    for p in peaks:
        row = dict(start=months[p], peak=round(px[months[p]][0], 4))
        for kind in ('dca', 'lump'):
            cells = []
            for yrs in (5, 10):
                n = yrs * 12; full = p + n <= len(months)
                if not full: n = len(months) - p
                r, t, rec = entry_sim(p, n, kind)
                cells.append(dict(full=full, months=n, irr=round(r * 100, 2), total=round(t * 100, 1), rec=rec))
                if not full: break
            row[kind] = cells
        hi.append(row)
    roll = []
    for yrs in (5, 10, 15):
        n = yrs * 12
        for kind in ('dca', 'lump'):
            res = []; neg = 0
            for i0 in range(start, len(months) - n + 1):
                r, t, _ = entry_sim(i0, n, kind); res.append((r, months[i0]))
                if t < 0: neg += 1
            rs = [x[0] for x in res]; res.sort()
            roll.append(dict(years=yrs, kind=kind, n=len(rs), worst=round(res[0][0] * 100, 2), worst_at=res[0][1],
                             median=round(st.median(rs) * 100, 2), best=round(res[-1][0] * 100, 2), best_at=res[-1][1],
                             loss=round(neg / len(rs) * 100)))
    return dict(peaks=hi, roll=roll, lump=1_000_000)


M6_STARTS = ['2003-07', '2007-10', '2008-12', '2011-01', '2015-04', '2018-01', '2020-01', '2022-01']


def main():
    res = {mid: (grp, name, fn()) for mid, grp, name, fn in METHODS}
    # 方法六：換起跑點
    m6 = []
    for st in M6_STARTS:
        r = [('1', run('s1', start=st)), ('2', run('s2', 0.5, start=st)), ('3', run('s3', 0.5, start=st)),
             ('4', run('ddca20', 0.2, start=st)), ('5', run('lump20', 0.2, start=st))]
        best = max(r, key=lambda x: x[1]['irr'])[0]
        m6.append(dict(start=st, irr=[round(x[1]['irr'] * 100, 2) for x in r], best=int(best)))

    os.makedirs(os.path.join(HERE, 'results'), exist_ok=True)
    with open(os.path.join(HERE, 'results', '比較表.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['代號', '方法', '投入本金', '期末價值', '總報酬%', '年化(IRR)%', '最大回撤%', '最大帳面虧損%', '最差年度%'])
        for mid, (grp, name, r) in res.items():
            w.writerow([mid, name, round(r['principal']), round(r['final']), round(r['total'] * 100, 1),
                        round(r['irr'] * 100, 2), round(r['mdd'] * 100, 1), round(r['under'] * 100, 1),
                        round(r['worst'] * 100, 1)])
    with open(os.path.join(HERE, 'results', '方法六_不同起點.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['起點', '方法1', '方法2(50%)', '方法3(50%)', '方法4(回落20%加倍)', '方法5(回落20%單筆)', '最佳'])
        for row in m6:
            w.writerow([row['start']] + row['irr'] + ['方法' + str(row['best'])])

    E = entry()
    with open(os.path.join(HERE, 'results', '入場時機_高點進場.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['起點', '做法', '持有月數', '是否滿期', '年化%', '總報酬%', '第一次回本月數'])
        for r in E['peaks']:
            for k in ('dca', 'lump'):
                for c in r[k]:
                    w.writerow([r['start'], k, c['months'], 'Y' if c['full'] else 'N', c['irr'], c['total'], '' if c['rec'] is None else c['rec']])
    with open(os.path.join(HERE, 'results', '入場時機_固定持有.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['持有年數', '做法', '起點數', '最差年化%', '最差起點', '中位數年化%', '最好年化%', '最好起點', '虧錢比例%'])
        for r in E['roll']:
            w.writerow([r['years'], r['kind'], r['n'], r['worst'], r['worst_at'], r['median'], r['best'], r['best_at'], r['loss']])

    axis = months  # 2003-06 起
    methods = []
    for mid, (grp, name, r) in res.items():
        off = axis.index(r['ms'][0])
        pad = [None] * off
        val = [round(v) for v in r['val']]
        val[-1] = round(r['final'])  # 最後一點＝期末價值（最後收盤價賣出後）
        methods.append(dict(
            id=mid, group=grp, name=name,
            principal=round(r['principal']), final=round(r['final']), total=round(r['total'] * 100, 1),
            irr=round(r['irr'] * 100, 2), mdd=round(r['mdd'] * 100, 1), under=round(r['under'] * 100, 1),
            worst=round(r['worst'] * 100, 1),
            val=pad + val, prin=pad + [round(p) for p in r['prin']], dd=pad + [round(d * 100, 1) for d in r['dd']]))
    out = dict(updated=LAST_DATE, last_close=FINAL_CLOSE, first_month='2003-07', months=axis,
               monthly=MONTHLY, lump=LUMP, fee=FEE, tax=TAX, methods=methods, m6=m6,
               rate_last_year=max(rate), entry=E)
    with open(os.path.join(HERE, 'data.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    for m in methods:
        print(f"{m['id']:5s} 本金{m['principal']:>9,} 期末{m['final']:>11,} IRR{m['irr']:6.2f} MDD{m['mdd']:6.1f} 帳面{m['under']:6.1f} 最差年{m['worst']:6.1f}")
    for row in m6: print(row)
    for r in out['entry']['peaks']: print(r)
    for r in out['entry']['roll']: print(r)


if __name__ == '__main__':
    main()
