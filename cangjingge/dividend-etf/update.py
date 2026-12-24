"""每週更新：向證交所重抓 0056、00713、00878、00919 的月資料、當月日資料、配息，
以及算「填息天數」要用的每日收盤（五檔都抓，含 0050），寫回 data/。

0050 的月資料和配息不在這裡抓：直接用 ../0050/data/（藏經閣 0050 頁每週更新、已核對過），
兩頁的 0050 數字才會一樣。

用法：
  python update.py            只在「本週最後一個交易日」收盤後更新（其他日子什麼都不做）
  python update.py --force    不管今天是不是本週最後交易日，都抓到最新收盤
  python update.py --check    全歷史核對：重抓每年月資料、全部配息、抽 5 個月日資料，和 data/ 逐筆比對（不改檔）
結束碼：0 成功或今天不用更新；1 失敗。GITHUB_OUTPUT 會寫 updated=true/false。
"""
import csv, datetime as dt, json, os, random, re, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, 'data')
D0050 = os.path.join(HERE, '..', '0050', 'data')
TW = dt.timezone(dt.timedelta(hours=8))
ETFS = ['0056', '00713', '00878', '00919']
ALL = ['0050'] + ETFS
LIST = {'0050': '2003-06', '0056': '2007-12', '00713': '2017-09', '00878': '2020-07', '00919': '2022-10'}
SPLIT_DATE = '2025-06-18'   # 0050 一拆四
DAILY_FROM = '2010-01'       # 證交所「個股日成交資訊」從 2010 年 1 月起才有


def log(*a): print(*a, flush=True)


def get(path, params, tries=4):
    url = 'https://www.twse.com.tw' + path + '?' + '&'.join(f'{k}={v}' for k, v in params.items())
    for k in range(tries):
        time.sleep(3)
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.twse.com.tw/zh/index.html'})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read().decode('utf-8'))
        except Exception as e:
            log('  重試', path, params, repr(e)[:120])
            time.sleep(5 + 5 * k)
    raise RuntimeError(f'證交所連不上：{url}')


def num(s): return float(str(s).replace(',', ''))


def roc_date(s):
    s = str(s).strip()
    m = re.match(r'^(\d{2,3})\D+(\d{1,2})\D+(\d{1,2})', s)
    if m and int(m.group(1)) < 1000:
        return dt.date(int(m.group(1)) + 1911, int(m.group(2)), int(m.group(3)))
    m = re.match(r'^(\d{4})\D?(\d{2})\D?(\d{2})', s)
    if m: return dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    raise ValueError(s)


def fmsrfk(code, year):
    j = get('/rwd/zh/afterTrading/FMSRFK', dict(date=f'{year}0101', stockNo=code, response='json'))
    out = {}
    if j.get('stat', '').upper() != 'OK': return out
    f = j['fields']
    ih = next(i for i, x in enumerate(f) if '最高' in x); il = next(i for i, x in enumerate(f) if '最低' in x)
    ia = next(i for i, x in enumerate(f) if '平均' in x); im = next(i for i, x in enumerate(f) if '月' in x)
    for r in j['data']:
        out[f'{year}-{int(r[im]):02d}'] = (num(r[ih]), num(r[il]), num(r[ia]))
    return out


DAYCACHE = {}


def stock_day(code, y, m):
    k = (code, y, m)
    if k in DAYCACHE: return DAYCACHE[k]
    j = get('/rwd/zh/afterTrading/STOCK_DAY', dict(date=f'{y}{m:02d}01', stockNo=code, response='json'))
    rows = []
    if j.get('stat', '').upper() == 'OK':
        f = j['fields']
        ix = {n: next(i for i, x in enumerate(f) if n in x) for n in ('日期', '成交股數', '成交金額', '最高', '最低', '收盤')}
        for r in j['data']:
            try:
                rows.append(dict(date=roc_date(r[ix['日期']]), vol=num(r[ix['成交股數']]), amt=num(r[ix['成交金額']]),
                                 high=num(r[ix['最高']]), low=num(r[ix['最低']]), close=num(r[ix['收盤']])))
            except ValueError:
                pass  # 停牌日是 '--'
    DAYCACHE[k] = rows
    return rows


