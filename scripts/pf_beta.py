"""彈指神通・庫存損益：個股 β（公開資料，不含任何個人持股）
輸出 quote/pf-beta.json：
  ds    最近交易日 YYYYMMDD（β 用到這天）
  n     視窗交易日數（目標 250）
  vm    大盤（加權報酬指數）日報酬變異數
  ix    {d: 加權指數收盤（價格指數）}，最近一天，給避險口數換算用
  b     {代號: [β, R², 殘差日變異×1e6, 有效天數]}
  ov    [追蹤海外的 ETF 代號]（時差使 β 偏低，網頁加註）
做法：
  - 每日收盤：證交所 MI_INDEX(ALLBUT0999)、櫃買 dailyQuotes；大盤用 MI_INDEX 的「發行量加權股價報酬指數」
  - 除權息還原：除權息日的報酬 = 收盤 ÷ 除權息參考價（證交所 TWT49U、櫃買 exDailyQ_result）
  - 非 ETF 個股單日報酬超過 ±10.5%（漲跌停之外，多半是減資、分割、面額變更）→ 那天不算
  - 停牌的日子跳過，下一個有價格的日子跟大盤同一段累積報酬比
  - 收盤價快取放在 pf-data 分支（closes.json.gz），不灌進網站 repo；一次最多補 MAX_FETCH 天
  - 驗算：0050 的 β 要在 0.85～1.15，否則不更新 quote/pf-beta.json
"""
import json, time, datetime, urllib.request, pathlib, re, gzip, math, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'quote/pf-beta.json'
CACHE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/pf-data/closes.json.gz')
TZ = datetime.timezone(datetime.timedelta(hours=8))
WIN = 250            # 視窗：最近 250 個報酬
MIN_OBS = 60         # 少於 60 個報酬不算 β
MIN_PUBLISH = 120    # 快取累積到 120 天才開始發布
MAX_FETCH = 130      # 每次最多補幾天（避免被證交所擋）
LIMIT = 0.105
CODE_RE = re.compile(r'^(\d{4}|00\d{2,4}[A-Z]?)$')
OVERSEAS = re.compile(r'洲際|亞太|美|日本|日經|中國|陸|滬|深|上証|恒生|港|韓|印度|越南|歐|德國|全球|世界|國際|亞洲|新興|那斯達克|NASDAQ|標普|S&P|費城|道瓊|納斯|原油|黃金|白銀|黃豆|小麥|玉米|美元|日圓|人民幣|歐元|英鎊|澳幣|公司債|公債|投等債|高收益債|非投等', re.I)
LOG = []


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
            return None
        except Exception as e:
            log('  err:', url[-90:], repr(e)[:120])
        time.sleep(5 + 5 * k)
    return None


def tw(path):
    time.sleep(2.5)
    return get('https://www.twse.com.tw' + path, 'https://www.twse.com.tw/zh/index.html')


def tp(path):
    time.sleep(1.5)
    return get('https://www.tpex.org.tw' + path, 'https://www.tpex.org.tw/zh-tw/index.html', False)


def num(s):
    try:
        v = float(re.sub(r'[^\d.\-]', '', str(s)))
        return v if v > 0 else None
    except Exception:
        return None


def roc(s):
    d = re.findall(r'\d+', str(s))
    if len(d) == 1 and len(d[0]) == 7:
        d = [d[0][:3], d[0][3:5], d[0][5:]]
    return '%04d%02d%02d' % (int(d[0]) + 1911, int(d[1]), int(d[2]))


def col(fields, *keys):
    for k in keys:
        for i, f in enumerate(fields):
            if k in str(f): return i
    return None


def trading_days(now):
    days = []
    y, m = now.year - 1, now.month - 2
    while m <= 0: y, m = y - 1, m + 12
    for _ in range(16):
        j = tw(f'/rwd/zh/afterTrading/FMTQIK?date={y}{m:02d}01&response=json')
        if j: days += [roc(r[0]) for r in j.get('data', [])]
        m += 1
        if m == 13: y, m = y + 1, 1
        if (y, m) > (now.year, now.month): break
    return sorted(set(days))


