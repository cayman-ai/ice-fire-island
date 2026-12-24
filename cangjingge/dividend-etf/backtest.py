"""藏經閣・配息 ETF 回測：0056、00713、00878、00919 對 0050。

讀 data/（0050 讀 ../0050/data/），寫 data.json（網頁用）和 results/。
算法和 original/backtest.py 完全相同（verify.py 會用原始程式重跑逐格核對），
另外多算：每月走勢（畫圖）、填息天數（全歷史）、網頁口訣要用的摘要。

規則：每月 1 萬、買在當月最高、賣在當月最低（期末用最新收盤），手續費 0.1425%、
ETF 證交稅 0.1%、可買零股；配息除息當月入帳，下個月再投入（或領出來）。
"""
import csv, json, os, statistics as st

B = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(B, 'data'); D0050 = os.path.join(B, '..', '0050', 'data')
R = os.path.join(B, 'results'); os.makedirs(R, exist_ok=True)
FEE, TAX, M, LUMP = 0.001425, 0.001, 10000, 1_000_000
META = json.load(open(f'{D}/meta.json', encoding='utf-8'))
FINAL = META['close']; LAST_YM = META['last_date'][:7]; LAST_Y = int(LAST_YM[:4])
LIST = {'0050': '2003-06', '0056': '2007-12', '00713': '2017-09', '00878': '2020-07', '00919': '2022-10'}
NAME = {'0050': '0050 元大台灣50', '0056': '0056 元大高股息', '00713': '00713 元大高息低波',
        '00878': '00878 國泰永續高股息', '00919': '00919 群益精選高息'}
SHORT = {'0050': '元大台灣50', '0056': '元大高股息', '00713': '元大高息低波', '00878': '國泰永續高股息', '00919': '群益精選高息'}
CODES = list(LIST)
SPLIT_DATE = '2025-06-18'
DAILY_FROM = '2010-01'   # 證交所每日資料從 2010 年 1 月起才有，之前的除息算不了填息


def nxt(ym):
    y, m = map(int, ym.split('-')); m += 1
    if m > 12: y += 1; m = 1
    return f'{y}-{m:02d}'


PX, DIV, DIVLIST = {}, {}, {}
for c in CODES:
    px = {}
    fn = f'{D0050}/fmsrfk.csv' if c == '0050' else f'{D}/fmsrfk_{c}.csv'
    for r in csv.DictReader(open(fn, encoding='utf-8')):
        h, l, a = float(r['high']), float(r['low']), float(r['avg'])
        if c == '0050' and r['ym'] < '2025-06': h, l, a = h / 4, l / 4, a / 4
        px[r['ym']] = (h, l, a)
    PX[c] = px
    dv = {}; lst = []
    fn = f'{D0050}/div.csv' if c == '0050' else f'{D}/div_{c}.csv'
    for r in csv.DictReader(open(fn, encoding='utf-8')):
        amt = float(r.get('amount') or r['amount_per_unit_raw'])
        if c == '0050' and r.get('note') == 'pre-split': amt /= 4
        dv[r['exdate'][:7]] = dv.get(r['exdate'][:7], 0) + amt
        lst.append((r['exdate'], amt))
    DIV[c] = dv; DIVLIST[c] = lst
    assert max(px) == LAST_YM, f'{c} 月資料到 {max(px)}，meta 是 {LAST_YM}'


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
    navs_ym, vals, prins = [], [], []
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
        v = sh * l + pend
        if prev:
            nav *= (v - amt + (flow + amt)) / prev
        navs.append(nav); navs_ym.append(m); prev = v
        vals.append(v + cashout); prins.append(prin)
        if prin: under = min(under, (v + cashout) / prin - 1)
    last = ms[-1]
    endpx = FINAL[c] if last == LAST_YM else px[last][1]
    mv = sh * endpx * (1 - FEE - TAX)
    if not reinvest and pend:
        cashout += pend; yr_cash[last[:4]] = yr_cash.get(last[:4], 0) + pend
    flows[-1] += mv + pend
    fin = mv + (cashout if not reinvest else pend)
    pk, mdd, dds, low_at = navs[0], 0.0, [], ms[0]
    for n, m in zip(navs, ms):
        pk = max(pk, n); dds.append(n / pk - 1)
        if n / pk - 1 < mdd: mdd = n / pk - 1; low_at = m
    ye = {str(int(navs_ym[0][:4]) - 1): 1.0}
    for n, m in zip(navs, navs_ym): ye[m[:4]] = n
    ys = sorted(ye); worst = None; worst_y = None
    for i in range(1, len(ys)):
        rr = ye[ys[i]] / ye[ys[i - 1]] - 1
        if worst is None or rr < worst: worst, worst_y = rr, ys[i]
    vals[-1] = fin
    return dict(prin=prin, fin=fin, mv=mv, irr=irr(flows), mdd=mdd, low_at=low_at,
                under=under, worst=worst, worst_y=worst_y, cash=cashout, yr_cash=yr_cash, months=len(ms), shares=sh,
                ms=ms, vals=vals, prins=prins, dds=dds)