def month_from_days(rows):
    return (max(r['high'] for r in rows), min(r['low'] for r in rows),
            round(sum(r['amt'] for r in rows) / sum(r['vol'] for r in rows), 2))


def dividends(year):
    """證交所除權除息計算結果表，回傳 {代號: [(除息日, 每單位現金股利)]}（只取五檔）。"""
    j = get('/rwd/zh/exRight/TWT49U', dict(startDate=f'{year}0101', endDate=f'{year}1231', response='json'))
    out = {c: [] for c in ALL}
    if j.get('stat', '').upper() != 'OK': return out
    f = j['fields']
    ic = next(i for i, x in enumerate(f) if '代號' in x); idt = next(i for i, x in enumerate(f) if '日期' in x)
    iv = next(i for i, x in enumerate(f) if '權值' in x and '息值' in x)
    it = next((i for i, x in enumerate(f) if x.strip() == '權/息'), None)
    for r in j['data']:
        c = str(r[ic]).strip()
        if c not in out: continue
        if it is not None and '息' not in str(r[it]): continue
        out[c].append((roc_date(r[idt]).isoformat(), num(r[iv])))
    return out


def holidays(year):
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


def week_plan(today):
    rest = [today + dt.timedelta(days=k) for k in range(1, 5 - today.weekday())]
    closed = holidays(today.year) or set()
    if any(d.year != today.year for d in rest):
        closed |= holidays(today.year + 1) or set()
    return today in closed, [d for d in rest if d not in closed]


def load_csv(path):
    return list(csv.DictReader(open(path, encoding='utf-8')))


def write_csv(path, rows, fields):
    with open(path, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator='\n'); w.writeheader(); w.writerows(rows)


def f2(x): return f'{x:.2f}'


def fmt(x): return ('%.4f' % x).rstrip('0').rstrip('.')


def set_output(k, v):
    p = os.environ.get('GITHUB_OUTPUT')
    if p: open(p, 'a').write(f'{k}={v}\n')


def ym_add(ym, k=1):
    y, m = map(int, ym.split('-')); m += k
    while m > 12: y += 1; m -= 12
    while m < 1: y -= 1; m += 12
    return f'{y}-{m:02d}'


def month_end(ym):
    return (dt.date(*map(int, ym_add(ym).split('-')), 1) - dt.timedelta(days=1)).isoformat()


# ---------- 每日收盤快取（填息用） ----------
CLOSES = os.path.join(D, 'daily', 'closes.csv')
FETCHED = os.path.join(D, 'daily', 'fetched.json')


def div_dates(code):
    if code == '0050':
        return [r['exdate'] for r in load_csv(os.path.join(D0050, 'div.csv'))]
    return [r['exdate'] for r in load_csv(os.path.join(D, f'div_{code}.csv'))]


def adj(code, date, p):
    return p / 4 if code == '0050' and date < SPLIT_DATE else p


def ensure_daily(today):
    """每次除息：從除息前一個交易日到填息日（或到今天）的每日收盤，沒抓過或不完整的月份就抓。"""
    os.makedirs(os.path.dirname(CLOSES), exist_ok=True)
    have = {}
    if os.path.exists(CLOSES):
        for r in load_csv(CLOSES): have.setdefault(r['code'], {})[r['date']] = float(r['close'])
    fetched = json.load(open(FETCHED)) if os.path.exists(FETCHED) else {}
    cur = today.strftime('%Y-%m'); n_req = 0

    def complete(code, ym):
        f = fetched.get(code, {}).get(ym)
        return f is not None and f > month_end(ym)

    def fetch(code, ym):
        nonlocal n_req
        y, m = map(int, ym.split('-'))
        rows = stock_day(code, y, m); n_req += 1
        for r in rows: have.setdefault(code, {})[r['date'].isoformat()] = r['close']
        fetched.setdefault(code, {})[ym] = today.isoformat()

    def ensure(code, ym):
        if ym < LIST[code] or complete(code, ym): return
        if ym == cur and fetched.get(code, {}).get(ym) == today.isoformat(): return
        fetch(code, ym)

    for code in ALL:
        # 本月、上月一定確認一次（月底最後幾天也要收進來）
        for ym in (ym_add(cur, -1), cur):
            if ym == cur and ym >= LIST[code]: fetch(code, ym)
            else: ensure(code, ym)
        for ex in div_dates(code):
            if ex[:7] <= DAILY_FROM: continue  # 2010/1 以前沒有每日資料（2010/1 除息也缺除息前一天）
            ym = ex[:7]
            while ym <= cur:
                ensure(code, ym)
                ser = sorted(have.get(code, {}).items())
                if ym == ex[:7] and not any(d < ex for d, _ in ser):
                    ensure(code, ym_add(ym, -1)); ser = sorted(have.get(code, {}).items())
                pre = [(d, p) for d, p in ser if d < ex]
                if pre and any(adj(code, d, p) >= adj(code, *pre[-1]) for d, p in ser if d >= ex): break
                ym = ym_add(ym)
    rows = [dict(code=c, date=d, close=fmt(p)) for c in ALL for d, p in sorted(have.get(c, {}).items())]
    write_csv(CLOSES, rows, ['code', 'date', 'close'])
    json.dump(fetched, open(FETCHED, 'w'), ensure_ascii=False, indent=0, sort_keys=True)
    log(f'每日收盤：本次抓 {n_req} 個月，共 {len(rows)} 筆')


