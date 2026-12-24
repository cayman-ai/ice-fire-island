"""每週更新：向證交所重抓 0050 月資料、當月日資料、配息，寫回 data/。

用法：
  python update.py            只在「本週最後一個交易日」收盤後更新（其他日子什麼都不做）
  python update.py --force    不管今天是不是本週最後交易日，都抓到最新收盤
  python update.py --check    全歷史核對：重抓 2003 年起每年的月資料和配息，和 data/ 逐筆比對（不改檔）
結束碼：0 成功或今天不用更新；1 失敗。GITHUB_OUTPUT 會寫 updated=true/false。
"""
import csv, datetime as dt, json, os, re, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, 'data')
TW = dt.timezone(dt.timedelta(hours=8))
SPLIT_MONTH = '2025-06'          # 2025/6/18 一拆四；這個月存的是調整後數字，不重抓覆蓋
SPLIT_DATE = '2025-06-18'
STOCK = '0050'


def log(*a): print(*a, flush=True)


def get(path, params, tries=4):
    url = 'https://www.twse.com.tw' + path + '?' + '&'.join(f'{k}={v}' for k, v in params.items())
    for k in range(tries):
        time.sleep(3)
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.twse.com.tw/zh/index.html'})
            with urllib.request.urlopen(req, timeout=40) as r:
                j = json.loads(r.read().decode('utf-8'))
            return j
        except Exception as e:
            log('  重試', path, params, repr(e)[:120])
            time.sleep(5 + 5 * k)
    raise RuntimeError(f'證交所連不上：{url}')


def num(s): return float(str(s).replace(',', ''))


def roc_date(s):
    """'115/12/24'、'115年12月24日'、'20261224'、'2026-12-24' → date"""
    s = str(s).strip()
    m = re.match(r'^(\d{2,3})\D+(\d{1,2})\D+(\d{1,2})', s)
    if m and int(m.group(1)) < 1000:
        return dt.date(int(m.group(1)) + 1911, int(m.group(2)), int(m.group(3)))
    m = re.match(r'^(\d{4})\D?(\d{2})\D?(\d{2})', s)
    if m: return dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    raise ValueError(s)


def fmsrfk(year):
    j = get('/rwd/zh/afterTrading/FMSRFK', dict(date=f'{year}0101', stockNo=STOCK, response='json'))
    out = {}
    if j.get('stat', '').upper() != 'OK': return out
    f = j['fields']
    ih = next(i for i, x in enumerate(f) if '最高' in x); il = next(i for i, x in enumerate(f) if '最低' in x)
    ia = next(i for i, x in enumerate(f) if '平均' in x); im = next(i for i, x in enumerate(f) if '月' in x)
    for r in j['data']:
        ym = f'{year}-{int(r[im]):02d}'
        out[ym] = (num(r[ih]), num(r[il]), num(r[ia]))
    return out


def stock_day(y, m):
    j = get('/rwd/zh/afterTrading/STOCK_DAY', dict(date=f'{y}{m:02d}01', stockNo=STOCK, response='json'))
    if j.get('stat', '').upper() != 'OK': return []
    f = j['fields']
    ix = {k: next(i for i, x in enumerate(f) if k in x) for k in ('日期', '成交股數', '成交金額', '最高', '最低', '收盤')}
    rows = []
    for r in j['data']:
        try:
            rows.append(dict(date=roc_date(r[ix['日期']]), vol=num(r[ix['成交股數']]), amt=num(r[ix['成交金額']]),
                             high=num(r[ix['最高']]), low=num(r[ix['最低']]), close=num(r[ix['收盤']])))
        except ValueError:
            pass  # 停牌日是 '--'
    return rows


def month_from_days(rows):
    return (max(r['high'] for r in rows), min(r['low'] for r in rows),
            round(sum(r['amt'] for r in rows) / sum(r['vol'] for r in rows), 2))


def dividends(year):
    j = get('/rwd/zh/exRight/TWT49U', dict(startDate=f'{year}0101', endDate=f'{year}1231', response='json'))
    out = []
    if j.get('stat', '').upper() != 'OK': return out
    f = j['fields']
    ic = next(i for i, x in enumerate(f) if '代號' in x); idt = next(i for i, x in enumerate(f) if '日期' in x)
    iv = next(i for i, x in enumerate(f) if '權值' in x and '息值' in x)
    it = next((i for i, x in enumerate(f) if x.strip() == '權/息'), None)
    for r in j['data']:
        if str(r[ic]).strip() != STOCK: continue
        if it is not None and '息' not in str(r[it]): continue
        out.append((roc_date(r[idt]).isoformat(), num(r[iv])))
    return out


