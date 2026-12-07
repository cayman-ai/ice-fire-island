/**
 * twse-relay：Cloudflare Worker，替「彈指神通」GAS 轉發證交所 mis 即時報價
 * 網址：https://twse-relay.cayman-s-tseng.workers.dev
 * 只放行白名單路徑，其他路徑回 403：
 *   /stock/api/getStockInfo.jsp          → mis.twse.com.tw（即時報價）
 *   /rwd/zh/afterTrading/MI_INDEX        → www.twse.com.tw（收盤漲跌家數，v1.2.4）
 *   /rwd/zh/afterTrading/BWIBBU_d        → www.twse.com.tw（上市全市場清單＋殖利率，v1.2.4）
 *
 * Cloudflare 後台設定（Workers & Pages → twse-relay → Settings → Runtime）：
 *   Placement = Region → Google Cloud Platform → asia-east1（台灣）
 *   沒設的話，GAS 從美國打進來，Worker 會在美國執行，mis 常回 525（拒絕握手）
 * 方案：Workers Free（每天 10 萬次，超過回錯誤 1027，不會扣款）
 *
 * 注意：線上版本是在 Cloudflare 後台編輯器貼上的單行版本，邏輯與本檔相同；
 *       改這裡之後要到後台 Edit code 貼上並 Deploy 才會生效。
 */
const ALLOW = {
  '/stock/api/getStockInfo.jsp': { host: 'https://mis.twse.com.tw', ref: 'https://mis.twse.com.tw/stock/fibest.jsp' },
  '/rwd/zh/afterTrading/MI_INDEX': { host: 'https://www.twse.com.tw', ref: 'https://www.twse.com.tw/zh/trading/historical/mi-index.html' },
  '/rwd/zh/afterTrading/BWIBBU_d': { host: 'https://www.twse.com.tw', ref: 'https://www.twse.com.tw/zh/trading/historical/bwibbu-day.html' }
};
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

export default {
  async fetch(req) {
    const u = new URL(req.url);
    const cors = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
    if (u.pathname === '/') return new Response('ok', { headers: cors });
    const rule = ALLOW[u.pathname];
    if (!rule) return new Response('not allowed', { status: 403, headers: cors });

    const target = rule.host + u.pathname + u.search;
    const t0 = Date.now();
    try {
      const r = await fetch(target, {
        headers: {
          'User-Agent': UA,
          'Referer': rule.ref,
          'Accept': 'application/json, text/javascript, */*; q=0.01',
          'Accept-Language': 'zh-TW,zh;q=0.9'
        },
        cf: { cacheTtl: 0, cacheEverything: false }
      });
      const body = await r.text();
      return new Response(body, {
        status: r.status,
        headers: {
          ...cors,
          'Content-Type': 'application/json; charset=utf-8',
          'X-Relay-Ms': String(Date.now() - t0),
          'X-Relay-Colo': (req.cf && req.cf.colo) || ''
        }
      });
    } catch (e) {
      return new Response(JSON.stringify({ error: String(e) }), { status: 502, headers: cors });
    }
  }
};
