"""驗收：
1. 用 original/backtest.py（最早的原始程式，只換期末收盤價和最後月份）另外跑一次，和 results/ 逐格比對。
2. 另外寫一套重算（不共用 backtest.py 的程式碼）：方法一年化、最大跌幅、一次投入領息、配息率、填息天數，和 data.json 比對。
任何一格不同就以非 0 結束（GitHub Actions 會因此失敗並開 issue，不會發布）。
用法：python verify.py
"""
import csv, json, os, re, shutil, statistics, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, 'data'); D0050 = os.path.join(HERE, '..', '0050', 'data')
meta = json.load(open(os.path.join(D, 'meta.json'), encoding='utf-8'))
data = json.load(open(os.path.join(HERE, 'data.json'), encoding='utf-8'))
LAST_YM = meta['last_date'][:7]; LAST_Y = int(LAST_YM[:4])
ETFS = ['0056', '00713', '00878', '00919']; ALL = ['0050'] + ETFS
bad = []; n = 0


def same(label, got, want, tol=1e-9):
    global n
    n += 1
    try:
        if abs(float(got) - float(want)) <= tol: return
    except (TypeError, ValueError):
        if str(got) == str(want): return
    bad.append(f'{label}: {got} ≠ {want}')


# ---------- 1. 原始程式重跑 ----------
tmp = tempfile.mkdtemp(); os.makedirs(os.path.join(tmp, 'data'))
for c in ETFS:
    for k in ('fmsrfk', 'div'):
        shutil.copy(os.path.join(D, f'{k}_{c}.csv'), os.path.join(tmp, 'data', f'{k}_{c}.csv'))
shutil.copy(os.path.join(D0050, 'fmsrfk.csv'), os.path.join(tmp, 'data', 'fmsrfk_0050.csv'))
shutil.copy(os.path.join(D0050, 'div.csv'), os.path.join(tmp, 'data', 'div_0050_raw.csv'))
src = open(os.path.join(HERE, 'original', 'backtest.py'), encoding='utf-8').read()
src2, k1 = re.subn(r"FINAL = \{[^}]*\}", 'FINAL = ' + repr(meta['close']), src)
src2, k2 = re.subn(r"last == '2026-12'", f"last == {LAST_YM!r}", src2)
src2, k3 = re.subn(r"range\(int\(LIST\[c\]\[:4\]\) \+ 1, 2027\)", f"range(int(LIST[c][:4]) + 1, {LAST_Y + 1})", src2)
src2, k4 = re.subn(r"k <= 2026\]", f"k <= {LAST_Y}]", src2)
assert (k1, k2, k3, k4) == (1, 2, 1, 1), f'原始程式找不到要替換的地方 {(k1, k2, k3, k4)}'
open(os.path.join(tmp, 'backtest.py'), 'w', encoding='utf-8').write(src2)
subprocess.run([sys.executable, '-I', os.path.join(tmp, 'backtest.py')], check=True, stdout=subprocess.DEVNULL)


def rows(path): return list(csv.reader(open(path, encoding='utf-8-sig')))


for fn in ('回測結果_總表.csv', '領息_一次投入100萬_每年現金.csv', '入場時機.csv'):
    a, b = rows(os.path.join(HERE, 'results', fn)), rows(os.path.join(tmp, 'results', fn))
    if len(a) != len(b): bad.append(f'{fn} 列數 {len(a)} ≠ 原始程式 {len(b)}'); continue
    for i, (x, y) in enumerate(zip(a, b)):
        if len(x) != len(y): bad.append(f'{fn} 第{i}列欄數不同'); continue
        for j, (u, v) in enumerate(zip(x, y)): same(f'{fn} 第{i}列 {y[:4]} 第{j}欄', u, v)

