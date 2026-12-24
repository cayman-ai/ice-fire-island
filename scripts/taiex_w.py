"""彈指神通・0050熱力圖：各股占大盤（加權指數）市值比重
來源：期交所「臺股期貨標的指數成分股暨市值比重」https://www.taifex.com.tw/cht/9/futuresQADetail（每月月底更新）
輸出 quote/taiex-w.json：{"date": "2026/11/30", "src": 網址, "w": {代號: 比重%}}
抓不到或資料不合理就不覆蓋舊檔；每次寫 quote/taiex-w.log
"""
import json, re, html, datetime, pathlib, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'quote/taiex-w.json'
LOGF = ROOT / 'quote/taiex-w.log'
URL = 'https://www.taifex.com.tw/cht/9/futuresQADetail'
LOG = []


def log(*a):
    s = ' '.join(str(x) for x in a); LOG.append(s); print(s, flush=True)


def fetch():
    for k in range(3):
        try:
            req = urllib.request.Request(URL, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read().decode('utf-8', 'replace')
        except Exception as e:
            log('err', repr(e)[:150])
    return None


def parse(page):
    cells = [re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', c))).strip()
             for c in re.findall(r'<td[^>]*>(.*?)</td>', page, re.S | re.I)]
    w = {}
    for i, c in enumerate(cells):
        m = re.match(r'^(\d{4}[0-9A-Z]?)\b', c)
        if not m:
            continue
        if i + 1 < len(cells) and re.match(r'^\d{4}[0-9A-Z]?\b', cells[i + 1]):
            continue  # 這格是排行（排行到四位數時會像代號），下一格才是代號
        for j in range(i + 1, min(i + 4, len(cells))):
            p = re.match(r'^([\d.]+)\s*%$', cells[j])
            if p:
                w.setdefault(m.group(1), float(p.group(1)))
                break
    d = re.search(r'資料日期[^0-9]*(\d{4}/\d{1,2}/\d{1,2})', page) or re.search(r'(\d{4}/\d{1,2}/\d{1,2})', page)
    return (d.group(1) if d else ''), w


def main():
    log(datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).strftime('%Y-%m-%d %H:%M'), 'start')
    page = fetch()
    if page:
        date, w = parse(page)
        tot = sum(w.values())
        log('date', date, 'n', len(w), 'sum', round(tot, 2), '2330', w.get('2330'))
        if len(w) >= 100 and w.get('2330', 0) > 5 and 80 < tot < 101:
            OUT.write_text(json.dumps({'date': date, 'src': URL, 'w': w}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
            log('written')
        else:
            log('資料不合理，保留舊檔')
    else:
        log('抓不到，保留舊檔')
    LOGF.write_text('\n'.join(LOG) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
