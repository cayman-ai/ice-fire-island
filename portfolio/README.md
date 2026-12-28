# 聚寶盆・投資組合試算

輸入目標年化報酬率、貝他值、持有年數、金額，從 9 檔台股上市櫃 ETF（每檔 10% 一格）找出組合，並用 2018 年起官方歷史資料重抽 1 萬次算達成機率。歷史回測，不是投資建議。

- 網址：https://cayman-ai.github.io/ice-fire-island/portfolio/ （邀請碼制，綠竹島選單第 5 項「聚寶盆（需要驗證碼）」連過來）
- 邀請碼：app.js 的 `CODES` 只存 SHA-256 前 16 碼；換碼就換這串（純前端閘門，只擋一般人）。
- 資料：`data/prices.csv`（月底收盤）、`data/dividends.csv`（除權息前收盤／參考價）、`data/splits.csv`（分割，人工維護）→ `python build.py` → `data.js`。
- 自動更新：`.github/workflows/portfolio-calc.yml` 每週五 16:30、19:30 跑 `update.py`（證交所 FMTQIK、MI_INDEX、TWT49U；櫃買 dailyQuotes、exDailyQ_result）。失敗會開 issue，網頁維持上一次資料。
- 分割、減資：build.py 看到單月 -40% 以下或 +80% 以上會停下，要把事件補進 `data/splits.csv`。
- 算法在 `engine.js`，畫面在 `index.html`、`app.js`。

## 算自己的組合（own.html）
- 輸入手上的股票、ETF、債券 ETF（上市＋上櫃）和自己買的債券，算預期年化（洗牌中間值）、貝他、最慘跌過、達成機率。同一組邀請碼。
- 資料：`own/raw/`（官方原始：月底收盤、除權息／減資／面額變更／ETF 分割事件）→ `own/build.py` → `own/data/`（meta.json、h/*.json 依代號分包、est.json 料敵機先預估）。
- 來源：證交所 MI_INDEX、TWT49U、TWTAUU、TWTB8U、TWTCAU；櫃買 dailyQuotes、bulletin/exDailyQ、revivt、etfSplit。櫃買股價 2007 年 7 月起才有；官方減資表上市 2011、上櫃 2013 起才有，之前用較嚴的斷點規則（單月 +80%／-50% 就從斷點後重算）。
- 自動更新：`.github/workflows/pf-own.yml` 每週五 17:30、20:30（在 portfolio-calc 之後）。