# 網頁 data.json 和原始程式的總表
tot = {(r[0], r[1].split()[0], r[3]): r for r in rows(os.path.join(tmp, 'results', '回測結果_總表.csv'))[1:]}
OWN = '各自上市隔月起'
for r in data['own']:
    c = r['code']; t = tot[(OWN, c, '方法1 只買不賣・配息再投入')]
    same(f'{c} 年化', r['irr'], t[7]); same(f'{c} 最大跌幅', r['mdd'], t[8]); same(f'{c} 本金', r['prin'], t[5]); same(f'{c} 期末', r['fin'], t[6])
    same(f'{c} 越跌越加碼', r['m4r'], tot[(OWN, c, '方法4c 回落20%加倍・配息再投入')][7])
    same(f'{c} 配息領出來', r['m1c'], tot[(OWN, c, '方法1 只買不賣・配息領出來')][7])
    L = tot[(OWN, c, '一次投入100萬・配息領出來')]
    same(f'{c} 一次投入累計領', r['lump']['cash'], L[11]); same(f'{c} 一次投入市值', r['lump']['mv'], L[12])
SEC = {'2020-08': '同起點 2020-08（00878 上市隔月）', '2008-01': '同起點 2008-01（0056 上市隔月）', '2022-11': '同起點 2022-11（00919 上市隔月）'}
for s in data['same']:
    for r in s['rows']:
        t = tot[(SEC[s['key']], r['code'], '方法1 只買不賣・配息再投入')]
        same(f"同起點 {s['key']} {r['code']} 年化", r['irr'], t[7]); same(f"同起點 {s['key']} {r['code']} 最大跌幅", r['mdd'], t[8])
        same(f"同起點 {s['key']} {r['code']} 期末", r['fin'], t[6]); same(f"同起點 {s['key']} {r['code']} 期末(圖最後一點)", r['val'][-1], t[6], 1)

# ---------- 2. 獨立重算 ----------
FEE, TAX = 0.001425, 0.001
LIST = {'0050': '2003-06', '0056': '2007-12', '00713': '2017-09', '00878': '2020-07', '00919': '2022-10'}


def load(c):
    px, div = {}, []
    for r in csv.DictReader(open(os.path.join(tmp, 'data', f'fmsrfk_{c}.csv'), encoding='utf-8')):
        f = 0.25 if c == '0050' and r['ym'] < '2025-06' else 1.0
        px[r['ym']] = (float(r['high']) * f, float(r['low']) * f, float(r['avg']) * f)
    fn = 'div_0050_raw.csv' if c == '0050' else f'div_{c}.csv'
    for r in csv.DictReader(open(os.path.join(tmp, 'data', fn), encoding='utf-8')):
        v = float(r.get('amount') or r['amount_per_unit_raw'])
        div.append((r['exdate'], v / 4 if r.get('note') == 'pre-split' else v))
    return px, div


def xirr_monthly(flows):
    # 牛頓法（和原始程式的二分法不同）
    r = 0.01
    for _ in range(100):
        f = sum(x / (1 + r) ** i for i, x in enumerate(flows)); df = sum(-i * x / (1 + r) ** (i + 1) for i, x in enumerate(flows))
        r2 = r - f / df
        if abs(r2 - r) < 1e-13: r = r2; break
        r = r2
    return (1 + r) ** 12 - 1


def plan(c, start, lump=False, take=False):
    px, div = load(c); dm = {}
    for d, v in div: dm[d[:7]] = dm.get(d[:7], 0) + v
    months = [m for m in sorted(px) if m >= start]
    units = 0.0; owed = 0.0; flows = []; got = 0.0
    nav = 1.0; peak = 1.0; mdd = 0.0; prev = None
    for i, m in enumerate(months):
        cash_in = (1_000_000 if i == 0 else 0) if lump else 10_000
        paid = 0.0; spend = cash_in
        if owed:
            if take: paid = owed
            else: spend += owed
            owed = 0.0
        got += paid
        if spend: units += spend / px[m][0] / (1 + FEE)
        owed += units * dm.get(m, 0)
        flows.append(-cash_in + paid)
        v = units * px[m][1] + owed          # 月低點市值（含已除息、下個月才入帳的配息）
        if prev is not None:                  # 時間加權：扣掉這個月新放進去的錢、加回這個月領走的錢
            nav *= (v - cash_in + paid) / prev
        peak = max(peak, nav); mdd = min(mdd, nav / peak - 1); prev = v
    sell = units * meta['close'][c] * (1 - FEE - TAX)
    if take: got += owed
    flows[-1] += sell + owed
    return dict(irr=xirr_monthly(flows), mdd=mdd, cash=got, mv=sell)


