"""一次性：確認櫃買中心各端點的歷史格式（只印欄位與前幾列）。"""
import json, time, urllib.request
def get(url, ref):
    for k in range(4):
        time.sleep(3 + 5 * k)
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Referer': ref})
            with urllib.request.urlopen(req, timeout=60) as r: b = r.read()
            try: return json.loads(b.decode('utf-8'))
            except Exception: return {'_raw': b[:300].decode('utf-8', 'replace')}
        except Exception as e:
            err = repr(e)[:200]
    return {'_err': err}
TP='https://www.tpex.org.tw'
def show(name, j):
    print('=====', name)
    if not isinstance(j, dict): print(str(j)[:300]); return
    for k in ('_err','_raw','stat','date','title','reportDate','iTotalRecords'):
        if k in j: print(k, '=', str(j[k])[:200])
    if 'fields' in j: print('fields', j['fields']); print('rows', len(j.get('data') or []), (j.get('data') or [])[:2])
    for t in j.get('tables', []) or []:
        f = t.get('fields'); d = t.get('data') or []
        print(' table', t.get('title'), t.get('date'), '| rows', len(d), '| fields', f); print('   ', d[:2])
    if 'aaData' in j: print('aaData', len(j['aaData']), j['aaData'][:2])
for d in ['2007/01/31','2007/07/31','2010/12/31','2015/12/31']:
    show('tpex new '+d, get(f'{TP}/www/zh-tw/afterTrading/dailyQuotes?date={d}&type=AL&response=json', TP))
for q in ['l=zh-tw&o=json&d=93/02/27&se=AL','l=zh-tw&o=json&d=96/01/31&se=EW','l=zh-tw&d=096/01/31&se=AL&s=0,asc,0']:
    show('tpex old '+q, get(f'{TP}/web/stock/aftertrading/daily_close_quotes/stk_quote_result.php?{q}', TP))
show('tpex old otc 93', get(f'{TP}/web/stock/aftertrading/otc_quotes_no1430/stk_wn1430_result.php?l=zh-tw&d=93/02/27&se=AL', TP))
for y in [2004, 2010]:
    show(f'exDailyQ {y}', get(f'{TP}/web/stock/exright/dailyquo/exDailyQ_result.php?l=zh-tw&d={y-1911}/01/01&ed={y-1911}/12/31', TP))
for u in ['/web/stock/exright/revivt/revivt_result.php?l=zh-tw&d=100/01/01&ed=100/12/31',
          '/www/zh-tw/afterTrading/revivt?startDate=2011/01/01&endDate=2011/12/31&response=json',
          '/www/zh-tw/bulletin/revivt?startDate=2011/01/01&endDate=2011/12/31&response=json',
          '/web/stock/exright/preAnnounce/revivt_result.php?l=zh-tw&d=100/01/01&ed=100/12/31',
          '/web/bulletin/parvalue/parvalue_result.php?l=zh-tw&d=100/01/01&ed=115/12/31',
          '/web/stock/exright/decap/decap_result.php?l=zh-tw&d=100/01/01&ed=100/12/31']:
    show(u, get(TP + u, TP))