# ---------- 核對 ----------
def check_all(today):
    bad = []; n = 0; rnd = random.Random(today.isoformat())
    cur = today.strftime('%Y-%m')
    meta = json.load(open(os.path.join(D, 'meta.json')))
    for c in ETFS:
        px = {r['ym']: r for r in load_csv(os.path.join(D, f'fmsrfk_{c}.csv'))}
        got_all = {}
        for y in range(int(LIST[c][:4]), today.year + 1): got_all.update(fmsrfk(c, y))
        for ym, (h, l, a) in sorted(got_all.items()):
            if ym == cur: continue  # 當月以日資料為準
            n += 1
            if ym not in px: bad.append(f'{c} {ym} 證交所有、檔案沒有'); continue
            r = px[ym]
            for name, x, want in (('最高', h, r['high']), ('最低', l, r['low']), ('均價', a, r['avg'])):
                if abs(x - float(want)) > 1e-9: bad.append(f'{c} {ym} {name} 證交所 {x} ≠ 檔案 {want}')
        for ym in sorted(set(px) - set(got_all) - {cur}): bad.append(f'{c} {ym} 檔案有、證交所查不到')
        sample = rnd.sample(sorted(k for k in got_all if k != cur and k in px), 5)
        log(f'{c} 抽查 5 個月（證交所 / 檔案 高・低・均）：' + '；'.join(
            f"{k} {'/'.join(f2(v) for v in got_all[k])} ｜ {px[k]['high']}/{px[k]['low']}/{px[k]['avg']}" for k in sample))
        days = stock_day(c, today.year, today.month)
        if days and cur in px:
            hh, ll, aa = month_from_days(days); r = px[cur]; n += 1
            if hh != float(r['high']) or ll != float(r['low']) or abs(aa - float(r['avg'])) > 1e-9:
                bad.append(f'{c} {cur} 當月 證交所 {hh}/{ll}/{aa} ≠ 檔案 {r["high"]}/{r["low"]}/{r["avg"]}')
            last = days[-1]
            if last['date'].isoformat() == meta['last_date'] and abs(last['close'] - meta['close'][c]) > 1e-9:
                bad.append(f'{c} 收盤價 證交所 {last["close"]} ≠ 檔案 {meta["close"][c]}')
    seen = {c: {} for c in ETFS}
    for y in range(2007, today.year + 1):
        for c, lst in dividends(y).items():
            if c in seen:
                for d, v in lst: seen[c][d] = v
    for c in ETFS:
        have = {r['exdate']: float(r['amount']) for r in load_csv(os.path.join(D, f'div_{c}.csv'))}
        for d, v in sorted(seen[c].items()):
            n += 1
            if d not in have: bad.append(f'配息 {c} {d} {v} 證交所有、檔案沒有')
            elif abs(have[d] - v) > 1e-9: bad.append(f'配息 {c} {d} 證交所 {v} ≠ 檔案 {have[d]}')
        for d in sorted(set(have) - set(seen[c])): bad.append(f'配息 {c} {d} 檔案有、證交所查不到')
        sample = rnd.sample(sorted(seen[c]), min(5, len(seen[c])))
        log(f'{c} 抽查 5 筆配息（證交所 / 檔案）：' + '；'.join(f'{d} {seen[c][d]} ｜ {have.get(d)}' for d in sample))
    # 每日收盤快取：每檔隨機抽 5 個已抓的完整月份重抓比對
    have = {}
    for r in load_csv(CLOSES): have.setdefault(r['code'], {})[r['date']] = float(r['close'])
    for c in ALL:
        months = sorted({d[:7] for d in have.get(c, {})} - {cur})
        for ym in rnd.sample(months, min(5, len(months))):
            y, m = map(int, ym.split('-'))
            for r in stock_day(c, y, m):
                n += 1; d = r['date'].isoformat()
                if d not in have[c]: bad.append(f'日收盤 {c} {d} 證交所有、快取沒有')
                elif abs(have[c][d] - r['close']) > 1e-9: bad.append(f'日收盤 {c} {d} 證交所 {r["close"]} ≠ 快取 {have[c][d]}')
    log(f'全歷史核對：比對 {n} 筆，不一致 {len(bad)} 筆')
    for b in bad: log('  ' + b)
    return not bad