def market_yield(c):
    """每年配息率 = 當年除息合計 ÷ 當年月均價平均（只算整年、且有配息制度的年度）。"""
    px, dv = PX[c], DIV[c]
    out = {}
    for y in range(int(LIST[c][:4]) + 1, LAST_Y + 1):
        ms = [m for m in px if m.startswith(str(y))]
        if len(ms) < 12: continue
        d = sum(v for k, v in dv.items() if k.startswith(str(y)))
        out[y] = d / (sum(px[m][2] for m in ms) / 12)
    return out


rows = []; SIM = {}
def add(section, c, start, label, **kw):
    r = sim(c, start, **kw)
    SIM[(section, c, label)] = r
    rows.append([section, NAME[c], start, label, r['months'], round(r['prin']), round(r['fin']),
                 round(r['irr'] * 100, 2), round(r['mdd'] * 100, 1),
                 '' if r['worst'] is None else round(r['worst'] * 100, 1), round(r['under'] * 100, 1),
                 round(r['cash']), round(r['mv'])])
    return r


OWN = '各自上市隔月起'
S2020, S2008, S2022 = '同起點 2020-08（00878 上市隔月）', '同起點 2008-01（0056 上市隔月）', '同起點 2022-11（00919 上市隔月）'
own = {c: nxt(LIST[c]) for c in CODES}
starts = [(OWN, own), (S2020, {c: '2020-08' for c in ('0050', '0056', '00713', '00878')}),
          (S2008, {c: '2008-01' for c in ('0050', '0056')}),
          (S2022, {c: '2022-11' for c in CODES})]
M1R, M4R, M1C, M4C = '方法1 只買不賣・配息再投入', '方法4c 回落20%加倍・配息再投入', '方法1 只買不賣・配息領出來', '方法4c 回落20%加倍・配息領出來'
LR, LC = '一次投入100萬・配息再投入', '一次投入100萬・配息領出來'
for sec, sd in starts:
    for c, s in sd.items():
        add(sec, c, s, M1R)
        add(sec, c, s, M4R, dip=True)
        add(sec, c, s, M1C, reinvest=False)
        add(sec, c, s, M4C, dip=True, reinvest=False)
        ls = LIST[c] if sd is own else s
        add(sec, c, ls, LR, kind='lump')
        add(sec, c, ls, LC, kind='lump', reinvest=False)
hdr = ['比較', 'ETF', '起點', '做法', '月數', '投入本金', '期末總值(含已領現金)', '年化IRR%', '最大回撤%', '最差年度%',
       '帳面最差%', '累計領現金', '期末股票市值']
