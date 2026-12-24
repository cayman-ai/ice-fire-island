"""網頁驗收（在 GitHub Actions 跑）：手機寬度不跑版、表格數字和結果檔一致、圖表能互動、截圖。"""
import csv, json, os, sys, threading, http.server, functools
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(HERE)  # cangjingge/（../0050/ 連結也要能開）
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots'
os.makedirs(OUT, exist_ok=True)
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
bad = []
summ = {r['代號']: r for r in csv.DictReader(open(os.path.join(HERE, 'results', '網頁摘要.csv'), encoding='utf-8'))}
tot = list(csv.DictReader(open(os.path.join(HERE, 'results', '回測結果_總表.csv'), encoding='utf-8')))
fill = list(csv.DictReader(open(os.path.join(HERE, 'results', '填息_全歷史.csv'), encoding='utf-8')))
meta = json.load(open(os.path.join(HERE, 'data', 'meta.json')))
data = json.load(open(os.path.join(HERE, 'data.json'), encoding='utf-8'))
SEC = {'2020-08': '同起點 2020-08（00878 上市隔月）', '2008-01': '同起點 2008-01（0056 上市隔月）', '2022-11': '同起點 2022-11（00919 上市隔月）'}


def wan(x, d): return f'{int(x) / 1e4:,.{d}f}萬'


def cells(pg, sel):
    return pg.evaluate(f'''() => [...document.querySelectorAll('{sel} tbody tr')].map(tr => [tr.dataset.c, ...[...tr.querySelectorAll('td')].map(td => (td.firstChild ? td.firstChild.textContent : '').trim())])''')


