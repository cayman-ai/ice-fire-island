"""驗收：用 original/ 的四支原始腳本另外跑一次，逐格比對 data.json 與 results/。

任何一格不同就以非 0 結束（GitHub Actions 會因此失敗並開 issue，不會發布）。
用法：python verify.py
"""
import csv, json, os, re, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
data = json.load(open(os.path.join(HERE, 'data.json'), encoding='utf-8'))
by = {m['id']: m for m in data['methods']}
close = data['last_close']

tmp = tempfile.mkdtemp()
for a, b in (('fmsrfk.csv', 'fmsrfk.csv'), ('div.csv', 'div.csv'), ('rate.csv', 'rate.csv')):
    shutil.copy(os.path.join(HERE, 'data', a), os.path.join(tmp, b))
for name in ('sim.py', 'sim_回落加碼.py', 'sim_方法6.py', 'sim_方法7-8.py', 'sim_進場時機.py'):
    src = open(os.path.join(HERE, 'original', name), encoding='utf-8').read()
    if name == 'sim_進場時機.py':  # 這支沒有期末收盤價常數（以當月最低價計）
        p = os.path.join(tmp, name); open(p, 'w', encoding='utf-8').write(src)
        subprocess.run([sys.executable, '-I', p, tmp], check=True, stdout=subprocess.DEVNULL); continue
    assert re.search(r'FINAL(_CLOSE)? ?= ?89\.25', src), f'{name}: 找不到期末收盤價常數'
    src2 = re.sub(r'FINAL_CLOSE = 89\.25', f'FINAL_CLOSE = {close!r}', src)
    src2 = re.sub(r'FINAL=89\.25', f'FINAL={close!r}', src2)
    p = os.path.join(tmp, name)
    open(p, 'w', encoding='utf-8').write(src2)
    subprocess.run([sys.executable, '-I', p, tmp], check=True, stdout=subprocess.DEVNULL)

bad = []; n = 0


def cmp(label, got, want):
    global n
    n += 1
    if abs(float(got) - float(want)) > 1e-9:
        bad.append(f'{label}: 網頁資料 {got} ≠ 原始腳本 {want}')


def rows(fn):
    return list(csv.DictReader(open(os.path.join(tmp, fn), encoding='utf-8')))


COLS = [('投入本金', 'principal'), ('期末價值', 'final'), ('年化(IRR)%', 'irr'), ('最大回撤%', 'mdd'), ('最大帳面虧損%', 'under')]
MAP1 = {'1 只買不賣': '1', '對照 越跌越買（低於年線買2倍）': '4a', '對照 一次投入（2003/6 上市首月）': 'lump'}
for r in rows('results.csv'):
    k = MAP1.get(r['策略'])
    if not k:
        mm = re.match(r'([23]) 獲利(\d+)%', r['策略']); k = f'{mm.group(1)}-{mm.group(2)}'
    for c, f in COLS + [('總報酬%', 'total')]: cmp(f'{k} {c}', by[k][f], r[c])
MAP2 = {'1 只買不賣': '1', '越跌越買（低於年線買2倍）': '4a', '回落10%期間定額加倍': '4b', '回落20%期間定額加倍': '4c',
        '回落10%單筆12萬': '5a', '回落20%單筆12萬': '5b'}
for r in rows('results_dip.csv'):
    k = MAP2[r['策略']]
    for c, f in COLS + [('總報酬%', 'total')]: cmp(f'{k} {c}', by[k][f], r[c])
MAP3 = {'1 只買不賣': '1', '7 年線停損': '7', '8 股債7:3': '8-73', '8 股債5:5': '8-55', '8 股債3:7': '8-37'}
for r in rows('results_678.csv'):
    k = MAP3[r['方法']]
    for c, f in COLS + [('最差年度%', 'worst')]: cmp(f'{k} {c}', by[k][f], r[c])
m6 = rows('results_6.csv')
assert len(m6) == len(data['m6'])
for r, d in zip(m6, data['m6']):
    assert r['起點'] == d['start']
    for j, c in enumerate(['方法1', '方法2(50%)', '方法3(50%)', '方法4(回落20%加倍)', '方法5(回落20%單筆)']):
        cmp(f"方法六 {d['start']} {c}", d['irr'][j], r[c])
    if r['最佳'] != f"方法{d['best']}": bad.append(f"方法六 {d['start']} 最佳 {d['best']} ≠ {r['最佳']}")

# 入場時機
E = data['entry']; ent = rows('results_entry.csv')
seq = [(r['start'], k, c) for r in E['peaks'] for k in ('dca', 'lump') for c in r[k]]
hi_rows = [r for r in ent if r['區塊'] == '高點進場']
if len(seq) != len(hi_rows): bad.append(f'高點進場 筆數 {len(seq)} ≠ {len(hi_rows)}')
for (st, k, c), r in zip(seq, hi_rows):
    if (st, k) != (r['起點'], r['做法']): bad.append(f'高點進場 順序 {st},{k} ≠ {r["起點"]},{r["做法"]}'); continue
    lab = f'{c["months"] // 12}年' if c['full'] else f'到今天({c["months"] // 12}年{c["months"] % 12}月)'
    if lab != r['持有']: bad.append(f'高點進場 {st} {k} 持有 {lab} ≠ {r["持有"]}')
    cmp(f'高點進場 {st} {k} {lab} 年化', c['irr'], r['年化%']); cmp(f'高點進場 {st} {k} {lab} 總報酬', c['total'], r['總報酬%'])
    want = r['回本月數']
    if str(c['rec'] if c['rec'] is not None else '未回本') != want: bad.append(f'高點進場 {st} {k} 回本 {c["rec"]} ≠ {want}')
roll_rows = [r for r in ent if r['區塊'] == '固定持有']
for d, r in zip(E['roll'], roll_rows):
    mm = re.match(r'最差(-?[\d.]+)\((\S+?)\)/中位(-?[\d.]+)/最好(-?[\d.]+)\((\S+?)\)', r['年化%'])
    lab = f"{d['years']}年 {d['kind']}"
    if (f"{d['years']}年", d['kind']) != (r['持有'], r['做法']): bad.append(f'固定持有 順序 {lab}'); continue
    cmp(f'固定持有 {lab} 最差', d['worst'], mm.group(1)); cmp(f'固定持有 {lab} 中位', d['median'], mm.group(3)); cmp(f'固定持有 {lab} 最好', d['best'], mm.group(4))
    if (d['worst_at'], d['best_at']) != (mm.group(2), mm.group(5)): bad.append(f'固定持有 {lab} 起點月份')
    cmp(f'固定持有 {lab} 起點數', d['n'], r['起點'].replace('個起點', ''))
    cmp(f'固定持有 {lab} 虧錢比例', d['loss'], r['回本月數'].replace('虧錢比例', '').replace('%', ''))
if len(roll_rows) != len(E['roll']): bad.append('固定持有 筆數不同')

# 網頁上的 results/比較表.csv 也要和 data.json 一致
for r in csv.DictReader(open(os.path.join(HERE, 'results', '比較表.csv'), encoding='utf-8')):
    m = by[r['代號']]
    for c, f in COLS + [('總報酬%', 'total'), ('最差年度%', 'worst')]: cmp(f"比較表 {r['代號']} {c}", m[f], r[c])

shutil.rmtree(tmp)
print(f'比對 {n} 格，不一致 {len(bad)} 格')
for b in bad: print('  ' + b)
sys.exit(1 if bad else 0)
