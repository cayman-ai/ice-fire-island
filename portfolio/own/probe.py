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
B='/www/zh-tw/bulletin/'
for u in [B+'exDailyQ?startDate=2010/01/01&endDate=2010/12/31&response=json',
          B+'exDailyQ?startDate=99/01/01&endDate=99/12/31&response=json',
          B+'exRight?startDate=2010/01/01&endDate=2010/12/31&response=json',
          '/www/zh-tw/afterTrading/exDailyQ?startDate=2010/01/01&endDate=2010/12/31&response=json',
          B+'revivt?startDate=2020/01/01&endDate=2020/12/31&response=json',
          B+'revivt?startDate=109/01/01&endDate=109/12/31&response=json',
          B+'parValueChange?startDate=2014/01/01&endDate=2026/12/31&response=json',
          B+'parvalue?startDate=2014/01/01&endDate=2026/12/31&response=json',
          B+'etfSplit?startDate=2014/01/01&endDate=2026/12/31&response=json',
          B+'splitEtf?startDate=2014/01/01&endDate=2026/12/31&response=json']:
    show(u, get(TP + u, TP))