def day_data(d):
    """{px: {code: close}, ri: 報酬指數, pi: 價格指數, nm: {code: name}}"""
    px, nm = {}, {}
    j = tw(f'/rwd/zh/afterTrading/MI_INDEX?date={d}&type=ALLBUT0999&response=json')
    if not j: raise RuntimeError(f'MI_INDEX {d} 抓不到')
    ri = pi = None
    for t in j.get('tables', []):
        for r in t.get('data', []) or []:
            if not r: continue
            name = str(r[0]).strip()
            if name == '發行量加權股價報酬指數': ri = num(r[1])
            elif name == '發行量加權股價指數': pi = num(r[1])
    t = next((x for x in j.get('tables', []) if x.get('fields') and '收盤價' in x['fields'] and len(x.get('data', [])) > 300), None)
    if not t: raise RuntimeError(f'MI_INDEX {d} 沒有個股表')
    iC, iN, iP = t['fields'].index('證券代號'), t['fields'].index('證券名稱'), t['fields'].index('收盤價')
    for r in t['data']:
        c = str(r[iC]).strip()
        if CODE_RE.match(c):
            nm[c] = str(r[iN]).strip()
            p = num(r[iP])
            if p: px[c] = p
    dd = f'{d[:4]}/{d[4:6]}/{d[6:]}'
    k = tp(f'/www/zh-tw/afterTrading/dailyQuotes?date={dd}&type=AL&response=json')
    t = (k or {}).get('tables', [None])[0]
    if not t or not t.get('data'): raise RuntimeError(f'櫃買 dailyQuotes {d} 抓不到')
    f = t['fields']; iC, iN, iP = f.index('代號'), f.index('名稱'), f.index('收盤')
    for r in t['data']:
        c = str(r[iC]).strip()
        if CODE_RE.match(c) and c not in px:
            nm[c] = str(r[iN]).strip()
            p = num(r[iP])
            if p: px[c] = p
    if not ri: raise RuntimeError(f'MI_INDEX {d} 找不到報酬指數')
    log('day', d, 'codes', len(px), 'ri', ri, 'pi', pi)
    return {'px': px, 'ri': ri, 'pi': pi, 'nm': nm}


def ex_ref(start, now):
    """除權息日的「除權息前收盤 / 參考價」：{code: {date: factor}}"""
    out = {}
    n = 0
    for y in range(int(start[:4]), now.year + 1):
        a = max(start, f'{y}0101'); b = min(now.strftime('%Y%m%d'), f'{y}1231')
        j = tw(f'/rwd/zh/exRight/TWT49U?startDate={a}&endDate={b}&response=json')
        if j is None: raise RuntimeError('TWT49U 抓不到')
        f = j['fields']; iD, iC = col(f, '資料日期'), col(f, '股票代號')
        iB, iR = col(f, '除權息前收盤價'), col(f, '除權息參考價')
        if None in (iD, iC, iB, iR): raise RuntimeError('TWT49U 欄位變了：' + ','.join(f))
        for r in j.get('data', []):
            c = str(r[iC]).strip(); bp, rp = num(r[iB]), num(r[iR])
            if CODE_RE.match(c) and bp and rp: out.setdefault(c, {})[roc(r[iD])] = bp / rp; n += 1
        k = tp(f'/web/stock/exright/dailyquo/exDailyQ_result.php?l=zh-tw&d={int(a[:4]) - 1911}/{a[4:6]}/{a[6:]}&ed={int(b[:4]) - 1911}/{b[4:6]}/{b[6:]}')
        t = (k or {}).get('tables', [None])[0]
        if t is None: raise RuntimeError('櫃買除權息抓不到')
        f = t['fields']; iD, iC = col(f, '除權息日期'), col(f, '代號')
        iB, iR = col(f, '前收盤', '除權息前收盤價'), col(f, '參考價', '除權息參考價')
        if None in (iD, iC, iB, iR): raise RuntimeError('櫃買除權息欄位變了：' + ','.join(f))
        for r in t.get('data', []):
            c = str(r[iC]).strip(); bp, rp = num(r[iB]), num(r[iR])
            if CODE_RE.match(c) and bp and rp: out.setdefault(c, {})[roc(r[iD])] = bp / rp; n += 1
    log('ex events', n, 'codes', len(out))
    return out


def beta(rs, rm):
    n = len(rs)
    ms, mm = sum(rs) / n, sum(rm) / n
    cov = sum((a - ms) * (b - mm) for a, b in zip(rs, rm)) / (n - 1)
    vm = sum((b - mm) ** 2 for b in rm) / (n - 1)
    vs = sum((a - ms) ** 2 for a in rs) / (n - 1)
    if vm <= 0 or vs <= 0: return None
    b = cov / vm
    r2 = cov * cov / (vm * vs)
    ve = max(vs - b * b * vm, 0)
    return b, r2, ve