for r in data['own']:
    c = r['code']; s = r['start']
    a = plan(c, s)
    same(f'獨立重算 {c} 年化', r['irr'], round(a['irr'] * 100, 2), 0.011)
    same(f'獨立重算 {c} 最大跌幅', r['mdd'], round(a['mdd'] * 100, 1), 0.051)
    L = plan(c, LIST[c], lump=True, take=True)
    same(f'獨立重算 {c} 一次投入累計領', r['lump']['cash'], round(L['cash']), 1)
    same(f'獨立重算 {c} 一次投入市值', r['lump']['mv'], round(L['mv']), 1)
    # 配息率：每年除息合計 ÷ 年均價，歷年平均
    px, div = load(c); ys = []
    for y in range(int(LIST[c][:4]) + 1, LAST_Y + 1):
        ms = [m for m in px if m[:4] == str(y)]
        if len(ms) == 12: ys.append(sum(v for d, v in div if d[:4] == str(y)) / (sum(px[m][2] for m in ms) / 12))
    same(f'獨立重算 {c} 每年領約', r['yield_avg'], round(statistics.mean(ys) * 100, 1), 1e-9)
for s in data['same']:
    for r in s['rows']:
        a = plan(r['code'], s['key'])
        same(f"獨立重算 同起點 {s['key']} {r['code']} 年化", r['irr'], round(a['irr'] * 100, 2), 0.011)
        same(f"獨立重算 同起點 {s['key']} {r['code']} 最大跌幅", r['mdd'], round(a['mdd'] * 100, 1), 0.051)

# 填息：另寫一次（逐日掃描）
cl = {}
for r in csv.DictReader(open(os.path.join(D, 'daily', 'closes.csv'), encoding='utf-8')):
    p = float(r['close']) * (0.25 if r['code'] == '0050' and r['date'] < '2025-06-18' else 1)
    cl.setdefault(r['code'], {})[r['date']] = p
fill = list(csv.DictReader(open(os.path.join(HERE, 'results', '填息_全歷史.csv'), encoding='utf-8')))
for c in ALL:
    days = sorted(cl.get(c, {})); _, div = load(c); res = []
    for ex, _v in div:
        if ex[:7] <= '2010-01': continue
        before = [d for d in days if d < ex]; base = cl[c][before[-1]]; cnt = 0; hit = ''
        for d in days:
            if d < ex: continue
            cnt += 1
            if cl[c][d] >= base - 1e-9: hit = cnt; break
        res.append(hit)
    mine = [r for r in fill if r['code'] == c]
    same(f'填息 {c} 除息次數', len(mine), len(res))
    for r, h in zip(mine, res): same(f"填息 {c} {r['exdate']}", r['trading_days'] or '', h)
    ds = [h for h in res if h != '']
    o = next(x for x in data['own'] if x['code'] == c)['fill']
    same(f'填息 {c} 中間值', o['median'] if o['median'] is not None else '', statistics.median(ds) if ds else '')
    same(f'填息 {c} 一個月內', o['within21'], sum(1 for h in ds if h <= 21))

print(f'驗收：比對 {n} 格，不一致 {len(bad)} 格')
for b in bad: print('  ' + b)
sys.exit(1 if bad else 0)
