# 藏經閣・0050 定時定額回測

網頁：https://cayman-ai.github.io/ice-fire-island/cangjingge/0050/

| 檔案 | 用途 |
| --- | --- |
| `data/fmsrfk.csv` | 證交所 0050 每月最高／最低／均價（2025-06 以前為分割前原始價，2025-06 為一拆四調整後） |
| `data/div.csv` | 歷年配息（pre-split 為分割前每單位金額） |
| `data/rate.csv` | 央行五大銀行一年期定存固定利率，每年一月平均 |
| `data/meta.json` | 最新交易日與收盤價（期末價值用） |
| `backtest.py` | 回測引擎，輸出 `data.json`（網頁）與 `results/` |
| `verify.py` | 用 `original/` 原始腳本重跑，逐格比對；不一致就失敗 |
| `update.py` | 向證交所抓最新資料；`--check` 全歷史核對 |
| `original/` | 最早的五支回測腳本（含入場時機），保留不動 |

自動更新：`.github/workflows/cangjingge-0050.yml`，週一到五 16:00／19:00 檢查，只有本週最後一個交易日（依證交所休市表）才更新；失敗會開 issue。

定存利率不會自動更新：新的一年開始後，到央行網站補 `data/rate.csv` 一列（沒補時沿用最後一年）。

歷史回測，不是投資建議。