def main():
    now = datetime.datetime.now(TZ)
    days = trading_days(now)
    today = now.strftime('%Y%m%d')
    if days and days[-1] == today and now.hour < 15: days = days[:-1]
    if len(days) < WIN + 1: raise RuntimeError(f'交易日只有 {len(days)} 天')
    want = days[-(WIN + 1):]

    cache = {}
    if CACHE.exists():
        cache = json.loads(gzip.decompress(CACHE.read_bytes()).decode('utf-8'))
    cache = {d: v for d, v in cache.items() if d in want}  # 丟掉視窗外的舊日子
    miss = [d for d in reversed(want) if d not in cache]  # 新的日子先補
    log('cache', len(cache), 'missing', len(miss))
    nm = {}
    for d in miss[:MAX_FETCH]:
        try:
            x = day_data(d)
        except RuntimeError as e:
            log('  skip', d, e); continue
        nm.update(x.pop('nm'))
        cache[d] = x
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_bytes(gzip.compress(json.dumps(cache, separators=(',', ':')).encode('utf-8')))
    have = sorted(cache)
    log('cache now', len(have), 'of', len(want))
    if len(have) < MIN_PUBLISH:
        log('累積未滿', MIN_PUBLISH, '天，先不發布'); return

    ex = ex_ref(have[0], now)
    if not nm and OUT.exists():
        nm = {}
    ref_nm = {}
    try:
        ref_nm = json.loads((ROOT / 'quote/pf-ref.json').read_text(encoding='utf-8')).get('nm', {})
    except Exception:
        pass
    names = dict(ref_nm); names.update(nm)

    ri = [cache[d]['ri'] for d in have]
    codes = set()
    for d in have: codes.update(cache[d]['px'])
    out_b, drop = {}, 0
    for c in sorted(codes):
        rs, rm = [], []
        last_p, last_i = None, None
        etf = c.startswith('00')
        for i, d in enumerate(have):
            p = cache[d]['px'].get(c)
            if p is None: continue
            if last_p is not None:
                f = ex.get(c, {}).get(d, 1.0)
                r = p * f / last_p - 1
                m = ri[i] / ri[last_i] - 1
                gap = i - last_i
                if gap == 1 and not etf and abs(r) > LIMIT and d not in ex.get(c, {}):
                    drop += 1
                elif gap <= 5:
                    rs.append(r); rm.append(m)
            last_p, last_i = p, i
        rs, rm = rs[-WIN:], rm[-WIN:]
        if len(rs) < MIN_OBS: continue
        x = beta(rs, rm)
        if not x: continue
        b, r2, ve = x
        out_b[c] = [round(b, 3), round(r2, 3), round(ve * 1e6, 2), len(rs)]
    rmk = [ri[i] / ri[i - 1] - 1 for i in range(1, len(ri))][-WIN:]
    mm = sum(rmk) / len(rmk)
    vm = sum((v - mm) ** 2 for v in rmk) / (len(rmk) - 1)
    log('beta codes', len(out_b), 'dropped jumps', drop, 'vm', vm)

    chk = out_b.get('0050')
    log('check 0050', chk, '00632R', out_b.get('00632R'), '00631L', out_b.get('00631L'), '2330', out_b.get('2330'))
    if not chk or not (0.85 <= chk[0] <= 1.15):
        raise RuntimeError('0050 的 β 不合理，不更新')

    ov = sorted(c for c in out_b if c.startswith('00') and (c.endswith('B') or OVERSEAS.search(names.get(c, ''))))
    last = have[-1]
    out = {'stamp': now.strftime('%Y%m%d %H:%M'), 'ds': last, 'n': len(rmk), 'vm': vm,
           'ix': {last: cache[last].get('pi')},
           'source': '證交所 MI_INDEX（個股收盤、發行量加權股價報酬指數）、TWT49U；櫃買中心 每日收盤行情、除權除息計算結果表',
           'b': out_b, 'ov': ov}
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    log('OK', last, 'codes', len(out_b), 'overseas', len(ov))


try:
    main(); ok = True
except BaseException as e:
    log('FAILED', repr(e)); ok = False
(ROOT / 'quote/pf-beta.log').write_text(datetime.datetime.now(TZ).isoformat(timespec='seconds') + (' OK' if ok else ' FAILED') + '\n' + '\n'.join(LOG[-80:]) + '\n', encoding='utf-8')