def main():
    today = dt.datetime.now(TW).date()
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

    cur = today.strftime('%Y-%m'); last = {}
    for c in ETFS:
        p = os.path.join(D, f'fmsrfk_{c}.csv')
        rows = {r['ym']: r for r in load_csv(p)}
        for y in (today.year - 1, today.year):
            for ym, (h, l, a) in fmsrfk(c, y).items():
                if ym != cur: rows[ym] = dict(ym=ym, high=f2(h), low=f2(l), avg=f2(a))
        ym = f'{today.year - 1}-12'
        while ym <= cur:
            if ym == cur or ym not in rows:
                days = stock_day(c, *map(int, ym.split('-')))
                if days:
                    h, l, a = month_from_days(days)
                    rows[ym] = dict(ym=ym, high=f2(h), low=f2(l), avg=f2(a)); last[c] = days[-1]
                    log(f'  {c} {ym} 日資料 {len(days)} 天：高 {h} 低 {l} 均 {a}')
            ym = ym_add(ym)
        if c not in last: raise RuntimeError(f'{c} 抓不到本月日資料')
        if not force and last[c]['date'] != today:
            raise RuntimeError(f'{c} 證交所日資料還沒有今天（最新 {last[c]["date"]}），稍後補跑')
        ks = sorted(rows); ym = ks[0]
        for k in ks:
            assert k == ym, f'{c} 月資料缺 {ym}'
            ym = ym_add(ym)
        write_csv(p, [rows[k] for k in ks], ['ym', 'high', 'low', 'avg'])
    if len({v['date'] for v in last.values()}) != 1:
        raise RuntimeError(f'四檔最新交易日不一致：{ {c: str(v["date"]) for c, v in last.items()} }')
    # 配息：今年和去年
    got = {c: [] for c in ETFS}
    for yy in (today.year - 1, today.year):
        for c, lst in dividends(yy).items():
            if c in got: got[c] += lst
    for c in ETFS:
        p = os.path.join(D, f'div_{c}.csv')
        divs = load_csv(p); have = {r['exdate'] for r in divs}
        for d, v in got[c]:
            if d not in have:
                divs.append(dict(exdate=d, amount=fmt(v))); have.add(d); log(f'  新增配息 {c} {d} {v}')
        divs.sort(key=lambda r: r['exdate'])
        write_csv(p, divs, ['exdate', 'amount'])
    # 0050 用 0050 頁的資料，日期要一致
    m0 = json.load(open(os.path.join(D0050, 'meta.json')))
    d = next(iter(last.values()))['date'].isoformat()
    if m0['last_date'] != d:
        raise RuntimeError(f'0050 頁資料到 {m0["last_date"]}，配息 ETF 到 {d}，不一致（0050 頁可能還沒更新）')
    ensure_daily(today)
    meta = dict(last_date=d, close={'0050': m0['last_close'], **{c: last[c]['close'] for c in ETFS}})
    json.dump(meta, open(os.path.join(D, 'meta.json'), 'w'), ensure_ascii=False)
    log('最新收盤', meta)
    set_output('updated', 'true')


if __name__ == '__main__':
    main()
