"""彈指神通・庫存損益：公開參考資料（給網頁直接讀，不含任何個人持股）
輸出 quote/pf-ref.json：
  ds   最近交易日（收盤資料日）YYYYMMDD
  ye   去年最後一個交易日
  k    各參考點離 ds 幾個交易日，例 {"0":"20261204","1":...}
  px   {代號: {參考點: 收盤價}}，參考點 = 0,1,4,5,19,20,62,63,249,250,"ye"
  nm   {代號: 名稱}（貼上匯入時用名稱找代號）
  ex   {代號: [[除權息日YYYYMMDD, 每股現金股利, 每千股配股, 狀態]]}  今年（含已預告未除息，狀態 "pre"）
  eps  {代號: 今年預估 EPS}（料敵機先 tw-stock-data stocks.json 的 eps.forecast，算「外部ROE」用）
  epsy 預估 EPS 的年度；epsd 料敵機先資料日 {price, monthly_revenue, quarterly}
資料：證交所 MI_INDEX(ALLBUT0999)、FMTQIK、TWT49U＋TWT49UDetail、TWT48U；
      櫃買 dailyQuotes、exDailyQ_result（舊版 API）、openapi tpex_exright_prepost
失敗不覆蓋舊檔；每次寫 quote/pf-ref.log
"""
import json, time, datetime, urllib.request, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'quote/pf-ref.json'
TZ = datetime.timezone(datetime.timedelta(hours=8))
LOG = []
OFFS = [0, 1, 4, 5, 19, 20, 62, 63, 249, 250]
CODE_RE = re.compile(r'^(\d{4}|00\d{2,4}[A-Z]?)$')


def log(*a):
    s = ' '.join(str(x) for x in a); LOG.append(s); print(s, flush=True)


def get(url, ref, want_ok=True, tries=4):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Referer': ref})
            with urllib.request.urlopen(req, timeout=40) as r:
                j = json.loads(r.read().decode('utf-8'))
            if not want_ok or str(j.get('stat', 'ok')).lower() == 'ok':
                return j
            return None  # 查無資料（例如假日），不用重試
        except Exception as e:
            log('  err:', url[-90:], repr(e)[:120])
        time.sleep(4)
    return None


def tw(path):
    time.sleep(2)
    return get('https://www.twse.com.tw' + path, 'https://www.twse.com.tw/zh/index.html')


def tp(path, want_ok=False):
    time.sleep(1)
    return get('https://www.tpex.org.tw' + path, 'https://www.tpex.org.tw/zh-tw/index.html', want_ok)


def num(s):
    try:
        v = float(str(s).replace(',', '').strip())
        return v if v > 0 else None
    except Exception:
        return None


def roc(s):
    """115年01月06日 / 115/01/06 / 1151201 → 20260106"""
    d = re.findall(r'\d+', str(s))
    if len(d) == 1 and len(d[0]) == 7:
        d = [d[0][:3], d[0][3:5], d[0][5:]]
    return '%04d%02d%02d' % (int(d[0]) + 1911, int(d[1]), int(d[2]))


def trading_days(now):
    days = []
    y, m = now.year - 1, now.month - 1
    if m == 0: y, m = y - 1, 12
    for _ in range(15):
        j = tw(f'/rwd/zh/afterTrading/FMTQIK?date={y}{m:02d}01&response=json')
        if j: days += [roc(r[0]) for r in j.get('data', [])]
        m += 1
        if m == 13: y, m = y + 1, 1
        if (y, m) > (now.year, now.month): break
    return sorted(set(days))


