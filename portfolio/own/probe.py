"""一次性：確認官方各端點的歷史格式（只印欄位與前幾列）。"""
import json, time, urllib.request
def get(url, ref):
    time.sleep(3)
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Referer': ref})
        with urllib.request.urlopen(req, timeout=40) as r:
            b = r.read()
        try: return json.loads(b.decode('utf-8'))
        except Exception: return {'_raw': b[:300].decode('utf-8', 'replace')}
    except Exception as e:
        return {'_err': repr(e)[:200]}
TW='https://www.twse.com.tw'; TP='https://www.tpex.org.tw'
def show(name, j):
    print('=====', name)
    if not isinstance(j, dict): print(str(j)[:300]); return
    for k in ('_err','_raw','stat','date','title','iTotalRecords','reportDate'):
        if k in j: print(k, '=', str(j[k])[:200])
    if 'fields' in j: print('fields', j['fields']); print('rows', len(j.get('data') or []), (j.get('data') or [])[:2])
    for t in j.get('tables', []) or []:
        f = t.get('fields'); d = t.get('data') or []
        print(' table', t.get('title'), '| rows', len(d), '| fields', f); print('   ', d[:2])
    for k in [k for k in j if k.startswith('fields') and k!='fields']: print(k, j[k], (j.get('data'+k[6:]) or [])[:2])
    for k in ('aaData',):
        if k in j: print(k, len(j[k]), j[k][:2])
for d in ['20040227','20081231','20151231']:
    show('MI_INDEX '+d, get(f'{TW}/rwd/zh/afterTrading/MI_INDEX?date={d}&type=ALLBUT0999&response=json', TW))
for d in ['2004/02/27','2008/12/31','2015/12/31']:
    show('tpex new '+d, get(f'{TP}/www/zh-tw/afterTrading/dailyQuotes?date={d}&type=AL&response=json', TP))
show('tpex old 93/02/27', get(f'{TP}/web/stock/aftertrading/daily_close_quotes/stk_quote_result.php?l=zh-tw&d=93/02/27&se=AL', TP))
show('TWT49U 2004', get(f'{TW}/rwd/zh/exRight/TWT49U?startDate=20040101&endDate=20041231&response=json', TW))
show('TWTAUU 2004-2026', get(f'{TW}/rwd/zh/reducation/TWTAUU?startDate=20110101&endDate=20111231&response=json', TW))
show('TWTAUU old', get(f'{TW}/exchangeReport/TWTAUU?response=json&strDate=20110101&endDate=20111231', TW))
show('exDailyQ 93', get(f'{TP}/web/stock/exright/dailyquo/exDailyQ_result.php?l=zh-tw&d=93/01/01&ed=93/12/31', TP))
show('tpex revivt 100', get(f'{TP}/web/stock/exright/revivt/revivt_result.php?l=zh-tw&d=100/01/01&ed=100/12/31', TP))
show('tpex capitalReduction new', get(f'{TP}/www/zh-tw/announce/market/revivt?startDate=2011/01/01&endDate=2011/12/31&response=json', TP))
show('TWTBAU par change', get(f'{TW}/rwd/zh/change/TWTB8U?startDate=20140101&endDate=20261231&response=json', TW))
show('TWTCAU etf split', get(f'{TW}/rwd/zh/split/TWTCAU?startDate=20100101&endDate=20261231&response=json', TW))
show('TWTAVU', get(f'{TW}/rwd/zh/split/TWTAVU?startDate=20100101&endDate=20261231&response=json', TW))
