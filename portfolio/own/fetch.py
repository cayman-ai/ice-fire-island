"""聚寶盆「算自己的組合」：抓全市場（上市＋上櫃）每月月底收盤與除權息、減資、分割事件。
全部官方來源：
  證交所 MI_INDEX（每日收盤，2004 起）、TWT49U（除權除息）、TWTAUU（減資）、TWTB8U（變更面額）、TWTCAU（ETF 分割）
  櫃買中心 dailyQuotes（每日收盤，2007 年 7 月起才有）、bulletin/exDailyQ（除權除息）、bulletin/revivt（減資）、bulletin/etfSplit（ETF 分割）
月底日期沿用聚寶盆 portfolio/data/prices.csv 裡 0050 的月底交易日（不重抓）。
已抓過的日期記在 raw/，下次只補缺的；每次重抓今年和去年的事件。
"""
import csv, gzip, io, json, os, re, sys, time, urllib.request, datetime as dt

D = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(D, 'raw'); os.makedirs(RAW, exist_ok=True)
PF = os.path.join(D, '..', 'data', 'prices.csv')
TZ = dt.timezone(dt.timedelta(hours=8))
CODE = re.compile(r'^(\d{4}|00\d{2,4}[A-Z]?)$')
TW, TP = 'https://www.twse.com.tw', 'https://www.tpex.org.tw'
TPEX_FIRST = '20070701'
FAIL = []


def log(*a): print(*a, flush=True)


def get(url, ref, tries=5):
    for k in range(tries):
        time.sleep(3 + 6 * k)
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Referer': ref})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read().decode('utf-8'))
        except Exception as e:
            log('  err', url[-80:], repr(e)[:100])
    FAIL.append(url); return None


def num(s):
    s = re.sub(r'<[^>]*>', '', str(s)).replace(',', '').strip()
    try: return float(s)
    except ValueError: return None


def ymd(s):
    s = re.sub(r'<[^>]*>', '', str(s)).strip()
    if '年' in s:
        y, r = s.split('年'); m, r = r.split('月'); d = r.replace('日', '')
    elif '/' in s:
        y, m, d = s.split('/')
    elif len(s) == 7:
        y, m, d = s[:3], s[3:5], s[5:]
    else:
        return s if len(s) == 8 else None
    y = int(y); y = y + 1911 if y < 1911 else y
    return f'{y:04d}{int(m):02d}{int(d):02d}'


def col(f, *keys):
    for i, x in enumerate(f):
        if any(k in str(x) for k in keys): return i
    return None


def twse_close(d):
    j = get(f'{TW}/rwd/zh/afterTrading/MI_INDEX?date={d}&type=ALLBUT0999&response=json', TW)
    t = next((x for x in (j or {}).get('tables', []) if x.get('fields') and '收盤價' in x['fields'] and len(x.get('data') or []) > 300), None)
    if not t: return None
    iC, iN, iP = t['fields'].index('證券代號'), t['fields'].index('證券名稱'), t['fields'].index('收盤價')
    return [(str(r[iC]).strip(), str(r[iN]).strip(), num(r[iP])) for r in t['data'] if CODE.match(str(r[iC]).strip())]


def tpex_close(d):
    j = get(f'{TP}/www/zh-tw/afterTrading/dailyQuotes?date={d[:4]}/{d[4:6]}/{d[6:]}&type=AL&response=json', TP)
    if not j or not j.get('tables'): return None
    out = []
    for t in j['tables']:
        f = t.get('fields') or []
        if '代號' not in f or '收盤' not in f: continue
        iC, iN, iP = f.index('代號'), f.index('名稱'), f.index('收盤')
        out += [(str(r[iC]).strip(), str(r[iN]).strip(), num(r[iP])) for r in t.get('data') or [] if CODE.match(str(r[iC]).strip())]
    return out if len(out) > 300 else None


def ev_rows(j, kd, kc, kb, kr, src, table=False):
    if j is None: return None
    ts = j.get('tables') or [] if table else [j]
    out = []
    for t in ts:
        f = t.get('fields') or []; rows = t.get('data') or []
        if not rows: continue
        iD, iC, iB, iR = col(f, *kd), col(f, *kc), col(f, *kb), col(f, *kr)
        if None in (iD, iC, iB, iR): raise RuntimeError(f'{src} 欄位變了：{f}')
        for r in rows:
            c, b, a, d = str(r[iC]).strip(), num(r[iB]), num(r[iR]), ymd(r[iD])
            if CODE.match(c) and b and a and d: out.append((d, c, b / a, src))
    return out