def closes(d):
    out, nm = {}, {}
    j = tw(f'/rwd/zh/afterTrading/MI_INDEX?date={d}&type=ALLBUT0999&response=json')
    t = next((x for x in (j or {}).get('tables', []) if x.get('fields') and '收盤價' in x['fields'] and len(x.get('data', [])) > 300), None)
    if not t: raise SystemExit(f'MI_INDEX {d} 抓不到')
    iC, iN, iP = t['fields'].index('證券代號'), t['fields'].index('證券名稱'), t['fields'].index('收盤價')
    for r in t['data']:
        c = str(r[iC]).strip()
        if CODE_RE.match(c):
            nm[c] = str(r[iN]).strip()
            p = num(r[iP])
            if p: out[c] = p
    dd = f'{d[:4]}/{d[4:6]}/{d[6:]}'
    k = tp(f'/www/zh-tw/afterTrading/dailyQuotes?date={dd}&type=AL&response=json')
    t = (k or {}).get('tables', [None])[0]
    if not t or not t.get('data'): raise SystemExit(f'櫃買 dailyQuotes {d} 抓不到')
    f = t['fields']; iC, iN, iP = f.index('代號'), f.index('名稱'), f.index('收盤')
    for r in t['data']:
        c = str(r[iC]).strip()
        if CODE_RE.match(c) and c not in out:
            nm[c] = str(r[iN]).strip()
            p = num(r[iP])
            if p: out[c] = p
    log('closes', d, len(out))
    return out, nm


def ex_events(now, old):
    """今年除權息：{code: {date: [cash, stockPer1000, state]}}"""
    y = now.year
    ev = {}
    cache = {}  # 沿用上次抓過的明細（code+date → [cash, stk]）
    for c, rows in (old.get('ex') or {}).items():
        for r in rows:
            if r[3] == 'done': cache[c + r[0]] = r[1:3]

    def put(c, d, cash, stk, st):
        ev.setdefault(c, {})[d] = [round(cash or 0, 4), round(stk or 0, 4), st]

    # 上市：已除權息
    j = tw(f'/rwd/zh/exRight/TWT49U?startDate={y}0101&endDate={now:%Y%m%d}&response=json')
    if j is None: raise SystemExit('TWT49U 抓不到')
    f = j['fields']; iD, iC, iV, iT, iX = f.index('資料日期'), f.index('股票代號'), f.index('權值+息值'), f.index('權/息'), f.index('詳細資料')
    need = 0
    for r in j.get('data', []):
        c, d, t = str(r[iC]).strip(), roc(r[iD]), str(r[iT]).strip()
        if not CODE_RE.match(c): continue
        if t == '息':
            put(c, d, num(r[iV]), 0, 'done'); continue
        if c + d in cache:
            put(c, d, *cache[c + d], 'done'); continue
        x = tw(f'/rwd/zh/exRight/TWT49UDetail?STK_NO={c}&T1={str(r[iX]).split(",")[1]}&response=json'); need += 1
        if not x or not x.get('data'):
            log('  明細抓不到', c, d); continue
        xf, xr = x['fields'], x['data'][0]
        cash = num(re.sub(r'[^\d.,]', '', xr[next(i for i, n in enumerate(xf) if '現金股利' in n)]))
        stk = num(re.sub(r'[^\d.,]', '', xr[next(i for i, n in enumerate(xf) if '無償配股' in n)]))
        put(c, d, cash, stk, 'done')
    log('TWT49U rows', len(j.get('data', [])), 'detail fetched', need)

    # 上市：預告（未除息）
    j = tw('/rwd/zh/exRight/TWT48U?response=json')
    if j:
        f = j['fields']; iD, iC, iS, iV = f.index('除權除息日期'), f.index('股票代號'), f.index('無償配股率'), f.index('現金股利')
        for r in j.get('data', []):
            c, d = str(r[iC]).strip(), roc(r[iD])
            if not CODE_RE.match(c) or d[:4] != str(y) or d in ev.get(c, {}): continue
            put(c, d, num(r[iV]), (num(r[iS]) or 0) * 1000, 'pre')

    # 上櫃：已除權息（舊版 API，民國日期）
    k = tp(f'/web/stock/exright/dailyquo/exDailyQ_result.php?l=zh-tw&d={y - 1911}/01/01&ed={y - 1911}/{now:%m/%d}')
    t = (k or {}).get('tables', [None])[0]
    if t is None: raise SystemExit('櫃買除權息抓不到')
    f = t['fields']; iD, iC, iV, iS = f.index('除權息日期'), f.index('代號'), f.index('現金股利'), f.index('每仟股無償配股')
    for r in t.get('data', []):
        c = str(r[iC]).strip()
        if CODE_RE.match(c): put(c, roc(r[iD]), num(r[iV]), num(r[iS]), 'done')
    log('TPEx ex rows', len(t.get('data', [])))

    # 上櫃：預告
    try:
        req = urllib.request.Request('https://www.tpex.org.tw/openapi/v1/tpex_exright_prepost', headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=40) as r:
            for x in json.loads(r.read().decode('utf-8')):
                c, d = str(x.get('SecuritiesCompanyCode', '')).strip(), roc(x.get('ExRrightsExDividendDate', '0000000'))
                if not CODE_RE.match(c) or d[:4] != str(y) or d in ev.get(c, {}): continue
                put(c, d, num(x.get('CashDividend')), (num(x.get('StockDividendRatio')) or 0) * 1000, 'pre')
    except Exception as e:
        log('  prepost err', repr(e)[:120])

    return {c: [[d] + v for d, v in sorted(m.items())] for c, m in ev.items()}


