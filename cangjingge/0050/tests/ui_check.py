"""網頁驗收（在 GitHub Actions 跑）：手機寬度不跑版、表格數字和結果檔一致、圖表能互動、截圖。"""
import csv, json, os, sys, threading, http.server, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots'
os.makedirs(OUT, exist_ok=True)
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
bad = []
cmp = {r['代號']: r for r in csv.DictReader(open(os.path.join(ROOT, 'results', '比較表.csv'), encoding='utf-8'))}
m6 = list(csv.DictReader(open(os.path.join(ROOT, 'results', '方法六_不同起點.csv'), encoding='utf-8')))
meta = json.load(open(os.path.join(ROOT, 'data', 'meta.json')))
roll = list(csv.DictReader(open(os.path.join(ROOT, 'results', '入場時機_固定持有.csv'), encoding='utf-8')))
peaks = list(csv.DictReader(open(os.path.join(ROOT, 'results', '入場時機_高點進場.csv'), encoding='utf-8')))


def pct(x, d): return f'{float(x):.{d}f}%'


with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in ((360, 780), (390, 844), (412, 915), (1280, 900)):
        pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        pg.goto('http://127.0.0.1:8765/index.html')
        pg.wait_for_selector('#cmp tbody tr[data-id]')
        pg.wait_for_timeout(1500)
        sw = pg.evaluate('[document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth]')
        if max(sw[0], sw[1]) > sw[2]: bad.append(f'{w}px 有水平捲動 {sw}')
        wide = pg.evaluate('''() => [...document.querySelectorAll('.wrap *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 0.5 || r.left < -0.5) && !e.closest('#scene') }).slice(0, 5).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right))''')
        if wide: bad.append(f'{w}px 元素超出畫面 {wide}')
        if errs: bad.append(f'{w}px 主控台錯誤 {errs}')
        # 表格數字（風險欄）
        rows = pg.evaluate('''() => [...document.querySelectorAll('#cmp tbody tr[data-id]')].map(tr => [tr.dataset.id, ...[...tr.querySelectorAll('td')].slice(1).map(td => td.textContent.replace(/[魁穩]/g, '').trim())])''')
        if len(rows) != len(cmp): bad.append(f'{w}px 比較表列數 {len(rows)} ≠ {len(cmp)}')
        for r in rows:
            c = cmp[r[0]]
            want = [pct(c['年化(IRR)%'], 2), pct(c['最大回撤%'], 1), pct(c['最差年度%'], 1), f"{int(c['投入本金']):,}", f"{int(c['期末價值']):,}", pct(c['最大帳面虧損%'], 1)]
            if r[1:] != want: bad.append(f'{w}px 比較表 {r[0]} 網頁 {r[1:]} ≠ 結果檔 {want}')
        t6 = pg.evaluate('''() => [...document.querySelectorAll('#m6 tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.textContent.trim()))''')
        for got, r in zip(t6, m6):
            want = [r['起點'].replace('-', '/')] + [f'{float(r[k]):.2f}' for k in list(r)[1:6]]
            if got != want: bad.append(f'{w}px 方法六 {got} ≠ {want}')
        best = pg.evaluate('''() => [...document.querySelectorAll('#m6 tbody tr')].map(tr => [...tr.querySelectorAll('td')].findIndex(td => td.classList.contains('best')))''')
        if [f'方法{i}' for i in best] != [r['最佳'] for r in m6]: bad.append(f'{w}px 方法六最佳標示 {best}')
        # 入場時機兩張表（兩種做法都點一次）
        for kind in ('dca', 'lump'):
            pg.click(f'[data-kind={kind}]'); pg.wait_for_timeout(100)
            got = pg.evaluate('''() => [...document.querySelectorAll('#roll tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.firstChild.textContent.trim() || td.textContent.trim()))''')
            want = []
            for r in roll:
                if r['做法'] != kind: continue
                want.append([f"{r['持有年數']} 年", f"{float(r['最差年化%']):.2f}%", f"{float(r['中位數年化%']):.2f}%", f"{float(r['最好年化%']):.2f}%", f"{r['虧錢比例%']}%"])
            if got != want: bad.append(f'{w}px 放多久才穩 {kind} 網頁 {got} ≠ 結果檔 {want}')
            got = pg.evaluate('''() => [...document.querySelectorAll('#peaks tbody tr')].map(tr => [tr.dataset.s, ...[...tr.querySelectorAll('td')].slice(1).map(td => td.firstChild.textContent.trim())])''')
            want = []
            for st in dict.fromkeys(r['起點'] for r in peaks):
                cs = [r for r in peaks if r['起點'] == st and r['做法'] == kind]
                def cell(c):
                    if c is None: return '—'
                    if c['是否滿期'] == 'N' and int(c['持有月數']) < 12: return f"{float(c['總報酬%']):.1f}%"
                    return f"{float(c['年化%']):.2f}%"
                c5 = cs[0]; c10 = cs[1] if len(cs) > 1 and cs[1]['持有月數'] != cs[0]['持有月數'] else None
                rec = next((c['第一次回本月數'] for c in cs if c['第一次回本月數'] != ''), None)
                want.append([st, cell(c5), cell(c10) if c5['是否滿期'] == 'Y' else '—', f'{rec} 個月' if rec else '還沒回本'])
            if got != want: bad.append(f'{w}px 高點進場 {kind} 網頁 {got} ≠ 結果檔 {want}')
        pg.click('[data-kind=dca]')
        vt = pg.inner_text('#verdict')
        for v in (cmp['1']['年化(IRR)%'], cmp['7']['年化(IRR)%']):
            if f'{float(v):.2f}%' not in vt: bad.append(f'{w}px 口訣缺數字 {v}')
        upd = pg.inner_text('#upd')
        if meta['last_date'].replace('-', '/') not in upd: bad.append(f'{w}px 更新日期 {upd}')
        txt = pg.inner_text('body')
        for must in ('歷史回測，不是投資建議', '最壞價格假設', '臺灣證券交易所', '中央銀行'):
            if must not in pg.content(): bad.append(f'{w}px 缺少說明「{must}」')
        pg.screenshot(path=f'{OUT}/{w}-full.png', full_page=True)
        # 圖表提示框
        pg.locator('#eq').scroll_into_view_if_needed(); pg.wait_for_timeout(100)
        box = pg.locator('#eq').bounding_box()
        pg.mouse.move(box['x'] + box['width'] * 0.25, box['y'] + box['height'] / 2)
        pg.wait_for_timeout(200)
        if not pg.is_visible('#eqTip'): bad.append(f'{w}px 資產圖提示框沒出現')
        pg.locator('#eqWrap').screenshot(path=f'{OUT}/{w}-eq.png')
        pg.locator('#dd').scroll_into_view_if_needed(); pg.wait_for_timeout(100)
        box = pg.locator('#dd').bounding_box()
        pg.mouse.move(box['x'] + box['width'] * 0.55, box['y'] + box['height'] / 2)
        pg.wait_for_timeout(200)
        if not pg.is_visible('#ddTip'): bad.append(f'{w}px 回撤圖提示框沒出現')
        pg.locator('#ddWrap').screenshot(path=f'{OUT}/{w}-dd.png')
        if w < 640:
            pg.click('.seg.mobile button[data-view=amt]')
            pg.locator('#cmp').screenshot(path=f'{OUT}/{w}-amt.png')
            sw = pg.evaluate('[document.documentElement.scrollWidth, innerWidth]')
            if sw[0] > sw[1]: bad.append(f'{w}px 金額欄有水平捲動 {sw}')
            pg.click('[data-mode=ret]'); pg.wait_for_timeout(200)
            pg.locator('#eqWrap').screenshot(path=f'{OUT}/{w}-ret.png')
        pg.close()
    b.close()
print('網頁驗收：', '通過' if not bad else f'{len(bad)} 項不通過')
for x in bad: print('  ' + x)
sys.exit(1 if bad else 0)
