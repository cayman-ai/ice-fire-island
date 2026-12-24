import csv, sys
D = sys.argv[1]
FEE, TAX = 0.001425, 0.001
MONTHLY = 10000
LUMP = 120000
FINAL_CLOSE = 89.25  # 2026-12-24 TWSE close

rows = list(csv.DictReader(open(D + '/fmsrfk.csv')))
px = {}
for r in rows:
    ym = r['ym']; h, l, a = float(r['high']), float(r['low']), float(r['avg'])
    if ym < '2025-06':  # pre-split, adjust 1:4
        h, l, a = h / 4, l / 4, a / 4
    px[ym] = (h, l, a)
months = sorted(px)
div = {}
for r in csv.DictReader(open(D + '/div.csv')):
    amt = float(r['amount_per_unit_raw'])
    if r['note'] == 'pre-split': amt /= 4
    div[r['exdate'][:7]] = div.get(r['exdate'][:7], 0) + amt
rate = {int(r['year']): float(r['rate_pct']) / 100 for r in csv.DictReader(open(D + '/rate.csv'))}

dca_months = [m for m in months if m >= '2003-07']

def irr(flows):
    # flows: list of monthly cash flows (negative invest, positive final)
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

def run(kind, X=None):
    sh = 0.0; cash = 0.0; ref = 0.0; principal = 0.0
    pend_div = 0.0
    parked = 0.0; peak = None; queue = []  # strategy 3 queue: [per_month, left]
    trades = 0; sells = 0
    flows = []
    nav_units = None; nav = 1.0; navs = []  # time-weighted index on value at month low
    worst_under = 0.0
    start = '2003-06' if kind == 'lump' else '2003-07'
    ms = [m for m in months if m >= start]
    total_principal_s1 = MONTHLY * len(dca_months)
    prev_val = None
    peak_run = None; armed = True; lumps = 0
    for k, m in enumerate(ms):
        h, l, a = px[m]
        if peak_run is not None and h > peak_run and kind in ('lump10','lump20') and not armed:
            armed = True
        i = months.index(m)
        y = int(m[:4])
        # interest on parked / undeployed cash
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
            if kind in ('ddca10','ddca20') and peak_run is not None and px[months[i-1]][1] <= peak_run*(1-X):
                amt = 2 * MONTHLY
            inflow = amt; buy_amt = amt
            if kind in ('lump10','lump20') and peak_run is not None and armed and l <= peak_run*(1-X):
                inflow += LUMP; buy_amt += LUMP; armed = False; lumps += 1
        principal += inflow
        flows.append(-inflow)
        # reinvest dividends received last month
        buy_amt += pend_div; pend_div = 0.0
        # strategy 3: deploy queued redeemed cash
        if kind == 's3' and queue:
            add = 0.0
            for q in queue:
                add += q[0]; q[1] -= 1
            queue = [q for q in queue if q[1] > 0]
            add = min(add, cash); cash -= add; buy_amt += add
        # strategy 2: re-add parked cash on 10% pullback from post-trigger high
        if kind == 's2' and parked > 0 and peak is not None:
            peak = max(peak, h)
            if l <= 0.9 * peak:
                add = min(parked, cash); cash -= add; parked = 0; peak = None
                buy_amt += add
        # buy at month high
        if buy_amt > 0:
            sh += buy_amt / (h * (1 + FEE)); ref += buy_amt; trades += 1
        # dividend (ex-date after the 6th buy in all cases)
        if m in div:
            pend_div += sh * div[m]
        # profit-taking at month low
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
                # ref stays: remaining value at low == ref
        peak_run = h if peak_run is None else max(peak_run, h)
        val_low = sh * l + cash + pend_div
        # time-weighted NAV (value at month low), cash flows at start of month
        if prev_val is not None and prev_val > 0:
            nav *= (val_low - inflow) / prev_val
        navs.append(nav)
        prev_val = val_low
        if principal > 0:
            worst_under = min(worst_under, val_low / principal - 1)
    final = sh * FINAL_CLOSE * (1 - FEE - TAX) + cash + pend_div
    flows[-1] += final
    # max drawdown on nav
    pk = navs[0]; mdd = 0
    for n in navs:
        pk = max(pk, n); mdd = min(mdd, n / pk - 1)
    return dict(principal=principal, final=final, total=final / principal - 1,
                irr=irr(flows), mdd=mdd, under=worst_under, trades=trades, sells=sells,
                stock=sh * FINAL_CLOSE, cash=cash, lumps=lumps)

res=[]
res.append(('1 只買不賣', run('s1')))
res.append(('越跌越買（低於年線買2倍）', run('dip2x')))
res.append(('回落10%期間定額加倍', run('ddca10',0.10)))
res.append(('回落20%期間定額加倍', run('ddca20',0.20)))
res.append(('回落10%單筆12萬', run('lump10',0.10)))
res.append(('回落20%單筆12萬', run('lump20',0.20)))
w = csv.writer(open(D + '/results_dip.csv', 'w'))
w.writerow(['策略','投入本金','期末價值','總報酬%','年化(IRR)%','最大回撤%','最大帳面虧損%','單筆次數'])
for n,r in res:
    w.writerow([n, round(r['principal']), round(r['final']), round(r['total']*100,1), round(r['irr']*100,2), round(r['mdd']*100,1), round(r['under']*100,1), r['lumps']])
    print(f"{n:20s} 本金{r['principal']/1e4:6.1f}萬 期末{r['final']/1e4:7.1f}萬 倍數{r['final']/r['principal']:.2f} IRR{r['irr']*100:6.2f}% MDD{r['mdd']*100:6.1f}% 帳面最差{r['under']*100:6.1f}% 單筆{r['lumps']}")