def holidays(year):
    """證交所休市日。名稱含『最後交易日』『開始交易』的是照常開市，不算。抓不到就回 None。"""
    try:
        j = get('/rwd/zh/holidaySchedule/holidaySchedule', dict(date=f'{year}0101', response='json'))
        closed = set()
        for r in j.get('data', []):
            text = ' '.join(str(x) for x in r[1:])
            if '最後交易日' in text or '開始交易' in text: continue
            closed.add(roc_date(r[0]))
        log(f'  {year} 休市日 {len(closed)} 天')
        return closed
    except Exception as e:
        log('  休市表抓不到，改用「週一到週五都開市」判斷：', repr(e)[:100])
        return None


def load_csv(name):
    return list(csv.DictReader(open(os.path.join(D, name), encoding='utf-8')))


def write_csv(name, rows, fields):
    with open(os.path.join(D, name), 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator='\n'); w.writeheader(); w.writerows(rows)


def fmt(x):
    return ('%.4f' % x).rstrip('0').rstrip('.')


def set_output(k, v):
    p = os.environ.get('GITHUB_OUTPUT')
    if p: open(p, 'a').write(f'{k}={v}\n')


def week_plan(today):
    """回傳 (今天休市?, 本週今天之後還開市的日子)。"""
    rest = [today + dt.timedelta(days=k) for k in range(1, 5 - today.weekday())]
    closed = holidays(today.year) or set()
    if any(d.year != today.year for d in rest):
        closed |= holidays(today.year + 1) or set()
    return today in closed, [d for d in rest if d not in closed]


def check_all(today):
    """全歷史核對，不改檔。"""
    shut, later = week_plan(today)
    log(f'排程判斷：今天 {today} {"休市" if shut else "開市"}；本週之後還開市的日子 {[d.isoformat() for d in later] or "沒有"}'
        + ('→ 今天是本週最後交易日' if not shut and not later and today.weekday() < 5 else ''))
    bad = []; n = 0
    px = {r['ym']: r for r in load_csv('fmsrfk.csv')}
    for y in range(2003, today.year + 1):
        got = fmsrfk(y)
        for ym, (h, l, a) in sorted(got.items()):
            if ym == SPLIT_MONTH or ym not in px: continue
            if ym == today.strftime('%Y-%m'): continue  # 當月以日資料為準
            r = px[ym]; n += 1
            for name, x, want in (('最高', h, r['high']), ('最低', l, r['low']), ('均價', a, r['avg'])):
                if abs(x - float(want)) > 1e-9: bad.append(f'{ym} {name} 證交所 {x} ≠ 檔案 {want}')
    # 分割月：日資料前段 ÷4 後重算
    days = stock_day(2025, 6); pre = [r for r in days if r['date'].isoformat() < SPLIT_DATE]; post = [r for r in days if r['date'].isoformat() >= SPLIT_DATE]
    h = max([r['high'] / 4 for r in pre] + [r['high'] for r in post]); l = min([r['low'] / 4 for r in pre] + [r['low'] for r in post])
    r = px[SPLIT_MONTH]; n += 1
    if abs(h - float(r['high'])) > 1e-9 or abs(l - float(r['low'])) > 1e-9:
        bad.append(f'{SPLIT_MONTH} 分割月 最高/最低 證交所 {h}/{l} ≠ 檔案 {r["high"]}/{r["low"]}')
    # 當月
    cur = stock_day(today.year, today.month)
    meta = json.load(open(os.path.join(D, 'meta.json')))
    if cur:
        hh, ll, aa = month_from_days(cur); r = px.get(today.strftime('%Y-%m')); n += 1
        if r and (hh != float(r['high']) or ll != float(r['low']) or abs(aa - float(r['avg'])) > 1e-9):
            bad.append(f'{today:%Y-%m} 當月 證交所 {hh}/{ll}/{aa} ≠ 檔案 {r["high"]}/{r["low"]}/{r["avg"]}')
        last = cur[-1]
        if last['date'].isoformat() == meta['last_date'] and last['close'] != meta['last_close']:
            bad.append(f'收盤價 證交所 {last["close"]} ≠ 檔案 {meta["last_close"]}')
    # 配息
    have = {r['exdate']: float(r['amount_per_unit_raw']) for r in load_csv('div.csv')}
    seen = {}
    for y in range(2003, today.year + 1):
        for d, v in dividends(y): seen[d] = v
    for d, v in sorted(seen.items()):
        n += 1
        if d not in have: bad.append(f'配息 {d} {v} 證交所有、檔案沒有')
        elif abs(have[d] - v) > 1e-9: bad.append(f'配息 {d} 證交所 {v} ≠ 檔案 {have[d]}')
    for d in sorted(set(have) - set(seen)): bad.append(f'配息 {d} 檔案有、證交所查不到')
    log(f'全歷史核對：比對 {n} 筆，不一致 {len(bad)} 筆')
    for b in bad: log('  ' + b)
    return not bad