with open(f'{R}/回測結果_總表.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f, lineterminator='\n'); w.writerow(hdr); w.writerows(rows)

summ = {}
with open(f'{R}/領息_一次投入100萬_每年現金.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f, lineterminator='\n')
    w.writerow(['ETF', '年', '當年領現金', '占100萬%', '當年配息率%(除息合計÷年均價)'])
    for c in CODES:
        r = sim(c, LIST[c], kind='lump', reinvest=False)
        my = market_yield(c)
        for y in sorted(set(list(r['yr_cash']) + [str(k) for k in my])):
            cv = r['yr_cash'].get(y, 0)
            w.writerow([NAME[c], y, round(cv), round(cv / LUMP * 100, 2), round(my.get(int(y), 0) * 100, 2) if int(y) in my else ''])
        full = list(my.values())
        summ[c] = dict(lump=r, avg_yield=st.mean(full) if full else None, my=my)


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
    endpx = FINAL[c] if last == LAST_YM else px[last][1]
    v = sh * endpx * (1 - FEE - TAX) + pend; flows[-1] += v
    return irr(flows), v / prin - 1, rec


entry_sum, peaks_out = {}, {}
with open(f'{R}/入場時機.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f, lineterminator='\n')
    w.writerow(['ETF', '區塊', '起點', '做法', '持有', '年化%', '總報酬%', '回本月數'])
    for c in CODES:
        ms = sorted(PX[c]); px = PX[c]; start = ms.index(nxt(LIST[c]))
        peaks = []; pk = start
        for j in range(start, len(ms)):
            if px[ms[j]][0] > px[ms[pk]][0]: pk = j
            if px[ms[j]][1] <= px[ms[pk]][0] * 0.8 and (not peaks or peaks[-1] != pk): peaks.append(pk)
        peaks_out[c] = []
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

# ---------- 填息天數（全歷史） ----------
# 從除息日（算第 1 天）起，收盤價第一次 >= 除息前一個交易日收盤價，是第幾個交易日。
# 0050 2025/6/18 一拆四，之前的收盤除以 4 再比。
closes = {}
for r in csv.DictReader(open(f'{D}/daily/closes.csv', encoding='utf-8')):
    p = float(r['close'])
    if r['code'] == '0050' and r['date'] < SPLIT_DATE: p /= 4
    closes.setdefault(r['code'], []).append((r['date'], p))
for c in closes: closes[c].sort()
fill_rows = []
for c in CODES:
    ser = closes.get(c, [])
    for ex, amt in DIVLIST[c]:
        if ex[:7] <= DAILY_FROM: continue
        pre = [x for x in ser if x[0] < ex]
        after = [x for x in ser if x[0] >= ex]
        assert pre and after, f'{c} {ex} 缺除息前後的每日收盤'
        fill = None
        for i, (d, p) in enumerate(after, 1):
            if p >= pre[-1][1] - 1e-9: fill = (i, d); break
        fill_rows.append(dict(code=c, exdate=ex, amount=round(amt, 4), pre_date=pre[-1][0], pre_close=round(pre[-1][1], 4),
                              fill_date=fill[1] if fill else '', trading_days=fill[0] if fill else '',
                              status='已填息' if fill else f'截至{META["last_date"]}未填息（已過{len(after)}個交易日）'))
with open(f'{R}/填息_全歷史.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=list(fill_rows[0]), lineterminator='\n'); w.writeheader(); w.writerows(fill_rows)
FILL = {}
for c in CODES:
    rs = [r for r in fill_rows if r['code'] == c]
    ds = [r['trading_days'] for r in rs if r['trading_days'] != '']
    longest = max(rs, key=lambda r: r['trading_days'] if r['trading_days'] != '' else -1)
    FILL[c] = dict(n=len(rs), filled=len(ds), median=st.median(ds) if ds else None,
                   within21=sum(1 for d in ds if d <= 21), max=max(ds) if ds else None, max_ex=longest['exdate'],
                   open=[dict(ex=r['exdate'], days=int(r['status'].split('已過')[1].split('個')[0])) for r in rs if r['trading_days'] == ''],
                   first=rs[0]['exdate'] if rs else None, skipped=sum(1 for ex, _ in DIVLIST[c] if ex[:7] <= DAILY_FROM))

# ---------- 網頁資料 ----------
def r1(x): return round(x * 100, 1)
def r2(x): return round(x * 100, 2)


def years_of(c):
    y, m = map(int, LIST[c].split('-')); ly, lm = map(int, LAST_YM.split('-'))
    return round(((ly - y) * 12 + lm - m) / 12, 1)


own_rows = []
for c in CODES:
    a = SIM[(OWN, c, M1R)]; L = summ[c]['lump']; my = summ[c]['my']
    own_rows.append(dict(code=c, name=SHORT[c], list=LIST[c], years=years_of(c), start=own[c],
                         irr=r2(a['irr']), mdd=r1(a['mdd']), low_at=a['low_at'], worst=r1(a['worst']), worst_y=a['worst_y'],
                         prin=round(a['prin']), fin=round(a['fin']),
                         yield_avg=r1(summ[c]['avg_yield']), yield_years=len(my), yield_last=r1(my[LAST_Y]) if LAST_Y in my else None,
                         fill=FILL[c] | dict(median=FILL[c]['median']),
                         m4r=r2(SIM[(OWN, c, M4R)]['irr']), m1c=r2(SIM[(OWN, c, M1C)]['irr']), m4c=r2(SIM[(OWN, c, M4C)]['irr']),
                         lump=dict(start=LIST[c], cash=round(L['cash']), mv=round(L['mv']), total=round(L['cash'] + L['mv']),
                                   irr=r2(L['irr']))))
same = []
for sec, key, label in ((S2020, '2020-08', '2020/8 起・4 檔'), (S2008, '2008-01', '2008/1 起・2 檔'), (S2022, '2022-11', '2022/11 起・5 檔')):
    cs = [c for c in CODES if (sec, c, M1R) in SIM]
    ms = SIM[(sec, cs[0], M1R)]['ms']
    same.append(dict(key=key, label=label, months=ms, rows=[dict(
        code=c, irr=r2(SIM[(sec, c, M1R)]['irr']), mdd=r1(SIM[(sec, c, M1R)]['mdd']), low_at=SIM[(sec, c, M1R)]['low_at'],
        prin=round(SIM[(sec, c, M1R)]['prin']), fin=round(SIM[(sec, c, M1R)]['fin']),
        val=[round(v) for v in SIM[(sec, c, M1R)]['vals']], prinS=[round(v) for v in SIM[(sec, c, M1R)]['prins']],
        dd=[round(d * 100, 1) for d in SIM[(sec, c, M1R)]['dds']]) for c in cs]))
entry = []
for c in CODES:
    e = entry_sum[c].get((5, 'dca'))
    entry.append(dict(code=c, n=e[4], worst=r2(e[0][0]), worst_at=e[0][1], median=r2(e[1]), best=r2(e[2][0]),
                      loss=round(e[3] * 100)) if e else dict(code=c, n=0))
comp = list(csv.DictReader(open(f'{D}/配息組成_最近一次.csv', encoding='utf-8')))
out = dict(updated=META['last_date'], close=FINAL, own=own_rows, same=same, entry=entry, comp=comp,
           fee=FEE, tax=TAX)
with open(f'{B}/data.json', 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))

# 網頁摘要（給網頁驗收逐格比對）
with open(f'{R}/網頁摘要.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f, lineterminator='\n')
    w.writerow(['代號', '上市', '年資', '年化%(方法一配息再投入)', '最大跌幅%', '每年領%(歷年平均配息率)', f'{LAST_Y}年配息率%',
                '填息中位天數', '除息次數', '已填息', '一個月內填息', '最久天數', '一次100萬累計領', '一次100萬今天市值'])
    for r in own_rows:
        w.writerow([r['code'], r['list'], r['years'], r['irr'], r['mdd'], r['yield_avg'], r['yield_last'],
                    r['fill']['median'], r['fill']['n'], r['fill']['filled'], r['fill']['within21'], r['fill']['max'],
                    r['lump']['cash'], r['lump']['mv']])

if __name__ == '__main__':
    for r in own_rows:
        print(r['code'], '年化', r['irr'], '跌', r['mdd'], r['low_at'], '領', r['yield_avg'], r['yield_last'], '填息', r['fill']['median'],
              f"{r['fill']['filled']}/{r['fill']['n']}", '最久', r['fill']['max'], '一次', r['lump'])
    for s in same:
        print(s['key'], [(r['code'], r['irr'], r['mdd'], r['low_at']) for r in s['rows']])