EPS_URL = 'https://raw.githubusercontent.com/cayman-ai/tw-stock-data/main/data/site/stocks.json'


def est_eps(old):
    """料敵機先的今年預估 EPS；抓不到就沿用舊的"""
    try:
        req = urllib.request.Request(EPS_URL, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=60) as r:
            d = json.loads(r.read().decode('utf-8'))
        eps = {}
        for x in d.get('stocks', []):
            f = (x.get('eps') or {}).get('forecast') if not x.get('error') else None
            if x.get('code') and isinstance(f, (int, float)):
                eps[x['code']] = round(f, 2)
        if len(eps) < 500: raise ValueError(f'預估 EPS 只有 {len(eps)} 檔')
        log('eps', len(eps), d.get('target_year'), d.get('sources_date'))
        return eps, d.get('target_year'), d.get('sources_date')
    except Exception as e:
        log('  eps err', repr(e)[:120])
        return old.get('eps') or {}, old.get('epsy'), old.get('epsd')


def main():
    now = datetime.datetime.now(TZ)
    old = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    days = trading_days(now)
    today = now.strftime('%Y%m%d')
    # 今天 15:00 前，今天的收盤資料可能還沒出，先用前一個交易日
    if days and days[-1] == today and now.hour < 15: days = days[:-1]
    if len(days) < 260: raise SystemExit(f'交易日只有 {len(days)} 天')
    ds = days[-1]
    ye = max(d for d in days if d < f'{now.year}0101')
    refs = {str(k): days[-1 - k] for k in OFFS}
    refs['ye'] = ye
    # 已抓過的日期（收盤不會變）直接沿用
    oldk = old.get('k') or {}
    oldpx = old.get('px') or {}
    px, nm = {}, dict(old.get('nm') or {})
    got = {}
    for key, d in refs.items():
        if d not in got:
            prev_key = next((kk for kk, dd in oldk.items() if dd == d), None)
            if prev_key is not None and key != '0':
                got[d] = {c: v[prev_key] for c, v in oldpx.items() if prev_key in v}
                log('reuse', d, len(got[d]))
            else:
                got[d], n2 = closes(d)
                nm.update(n2)
        for c, p in got[d].items():
            px.setdefault(c, {})[key] = p
    ex = ex_events(now, old)
    eps, epsy, epsd = est_eps(old)
    out = {'stamp': now.strftime('%Y%m%d %H:%M'), 'ds': ds, 'ye': ye, 'k': refs,
           'source': '證交所 MI_INDEX、TWT49U、TWT48U；櫃買中心 每日收盤行情、除權除息計算結果表、除權除息預告表',
           'px': px, 'nm': nm, 'ex': ex, 'eps': eps, 'epsy': epsy, 'epsd': epsd}
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    log('OK', ds, 'codes', len(px), 'ex', len(ex))


try:
    main(); ok = True
except BaseException as e:
    log('FAILED', repr(e)); ok = False
(ROOT / 'quote/pf-ref.log').write_text(datetime.datetime.now(TZ).isoformat(timespec='seconds') + (' OK' if ok else ' FAILED') + '\n' + '\n'.join(LOG[-60:]) + '\n', encoding='utf-8')