def main():
    now = dt.datetime.now(TW); today = now.date()
    args = sys.argv[1:]
    if '--check' in args:
        sys.exit(0 if check_all(today) else 1)
    meta = json.load(open(os.path.join(D, 'meta.json')))
    force = '--force' in args
    if not force:
        if today.weekday() >= 5:
            log('週末，不更新'); set_output('updated', 'false'); return
        if meta['last_date'] == today.isoformat():
            log('今天已更新過'); set_output('updated', 'false'); return
        shut, later = week_plan(today)
        if shut:
            log('今天休市'); set_output('updated', 'false'); return
        if later:
            log('本週之後還有交易日：', [d.isoformat() for d in later]); set_output('updated', 'false'); return
        log('今天是本週最後一個交易日，開始更新')

    # 1) 月資料：今年和去年用 FMSRFK 重抓，缺的月份（含當月）用日資料算
    rows = {r['ym']: r for r in load_csv('fmsrfk.csv')}
    cur_ym = today.strftime('%Y-%m')
    for y in (today.year - 1, today.year):
        for ym, (h, l, a) in fmsrfk(y).items():
            if ym == SPLIT_MONTH or ym == cur_ym: continue
            rows[ym] = dict(ym=ym, high=fmt(h), low=fmt(l), avg=fmt(a))
    # 去年 12 月起到這個月，FMSRFK 還沒有的月份用 STOCK_DAY
    y, m = today.year - 1, 12; last_day = None
    while (y, m) <= (today.year, today.month):
        ym = f'{y}-{m:02d}'
        need = ym == cur_ym or ym not in rows
        if need:
            days = stock_day(y, m)
            if days:
                h, l, a = month_from_days(days)
                rows[ym] = dict(ym=ym, high=fmt(h), low=fmt(l), avg=fmt(a))
                last_day = days[-1]
                log(f'  {ym} 日資料 {len(days)} 天：高 {h} 低 {l} 均 {a}')
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    if last_day is None:
        raise RuntimeError('抓不到本月日資料')
    if not force and last_day['date'] != today:
        raise RuntimeError(f'證交所日資料還沒有今天（最新 {last_day["date"]}），稍後補跑')
    # 月份不能有洞
    ks = sorted(rows); y, m = map(int, ks[0].split('-'))
    for k in ks:
        assert k == f'{y}-{m:02d}', f'月資料缺 {y}-{m:02d}'
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    write_csv('fmsrfk.csv', [rows[k] for k in ks], ['ym', 'high', 'low', 'avg'])

    # 2) 配息：今年和去年
    divs = load_csv('div.csv'); have = {r['exdate'] for r in divs}
    for yy in (today.year - 1, today.year):
        for d, v in dividends(yy):
            if d not in have:
                divs.append(dict(exdate=d, amount_per_unit_raw=fmt(v),
                                 note='post-split' if d >= SPLIT_DATE else 'pre-split'))
                have.add(d); log(f'  新增配息 {d} {v}')
    divs.sort(key=lambda r: r['exdate'])
    write_csv('div.csv', divs, ['exdate', 'amount_per_unit_raw', 'note'])

    # 3) 期末收盤
    meta = dict(last_date=last_day['date'].isoformat(), last_close=last_day['close'])
    json.dump(meta, open(os.path.join(D, 'meta.json'), 'w'), ensure_ascii=False)
    log('最新收盤', meta)
    set_output('updated', 'true')


if __name__ == '__main__':
    main()
