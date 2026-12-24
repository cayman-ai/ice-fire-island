# 藏經閣・配息 ETF 回測（0056、00713、00878、00919 對 0050）

網頁：https://cayman-ai.github.io/ice-fire-island/cangjingge/dividend-etf/

| 檔案 | 用途 |
| --- | --- |
| `data/fmsrfk_*.csv` | 證交所每月最高／最低／均價（當月用每日資料算） |
| `data/div_*.csv` | 歷年配息（證交所 e添富、TWT49U） |
| `data/daily/closes.csv` | 每次除息前後到填息為止的每日收盤（算填息天數）；`fetched.json` 記哪些月份抓過 |
| `data/配息組成_最近一次.csv` | 最近一次配息的來源（投信預估，手動，不會自動更新） |
| `data/meta.json` | 最新交易日與五檔收盤價 |
| `../0050/data/` | 0050 的月資料和配息直接用 0050 頁那份 |
| `backtest.py` | 回測，輸出 `data.json`（網頁）與 `results/` |
| `verify.py` | 用 `original/backtest.py` 原始程式重跑逐格比對，另外獨立重算一次；不一致就失敗 |
| `update.py` | 向證交所抓最新資料；`--check` 全歷史核對 |
| `tests/ui_check.py` | 網頁驗收：手機寬度、表格數字對結果檔 |

自動更新：`.github/workflows/cangjingge-div-etf.yml`，在 0050 頁的排程跑完後接著跑，只有本週最後一個交易日（依證交所休市表）才更新；失敗會開 issue。

歷史回測，不是投資建議。