def events(y, today):
    a, b = f'{y}0101', min(today, f'{y}1231'); A, B = f'{y}/01/01', f'{b[:4]}/{b[4:6]}/{b[6:]}'
    ev, ok = [], True
    for src, url, keys, tbl in [
        ('TWT49U', f'{TW}/rwd/zh/exRight/TWT49U?startDate={a}&endDate={b}&response=json', (('資料日期',), ('股票代號',), ('除權息前收盤價',), ('除權息參考價',)), False),
        ('TWTAUU', f'{TW}/rwd/zh/reducation/TWTAUU?startDate={a}&endDate={b}&response=json', (('恢復買賣日期',), ('股票代號',), ('停止買賣前收盤',), ('恢復買賣參考價',)), False),
        ('TWTB8U', f'{TW}/rwd/zh/change/TWTB8U?startDate={a}&endDate={b}&response=json', (('恢復買賣日期',), ('股票代號',), ('停止買賣前收盤',), ('恢復買賣參考價',)), False),
        ('TWTCAU', f'{TW}/rwd/zh/split/TWTCAU?startDate={a}&endDate={b}&response=json', (('恢復買賣日期',), ('ETF代號',), ('停止買賣前收盤',), ('恢復買賣參考價',)), False),
        ('exDailyQ', f'{TP}/www/zh-tw/bulletin/exDailyQ?startDate={A}&endDate={B}&response=json', (('除權息日期',), ('代號',), ('除權息前收盤價',), ('除權息參考價',)), True),
        ('revivt', f'{TP}/www/zh-tw/bulletin/revivt?startDate={A}&endDate={B}&response=json', (('恢復買賣日期',), ('股票代號',), ('最後交易日之收盤',), ('恢復買賣開始日參考',)), True),
        ('etfSplit', f'{TP}/www/zh-tw/bulletin/etfSplit?startDate={A}&endDate={B}&response=json', (('恢復買賣日期',), ('證券代號',), ('分割前ETF淨值',), ('分割後ETF淨值',)), True)]:
        if src in ('exDailyQ', 'revivt', 'etfSplit') and y < 2007: continue
        r = ev_rows(get(url, TP if src[0].islower() else TW), *keys, src, tbl)
        if r is None: ok = False; continue
        ev += r; log(f'  {y} {src} {len(r)} 筆')
    return ev, ok


def main():
    now = dt.datetime.now(TZ); today = now.strftime('%Y%m%d')
    dates = sorted({r['date'] for r in csv.DictReader(open(PF, encoding='utf-8')) if r['code'] == '0050'})
    CP = os.path.join(RAW, 'closes.csv.gz'); EP = os.path.join(RAW, 'events.csv'); NP = os.path.join(RAW, 'names.csv'); SP = os.path.join(RAW, 'state.json')
    closes = {}
    if os.path.exists(CP):
        for r in csv.reader(io.TextIOWrapper(gzip.open(CP), encoding='utf-8')):
            if r[0] != 'date': closes[(r[0], r[1])] = r[2]
    names = {r['code']: (r['name'], r['market'], r['last']) for r in csv.DictReader(open(NP, encoding='utf-8'))} if os.path.exists(NP) else {}
    st = json.load(open(SP)) if os.path.exists(SP) else {'twse': [], 'tpex': [], 'ev_years': []}
    def save():
        with gzip.open(CP, 'wt', encoding='utf-8', newline='') as f:
            w = csv.writer(f); w.writerow(['date', 'code', 'close'])
            for (d, c), p in sorted(closes.items()): w.writerow([d, c, p])
        with open(NP, 'w', newline='', encoding='utf-8') as f:
            w = csv.writer(f); w.writerow(['code', 'name', 'market', 'last'])
            for c in sorted(names): w.writerow([c, *names[c]])
        for k in ('twse', 'tpex', 'ev_years'): st[k].sort()
        json.dump(st, open(SP, 'w'))
    budget = time.time() + float(os.environ.get('BUDGET_MIN', '240')) * 60
    for mk, fn, first in [('twse', twse_close, '00000000'), ('tpex', tpex_close, TPEX_FIRST)]:
        todo = [d for d in dates if d >= first and d not in st[mk]]
        log(mk, '要抓', len(todo), '天')
        for d in todo:
            if time.time() > budget: log('時間到，下次再補'); break
            rows = fn(d)
            if rows is None: log(' ', mk, d, '抓不到'); continue
            for c, n, p in rows:
                if p: closes[(d, c)] = f'{p:g}'
                if c not in names or names[c][2] <= d: names[c] = (n, '上市' if mk == 'twse' else '上櫃', d)
            st[mk].append(d); log(' ', mk, d, len(rows))
            if len(st[mk]) % 20 == 0: save()
    ys = [y for y in range(2004, now.year + 1) if y not in st['ev_years'] or y >= now.year - 1]
    old = []
    if os.path.exists(EP): old = [tuple(r) for r in csv.reader(open(EP, encoding='utf-8'))][1:]
    keep = [r for r in old if int(r[0][:4]) not in ys]; new = []
    for y in ys:
        if time.time() > budget: log('時間到，事件下次再補'); keep += [r for r in old if int(r[0][:4]) == y]; continue
        ev, ok = events(y, today)
        if ok:
            new += [(d, c, f'{x:.6f}', s) for d, c, x, s in ev]
            if y not in st['ev_years']: st['ev_years'].append(y)
        else:
            keep += [r for r in old if int(r[0][:4]) == y]; log(f'  {y} 事件有缺，保留舊的')
    allev = sorted(set(keep) | set(new))
    with open(EP, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(['date', 'code', 'factor', 'src']); w.writerows(allev)
    save()
    log('完成：收盤', len(closes), '筆、事件', len(allev), '筆、代號', len(names), '個；抓不到', len(FAIL), '次')
    for u in FAIL: log('  失敗', u)


if __name__ == '__main__':
    main()
