"""每週抓證交所、櫃買中心官方資料，補上這個月和上個月的月底收盤、今年的除權息，再重做 data.js。
來源（全部官方）：
  證交所 FMTQIK（交易日）、MI_INDEX（每日收盤）、TWT49U（除權息計算結果）
  櫃買中心 dailyQuotes（每日收盤）、exDailyQ_result（除權息計算結果）
抓不到或資料怪就讓這次失敗（不改檔），由 workflow 開 issue 通知。
分割、減資不會自動抓：build.py 看到異常月報酬會停下來，要人工補進 data/splits.csv。
"""
import csv, datetime as dt, json, os, sys, time, urllib.request

D = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, D)
import build  # noqa: E402

TWSE = ['0050', '0056', '00713', '00646', '00662', '00635U']
TPEX = ['00679B', '00687B', '00720B']
TZ = dt.timezone(dt.timedelta(hours=8))


def log(*a): print(*a, flush=True)


def get(url, ref, tries=4):
    for k in range(tries):
        time.sleep(2)
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Referer': ref})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read().decode('utf-8'))
        except Exception as e:
            log('  err:', url[-90:], repr(e)[:120])
            time.sleep(5 + 5 * k)
    return None


def tw(path): return get('https://www.twse.com.tw' + path, 'https://www.twse.com.tw/zh/index.html')
def tp(path): return get('https://www.tpex.org.tw' + path, 'https://www.tpex.org.tw/zh-tw/index.html')
def num(s):
    s = str(s).replace(',', '').strip()
    try: return float(s)
    except ValueError: return None


def roc(s):
    s = str(s).strip()
    if '年' in s:
        y, rest = s.split('年'); m, rest = rest.split('月'); d = rest.replace('日', '')
    else:
        y, m, d = s.split('/')
    return f'{int(y) + 1911:04d}{int(m):02d}{int(d):02d}'


def col(fields, *keys):
    for i, f in enumerate(fields):
        for k in keys:
            if k in str(f): return i
    return None


def trading_days(y, m):
    j = tw(f'/rwd/zh/afterTrading/FMTQIK?date={y}{m:02d}01&response=json')
    if j is None: raise RuntimeError(f'FMTQIK {y}-{m:02d} 抓不到')
    return sorted(roc(r[0]) for r in j.get('data', []) or [])


def closes(d):
    out = {}
    j = tw(f'/rwd/zh/afterTrading/MI_INDEX?date={d}&type=ALLBUT0999&response=json')
    t = next((x for x in (j or {}).get('tables', []) if x.get('fields') and '收盤價' in x['fields'] and len(x.get('data', [])) > 300), None)
    if not t: raise RuntimeError(f'MI_INDEX {d} 抓不到個股表')
    iC, iP = t['fields'].index('證券代號'), t['fields'].index('收盤價')
    for r in t['data']:
        c = str(r[iC]).strip()
        if c in TWSE and num(r[iP]): out[c] = num(r[iP])
    k = tp(f'/www/zh-tw/afterTrading/dailyQuotes?date={d[:4]}/{d[4:6]}/{d[6:]}&type=AL&response=json')
    t = (k or {}).get('tables', [None])[0]
    if not t or not t.get('data'): raise RuntimeError(f'櫃買 dailyQuotes {d} 抓不到')
    f = t['fields']; iC, iP = f.index('代號'), f.index('收盤')
    for r in t['data']:
        c = str(r[iC]).strip()
        if c in TPEX and num(r[iP]): out[c] = num(r[iP])
    miss = [c for c in TWSE + TPEX if c not in out]
    if miss: raise RuntimeError(f'{d} 缺收盤：{miss}')
    return out


