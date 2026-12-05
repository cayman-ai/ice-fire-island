"""金融存股：近 5 年平均現金股利（給彈指神通 GAS 讀）
算法：最近 5 個年度（9 月以後含今年，之前算到去年）每年除息發的現金股利加總 ÷ 5。
沒發的年度算 0；股票股利不算；季配息合成一年；配股公司舊年度不還原。
資料：證交所 TWT49U 除權除息計算結果表；「權息」再查 TWT49UDetail（參數 T1）取現金部分。
代號清單：quote/div5-codes.txt（一行一檔，只支援上市）
輸出：quote/div5.json（成功才覆蓋）、quote/div5.log（每次都寫）
"""
import json, time, datetime, urllib.request, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
TZ = datetime.timezone(datetime.timedelta(hours=8))
LOG = []
def log(*a):
    s = ' '.join(str(x) for x in a); LOG.append(s); print(s, flush=True)

def get(path):
    url = 'https://www.twse.com.tw' + path
    for k in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.twse.com.tw/zh/announcement/ex-right/twt49u.html'})
            with urllib.request.urlopen(req, timeout=30) as r:
                j = json.loads(r.read().decode('utf-8'))
            if str(j.get('stat', '')).lower() == 'ok':
                return j
            log('  not ok:', path, j.get('stat'))
        except Exception as e:
            log('  err:', path, repr(e)[:150])
        time.sleep(4)
    return None

def main():
    codes = [l.strip() for l in (ROOT / 'quote/div5-codes.txt').read_text(encoding='utf-8').splitlines() if l.strip() and not l.startswith('#')]
    want = set(codes)
    now = datetime.datetime.now(TZ)
    end = now.year if now.month >= 9 else now.year - 1
    years = list(range(end - 4, end + 1))
    s = {c: {y: 0.0 for y in years} for c in codes}
    need = []
    for y in years:
        j = get(f'/rwd/zh/exRight/TWT49U?startDate={y}0101&endDate={y}1231&response=json')
        if not j:
            raise SystemExit(f'TWT49U {y} 抓不到')
        f = j['fields']
        iC, iV, iT, iD = f.index('股票代號'), f.index('權值+息值'), f.index('權/息'), f.index('詳細資料')
        for r in j.get('data', []):
            c = str(r[iC]).strip()
            if c not in want: continue
            t = str(r[iT]).strip()
            if t == '息': s[c][y] += float(r[iV] or 0)
            elif t == '權息': need.append((c, y, str(r[iD]).split(',')[1]))
        log(y, 'rows', len(j.get('data', [])))
        time.sleep(2)
    for c, y, d in need:
        j = get(f'/rwd/zh/exRight/TWT49UDetail?STK_NO={c}&T1={d}&response=json')
        if not j or not j.get('data'):
            raise SystemExit(f'明細抓不到 {c} {d}')
        i = next(k for k, n in enumerate(j['fields']) if '現金股利' in n)
        v = float(str(j['data'][0][i]).replace(',', '').split()[0] or 0)
        s[c][y] += v
        log('detail', c, d, v)
        time.sleep(2)
    out = {'stamp': now.strftime('%Y%m%d'), 'years': [years[0], years[-1]],
           'source': '證交所 TWT49U 除權除息計算結果表＋TWT49UDetail（權息取現金部分）',
           'method': '每年除息發的現金股利加總 ÷ 5；沒發算 0；股票股利不算；季配息合成一年；配股不還原', 'd': {}}
    for c in codes:
        ys = [round(s[c][y], 4) for y in years]
        out['d'][c] = {'y': ys, 'avg': round(sum(ys) / len(ys), 4)}
        log(c, ys, out['d'][c]['avg'])
    (ROOT / 'quote/div5.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')

try:
    main(); ok = True
except BaseException as e:
    log('FAILED', repr(e)); ok = False
(ROOT / 'quote/div5.log').write_text(datetime.datetime.now(TZ).isoformat(timespec='seconds') + (' OK' if ok else ' FAILED') + '\n' + '\n'.join(LOG[-80:]) + '\n', encoding='utf-8')