with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in ((360, 780), (390, 844), (412, 915), (1280, 900)):
        pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        pg.goto('http://127.0.0.1:8766/dividend-etf/index.html')
        pg.wait_for_selector('#own tbody tr[data-c]')
        pg.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)")
        pg.wait_for_timeout(1500)
        sw = pg.evaluate('[document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth]')
        if max(sw[0], sw[1]) > sw[2]: bad.append(f'{w}px 有水平捲動 {sw}')
        wide = pg.evaluate('''() => [...document.querySelectorAll('.wrap *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 0.5 || r.left < -0.5) }).slice(0, 5).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right))''')
        if wide: bad.append(f'{w}px 元素超出畫面 {wide}')
        if errs: bad.append(f'{w}px 主控台錯誤 {errs}')
        # 卷壹 總覽
        got = cells(pg, '#own')
        if [g[0] for g in got] != list(summ): bad.append(f'{w}px 總覽列 {[g[0] for g in got]}')
        for g in got:
            s = summ[g[0]]; med = s['填息中位天數']
            want = [g[0], g[0], f"{float(s['年化%(方法一配息再投入)']):.2f}%", f"{float(s['最大跌幅%']):.1f}%", f"{float(s['每年領%(歷年平均配息率)']):.1f}%",
                    (('%g' % float(med)) + ' 天') if med else '—']
            if g != want: bad.append(f'{w}px 總覽 {g[0]} 網頁 {g} ≠ 結果檔 {want}')
        # 卷貳 同日比武（三個起點都點）
        for i, s in enumerate(data['same']):
            pg.click(f'#startSeg button[data-i="{i}"]'); pg.wait_for_timeout(150)
            got = pg.evaluate('''() => [...document.querySelectorAll('#same tbody tr')].map(tr => [tr.dataset.c, ...[...tr.querySelectorAll('td')].slice(1).map(td => td.textContent.replace(/[魁穩]/g, '').trim())])''')
            want = []
            for r in tot:
                if r['比較'] == SEC[s['key']] and r['做法'] == '方法1 只買不賣・配息再投入':
                    want.append([r['ETF'].split()[0], f"{float(r['年化IRR%']):.2f}%", f"{float(r['最大回撤%']):.1f}%", wan(r['投入本金'], 0), wan(r['期末總值(含已領現金)'], 1)])
            if got != want: bad.append(f"{w}px 同日比武 {s['key']} 網頁 {got} ≠ 結果檔 {want}")
            marks = pg.evaluate('''() => [...document.querySelectorAll('#same .mark')].map(m => m.closest('tr').dataset.c + m.textContent)''')
            top = max(want, key=lambda r: float(r[1][:-1]))[0]; calm = max(want, key=lambda r: float(r[2][:-1]))[0]
            if sorted(marks) != sorted([top + '魁', calm + '穩']): bad.append(f"{w}px {s['key']} 魁穩標示 {marks}")
            if w == 390:
                pg.locator('#eqWrap').screenshot(path=f"{OUT}/{w}-eq-{s['key']}.png"); pg.locator('#ddWrap').screenshot(path=f"{OUT}/{w}-dd-{s['key']}.png")
        pg.click('#startSeg button[data-i="0"]'); pg.wait_for_timeout(150)
        # 卷肆 領息、填息
        for g in cells(pg, '#lump'):
            s = summ[g[0]]
            want = [g[0], g[0], wan(s['一次100萬累計領'], 1), wan(s['一次100萬今天市值'], 1), wan(int(s['一次100萬累計領']) + int(s['一次100萬今天市值']), 1)]
            if g != want: bad.append(f'{w}px 領息 {g[0]} 網頁 {g} ≠ 結果檔 {want}')
        for g in cells(pg, '#fill'):
            rs = [r for r in fill if r['code'] == g[0]]; ds = [int(r['trading_days']) for r in rs if r['trading_days']]
            s = summ[g[0]]; med = s['填息中位天數']
            want = [g[0], g[0], str(len(rs)), (('%g' % float(med)) + ' 天') if med else '—', f"{sum(1 for d in ds if d <= 21)}/{len(ds)}", f'{max(ds)} 天' if ds else '—']
            if g != want: bad.append(f'{w}px 填息 {g[0]} 網頁 {g} ≠ 結果檔 {want}')
        comp = list(csv.DictReader(open(os.path.join(HERE, 'data', '配息組成_最近一次.csv'), encoding='utf-8')))
        got = pg.evaluate('''() => [...document.querySelectorAll('#comp tbody tr')].map(tr => [...tr.querySelectorAll('td')].slice(2).map(td => td.textContent.trim()))''')
        if got != [[f"{float(r[k]):g}%" for k in ('股利所得%', '資本利得%', '收益平準金%')] for r in comp]: bad.append(f'{w}px 配息來源 {got}')
        vt = pg.inner_text('#verdict')
        for c in ('0050', '0056', '00713', '00878', '00919'):
            if c not in vt: bad.append(f'{w}px 口訣沒提到 {c}')
        s20 = [r for r in tot if r['比較'] == SEC['2020-08'] and r['做法'] == '方法1 只買不賣・配息再投入']
        if f"{float(s20[0]['年化IRR%']):.2f}%" not in vt: bad.append(f'{w}px 口訣缺 0050 同起點年化')
        upd = pg.inner_text('#upd')
        if meta['last_date'].replace('-', '/') not in upd: bad.append(f'{w}px 更新日期 {upd}')
        html = pg.content()
        for must in ('歷史回測，不是投資建議', '最壞價格假設', '臺灣證券交易所', '二代健保', '收益分配', 'href="../0050/"'):
            if must not in html: bad.append(f'{w}px 缺少說明「{must}」')
        pg.screenshot(path=f'{OUT}/{w}-full.png', full_page=True)
        for cid, tid in (('#eq', '#eqTip'), ('#dd', '#ddTip')):
            pg.locator(cid).scroll_into_view_if_needed(); pg.wait_for_timeout(100)
            box = pg.locator(cid).bounding_box()
            pg.mouse.move(box['x'] + box['width'] * 0.6, box['y'] + box['height'] / 2); pg.wait_for_timeout(200)
            if not pg.is_visible(tid): bad.append(f'{w}px {cid} 提示框沒出現')
        if w == 360:
            pg.click('[data-mode=ret]'); pg.wait_for_timeout(200)
            pg.locator('#eqWrap').screenshot(path=f'{OUT}/{w}-ret.png')
        pg.close()
    # 0050 頁的連結能開到這頁
    pg = b.new_page(viewport={'width': 390, 'height': 844})
    pg.goto('http://127.0.0.1:8766/0050/index.html'); pg.wait_for_selector('#cmp tbody tr[data-id]')
    pg.click('.sib a >> nth=0'); pg.wait_for_selector('#own tbody tr[data-c]')
    if '/dividend-etf/' not in pg.url: bad.append(f'0050 頁的連結開到 {pg.url}')
    pg.close(); b.close()
print('跌最深月份：', {s['key']: {r['code']: r['low_at'] for r in s['rows']} for s in data['same']}, {r['code']: r['low_at'] for r in data['own']})
print('網頁驗收：', '通過' if not bad else f'{len(bad)} 項不通過')
for x in bad: print('  ' + x)
sys.exit(1 if bad else 0)