def dividends(y, today):
    out = []
    a, b = f'{y}0101', min(today, f'{y}1231')
    j = tw(f'/rwd/zh/exRight/TWT49U?startDate={a}&endDate={b}&response=json')
    if j is None: raise RuntimeError('TWT49U 抓不到')
    f = j.get('fields', []); iD, iC, iB, iR = col(f, '資料日期'), col(f, '股票代號'), col(f, '除權息前收盤價'), col(f, '除權息參考價')
    if j.get('data') and None in (iD, iC, iB, iR): raise RuntimeError('TWT49U 欄位變了：' + ','.join(f))
    for r in j.get('data', []) or []:
        c = str(r[iC]).strip()
        if c in TWSE and num(r[iB]) and num(r[iR]): out.append((roc(r[iD]), c, num(r[iB]), num(r[iR])))
    k = tp(f'/web/stock/exright/dailyquo/exDailyQ_result.php?l=zh-tw&d={y - 1911}/01/01&ed={int(b[:4]) - 1911}/{b[4:6]}/{b[6:]}')
    t = (k or {}).get('tables', [None])[0]
    if t is None: raise RuntimeError('櫃買除權息抓不到')
    f = t.get('fields', []); iD, iC, iB, iR = col(f, '除權息日期'), col(f, '代號'), col(f, '前收盤', '除權息前收盤價'), col(f, '參考價', '除權息參考價')
    if t.get('data') and None in (iD, iC, iB, iR): raise RuntimeError('櫃買除權息欄位變了：' + ','.join(f))
    for r in t.get('data', []) or []:
        c = str(r[iC]).strip()
        if c in TPEX and num(r[iB]) and num(r[iR]): out.append((roc(r[iD]), c, num(r[iB]), num(r[iR])))
    return out


def fmt(x): return f'{x:.4f}'.rstrip('0').rstrip('.')


def set_output(k, v):
    p = os.environ.get('GITHUB_OUTPUT')
    if p: open(p, 'a').write(f'{k}={v}\n')


def main():
    now = dt.datetime.now(TZ); today = now.strftime('%Y%m%d')
    P = os.path.join(D, 'data/prices.csv'); V = os.path.join(D, 'data/dividends.csv')
    prices = list(csv.DictReader(open(P, encoding='utf-8')))
    divs = list(csv.DictReader(open(V, encoding='utf-8')))
    old_p, old_v = open(P, encoding='utf-8').read(), open(V, encoding='utf-8').read()

    py, pm = (now.year, now.month - 1) if now.month > 1 else (now.year - 1, 12)
    for y, m in [(py, pm), (now.year, now.month)]:
        days = [d for d in trading_days(y, m) if d < today or (d == today and now.hour * 60 + now.minute >= 15 * 60 + 30)]
        if not days: log(f'{y}-{m:02d} 還沒有收盤資料'); continue
        d = days[-1]; mon = f'{y}-{m:02d}'
        cl = closes(d)
        prices = [r for r in prices if not (r['month'] == mon and r['code'] in cl)]
        prices += [{'month': mon, 'date': d, 'code': c, 'close': fmt(v)} for c, v in cl.items()]
        log(mon, d, cl)

    have = {(r['date'], r['code']) for r in divs}
    for y in sorted({py, now.year}):
        for d, c, b, r in dividends(y, today):
            if (d, c) not in have:
                divs.append({'date': d, 'code': c, 'pre': fmt(b), 'ref': fmt(r)}); have.add((d, c)); log('新除權息', d, c, b, r)

    prices.sort(key=lambda r: (r['code'], r['date'])); divs.sort(key=lambda r: (r['code'], r['date']))
    for path, rows, fields in [(P, prices, ['month', 'date', 'code', 'close']), (V, divs, ['date', 'code', 'pre', 'ref'])]:
        with open(path, 'w', newline='', encoding='utf-8') as f:
            w = csv.DictWriter(f, fieldnames=fields); w.writeheader(); w.writerows(rows)
    try:
        build.main()
    except SystemExit:
        open(P, 'w', encoding='utf-8').write(old_p); open(V, 'w', encoding='utf-8').write(old_v)
        raise
    changed = old_p != open(P, encoding='utf-8').read() or old_v != open(V, encoding='utf-8').read()
    set_output('updated', 'true' if changed else 'false')
    log('updated' if changed else '沒有新資料')


if __name__ == '__main__':
    main()
