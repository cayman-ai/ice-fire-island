import csv, sys
D = sys.argv[1]
FEE, TAX = 0.001425, 0.001
MONTHLY = 10000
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
    for k, m in enumerate(ms):
        h, l, a = px[m]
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
            inflow = amt; buy_amt = amt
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
                stock=sh * FINAL_CLOSE, cash=cash)

res = []
res.append(('1 只買不賣', run('s1')))
for X in (0.2, 0.3, 0.5):
    res.append((f'2 獲利{int(X*100)}%贖回、等壓回10%再買', run('s2', X)))
for X in (0.2, 0.3, 0.5):
    res.append((f'3 獲利{int(X*100)}%贖回、分12個月直接再買', run('s3', X)))
res.append(('對照 越跌越買（低於年線買2倍）', run('dip2x')))
res.append(('對照 一次投入（2003/6 上市首月）', run('lump')))
w = csv.writer(open(D + '/results.csv', 'w'))
w.writerow(['策略', '投入本金', '期末價值', '總報酬%', '年化(IRR)%', '最大回撤%', '最大帳面虧損%', '交易次數', '贖回次數', '期末現金'])
for n, r in res:
    w.writerow([n, round(r['principal']), round(r['final']), round(r['total'] * 100, 1), round(r['irr'] * 100, 2),
                round(r['mdd'] * 100, 1), round(r['under'] * 100, 1), r['trades'], r['sells'], round(r['cash'])])
    print(f"{n:28s} 本金{r['principal']/1e4:7.1f}萬 期末{r['final']/1e4:8.1f}萬 總報酬{r['total']*100:7.1f}% IRR{r['irr']*100:6.2f}% MDD{r['mdd']*100:6.1f}% 帳面最差{r['under']*100:6.1f}% 交易{r['trades']} 贖回{r['sells']} 現金{r['cash']/1e4:.1f}萬")
