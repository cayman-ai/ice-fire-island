/**
 * 彈指神通・庫存損益 GAS 後端 v2（多人版；和 Code.gs 放在同一個專案）
 * - 所有人的持股、快照都放在管理員的「私人」試算表（setupPortfolio() 建立），每列標明是哪個帳號的
 * - 帳號：在網頁自己註冊（要填「設定」分頁的邀請碼；邀請碼留空＝關閉註冊），自己改密碼、自己刪帳號
 *         註冊時給一組復原碼，忘記密碼自己重設；試算表只存雜湊，管理員看不到密碼
 *         管理員也可以在「帳號」分頁手動開（填初始密碼，對方登入後改掉）；「停用」填「是」就登不進去
 * - 網頁用 POST 呼叫（密碼不放在網址上）：login / reg / reset / get / save / pw / del
 * - 登入後發 30 天通行證；改密碼、停用帳號 → 該帳號舊通行證全部失效
 * - 同一帳號連錯 8 次鎖 15 分鐘；全站 15 分鐘內錯 40 次也先鎖
 * - 每天收盤記快照：每天 14 點、15 點各跑一次（第二次是補跑；已記過、週末、休市自動跳過）
 * - 截圖匯入（ocr）：券商 App 庫存截圖交給 Gemini 讀成表格，網頁預覽確認後才存；圖片不留存（store=false）
 *   開通：專案設定 → 指令碼屬性 加 GEMINI_KEY（付費層金鑰）；可選 GEMINI_MODEL（預設見 PF_OCR_MODEL）
 * 安裝／升級：編輯器執行 setupPortfolio（重複執行不會清資料）→ 部署新版本
 */

const PF_TOKEN_DAYS = 30;
const PF_MAX_FAIL = 8;
const PF_MAX_FAIL_ALL = 40;
const PF_LOCK_SEC = 900;
const PF_USER_HEAD = ['帳號', '初始密碼', '名稱', '角色', '停用', '手續費折扣', '最低手續費', '密碼雜湊（系統）', '最後登入（系統）', '復原碼雜湊（系統）', '建立時間'];
const PF_MAX_REG_HOUR = 20; // 每小時最多註冊幾個帳號（防灌）
const PF_HEAD = ['使用者', '帳戶', '代號', '名稱', '股數', '總成本', '更新時間'];
const PF_SNAP_HEAD = ['使用者', '日期', '帳戶', '代號', '股數', '收盤', '昨收', '總成本'];
const PF_SET = [ // [項目, 預設值, 說明]
  ['證交稅_股票(%)', 0.3, ''],
  ['證交稅_ETF(%)', 0.1, ''],
  ['證交稅_債券ETF(%)', 0, '代號結尾 B 的債券 ETF 目前停徵'],
  ['上線日', '', '第一次記快照的日期（系統自動填）'],
  ['註冊邀請碼', '', '家人朋友在網頁註冊時要填這組碼；留空＝關閉註冊。隨時可換，換了不影響已註冊的人'],
  ['開帳號', '', '大家在網頁自己註冊即可；也可以在「帳號」分頁手動加一列（帳號、初始密碼、名稱）。停用填「是」']
];
const U = { id: 0, init: 1, name: 2, role: 3, off: 4, disc: 5, minFee: 6, hash: 7, last: 8, rc: 9, made: 10 }; // 帳號分頁欄位

/* ---------- 入口 ---------- */
function doPost(e) {
  let out;
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (b.a === 'login') out = pfLogin_(String(b.id || ''), String(b.pw || ''));
    else if (b.a === 'reg') out = pfRegister_(b);
    else if (b.a === 'reset') out = pfReset_(String(b.id || ''), String(b.rc || ''), String(b.pw || ''));
    else {
      const u = pfCheckToken_(b.tk);
      if (b.a === 'get') out = pfGet_(u);
      else if (b.a === 'save') out = pfSave_(u, b);
      else if (b.a === 'pw') out = pfChangePw_(u, String(b.old || ''), String(b.pw || ''));
      else if (b.a === 'del') out = pfDelete_(u, String(b.pw || ''));
      else if (b.a === 'rc') out = pfMakeRc_(u, String(b.pw || ''));
      else if (b.a === 'ocr') out = pfOcr_(u, b);
      else throw new Error('未知的動作');
    }
  } catch (err) {
    out = { error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- 帳號 ---------- */
function pfUsers_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('pf:users');
  if (hit) return JSON.parse(hit);
  const sh = pfSs_().getSheetByName('帳號');
  const n = sh.getLastRow();
  const users = {};
  if (n >= 2) sh.getRange(2, 1, n - 1, PF_USER_HEAD.length).getValues().forEach((r, i) => {
    const id = pfNormId_(r[U.id]);
    if (!id || users[id]) return;
    const num = (v, d) => (v === '' || !isFinite(Number(v))) ? d : Number(v);
    users[id] = {
      id: id, row: i + 2, init: String(r[U.init]).trim(), name: String(r[U.name]).trim() || id,
      admin: /管理/.test(String(r[U.role])), off: /是|y|停/i.test(String(r[U.off])),
      disc: num(r[U.disc], 0.6), minFee: num(r[U.minFee], 20), hash: String(r[U.hash]).trim(), rc: String(r[U.rc] || '').trim()
    };
  });
  cache.put('pf:users', JSON.stringify(users), 60); // 改試算表後最多 1 分鐘生效
  return users;
}
function pfNormId_(s) { return String(s || '').trim().toLowerCase(); }
function pfHashPw_(id, pw) { return pfSign_('pw|' + id + '|' + pw, ''); }
// 目前有效的密碼憑據：改過密碼用雜湊，沒改過用初始密碼
function pfCred_(u) { return u.hash || ('init:' + u.init); }

function pfLogin_(id, pw) {
  id = pfNormId_(id);
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('pf:fail:' + id) || 0), all = Number(cache.get('pf:failAll') || 0);
  if (fails >= PF_MAX_FAIL || all >= PF_MAX_FAIL_ALL) throw new Error('密碼錯太多次，請 15 分鐘後再試');
  const u = pfUsers_()[id];
  const ok = u && !u.off && (u.hash ? pfHashPw_(id, pw) === u.hash : (u.init && pw === u.init));
  if (!ok) {
    cache.put('pf:fail:' + id, String(fails + 1), PF_LOCK_SEC);
    cache.put('pf:failAll', String(all + 1), PF_LOCK_SEC);
    throw new Error(u && u.off ? '這個帳號已停用' : '帳號或密碼錯誤');
  }
  cache.remove('pf:fail:' + id);
  pfSs_().getSheetByName('帳號').getRange(u.row, U.last + 1).setValue(Utilities.formatDate(new Date(), TZ, 'yyyy/MM/dd HH:mm'));
  return { tk: pfMakeToken_(u), name: u.name, needPw: !u.hash };
}

function pfMakeToken_(u) {
  const exp = Date.now() + PF_TOKEN_DAYS * 864e5;
  const msg = u.id + '.' + exp;
  return msg + '.' + pfSign_(msg, pfCred_(u));
}

function pfCheckToken_(tk) {
  const m = String(tk || '').match(/^([^.]+)\.(\d{13})\.([\w-]+=*)$/);
  if (!m || Number(m[2]) < Date.now()) throw new Error('LOGIN');
  const u = pfUsers_()[m[1]];
  if (!u || u.off || pfSign_(m[1] + '.' + m[2], pfCred_(u)) !== m[3]) throw new Error('LOGIN');
  return u;
}

function pfSign_(msg, key) {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('PF_SECRET');
  if (!secret) { secret = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('PF_SECRET', secret); }
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(msg, secret + '|' + key));
}

function pfChangePw_(u, old, pw) {
  const okOld = u.hash ? pfHashPw_(u.id, old) === u.hash : old === u.init;
  if (!okOld) throw new Error('舊密碼不對');
  if (pw.length < 6) throw new Error('新密碼至少 6 個字');
  if (pw === old) throw new Error('新密碼要和舊的不一樣');
  const sh = pfSs_().getSheetByName('帳號');
  sh.getRange(u.row, U.init + 1).setValue('');
  sh.getRange(u.row, U.hash + 1).setValue(pfHashPw_(u.id, pw));
  CacheService.getScriptCache().remove('pf:users');
  const nu = pfUsers_()[u.id];
  return { tk: pfMakeToken_(nu), name: nu.name, needPw: false };
}

// 自己註冊：帳號 3～20 個英數字或底線；要邀請碼
function pfRegister_(b) {
  const id = pfNormId_(b.id), pw = String(b.pw || ''), name = String(b.name || '').trim().slice(0, 12), code = String(b.code || '').trim();
  const cache = CacheService.getScriptCache();
  const bad = Number(cache.get('pf:regBad') || 0), cnt = Number(cache.get('pf:regCnt') || 0);
  if (bad >= 20) throw new Error('邀請碼錯太多次，請 15 分鐘後再試');
  const inv = String(pfSettings_().invite || '').trim();
  if (!inv) throw new Error('目前沒有開放註冊，請找站長');
  if (code !== inv) { cache.put('pf:regBad', String(bad + 1), PF_LOCK_SEC); throw new Error('邀請碼不對'); }
  if (cnt >= PF_MAX_REG_HOUR) throw new Error('註冊的人太多了，請 1 小時後再試');
  if (!/^[a-z0-9_]{3,20}$/.test(id)) throw new Error('帳號要 3～20 個英文字母、數字或底線');
  if (pw.length < 6) throw new Error('密碼至少 6 個字');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    CacheService.getScriptCache().remove('pf:users');
    if (pfUsers_()[id]) throw new Error('這個帳號已經有人用了，換一個');
    const rc = pfNewRc_();
    const sh = pfSs_().getSheetByName('帳號');
    const row = sh.getLastRow() + 1;
    sh.getRange(row, 1, 1, 2).setNumberFormat('@');
    const now = Utilities.formatDate(new Date(), TZ, 'yyyy/MM/dd HH:mm');
    sh.getRange(row, 1, 1, PF_USER_HEAD.length).setValues([[id, '', name || id, '', '', 0.6, 20, pfHashPw_(id, pw), now, pfHashPw_(id, 'rc|' + rc), now]]);
    cache.put('pf:regCnt', String(cnt + 1), 3600);
    CacheService.getScriptCache().remove('pf:users');
    const u = pfUsers_()[id];
    return { tk: pfMakeToken_(u), name: u.name, needPw: false, rc: rc };
  } finally { lock.releaseLock(); }
}
function pfNewRc_() { // 復原碼：12 碼，去掉容易看錯的字
  const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 12; i++) s += ch.charAt(Math.floor(Math.random() * ch.length)) + (i === 3 || i === 7 ? '-' : '');
  return s;
}
const pfRcNorm_ = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// 忘記密碼：帳號＋復原碼 → 設新密碼，並換一組新的復原碼
function pfReset_(id, rc, pw) {
  id = pfNormId_(id);
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('pf:fail:' + id) || 0), all = Number(cache.get('pf:failAll') || 0);
  if (fails >= PF_MAX_FAIL || all >= PF_MAX_FAIL_ALL) throw new Error('錯太多次，請 15 分鐘後再試');
  const u = pfUsers_()[id];
  const norm = pfRcNorm_(rc);
  const ok = u && !u.off && u.rc && pfHashPw_(id, 'rc|' + norm.replace(/(.{4})(.{4})(.{4})/, '$1-$2-$3')) === u.rc;
  if (!ok) {
    cache.put('pf:fail:' + id, String(fails + 1), PF_LOCK_SEC);
    cache.put('pf:failAll', String(all + 1), PF_LOCK_SEC);
    throw new Error(u && !u.rc ? '這個帳號沒有復原碼，請找站長重設' : '帳號或復原碼不對');
  }
  if (pw.length < 6) throw new Error('新密碼至少 6 個字');
  const nrc = pfNewRc_();
  const sh = pfSs_().getSheetByName('帳號');
  sh.getRange(u.row, U.init + 1).setValue('');
  sh.getRange(u.row, U.hash + 1).setValue(pfHashPw_(id, pw));
  sh.getRange(u.row, U.rc + 1).setValue(pfHashPw_(id, 'rc|' + nrc));
  cache.remove('pf:fail:' + id);
  cache.remove('pf:users');
  const nu = pfUsers_()[id];
  return { tk: pfMakeToken_(nu), name: nu.name, needPw: false, rc: nrc };
}

// 自己刪帳號：要再輸入一次密碼；持股、快照、帳號一起刪
function pfDelete_(u, pw) {
  const okPw = u.hash ? pfHashPw_(u.id, pw) === u.hash : (u.init && pw === u.init);
  if (!okPw) throw new Error('密碼不對');
  if (u.admin) throw new Error('站長帳號不能在網頁刪除');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = pfSs_();
    [['持股', PF_HEAD.length], ['快照', PF_SNAP_HEAD.length]].forEach(([name, w]) => {
      const sh = ss.getSheetByName(name);
      const n = sh.getLastRow();
      if (n < 2) return;
      const keep = sh.getRange(2, 1, n - 1, w).getValues().filter(r => pfNormId_(r[0]) !== u.id);
      sh.getRange(2, 1, n - 1, w).clearContent();
      if (keep.length) sh.getRange(2, 1, keep.length, w).setValues(keep);
    });
    CacheService.getScriptCache().remove('pf:users');
    const cur = pfUsers_()[u.id]; // 重新讀列號，避免期間有人新增／刪除
    if (cur) ss.getSheetByName('帳號').deleteRow(cur.row);
    CacheService.getScriptCache().remove('pf:users');
  } finally { lock.releaseLock(); }
  return { ok: true };
}

// 還沒有復原碼的人（站長、手動開的帳號）自己產生一組；有的話會換新
function pfMakeRc_(u, pw) {
  const okPw = u.hash ? pfHashPw_(u.id, pw) === u.hash : (u.init && pw === u.init);
  if (!okPw) throw new Error('密碼不對');
  const rc = pfNewRc_();
  pfSs_().getSheetByName('帳號').getRange(u.row, U.rc + 1).setValue(pfHashPw_(u.id, 'rc|' + rc));
  CacheService.getScriptCache().remove('pf:users');
  return { rc: rc };
}

/* ---------- 讀寫 ---------- */
function pfSs_() {
  const id = PropertiesService.getScriptProperties().getProperty('PF_SHEET_ID');
  if (!id) throw new Error('尚未建立庫存試算表，請先在編輯器執行 setupPortfolio()');
  return SpreadsheetApp.openById(id);
}

function pfSettings_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('pf:set');
  if (hit) return JSON.parse(hit);
  const sh = pfSs_().getSheetByName('設定');
  const v = sh.getRange(1, 1, Math.max(1, sh.getLastRow()), 2).getValues();
  const get = (name) => { const r = v.find(x => String(x[0]).trim() === name); return r ? r[1] : ''; };
  const n = (name, d) => { const x = Number(get(name)); return get(name) === '' || !isFinite(x) ? d : x; };
  const s = { taxStk: n('證交稅_股票(%)', 0.3), taxEtf: n('證交稅_ETF(%)', 0.1), taxBond: n('證交稅_債券ETF(%)', 0), since: pfYmd_(get('上線日')), invite: String(get('註冊邀請碼')).trim() };
  cache.put('pf:set', JSON.stringify(s), 60);
  return s;
}

function pfReadHold_(uid) { // uid 省略＝全部人：{uid: {accts, order}}
  const sh = pfSs_().getSheetByName('持股');
  const n = sh.getLastRow();
  const out = {};
  if (n >= 2) {
    sh.getRange(2, 1, n - 1, 6).getValues().forEach(r => {
      const who = pfNormId_(r[0]), a = String(r[1]).trim(), c = String(r[2]).trim().toUpperCase(), shs = Number(r[4]), cost = Number(r[5]);
      if (!who || !a || (uid && who !== uid)) return;
      const h = out[who] || (out[who] = { accts: {}, order: [] });
      if (!h.accts[a]) { h.accts[a] = []; h.order.push(a); }
      if (c && shs > 0) h.accts[a].push([c, String(r[3]).trim(), shs, isFinite(cost) ? cost : 0]);
    });
  }
  return uid ? (out[uid] || { accts: {}, order: [] }) : out;
}

function pfGet_(u) {
  const s = pfSettings_();
  const h = pfReadHold_(u.id);
  const sh = pfSs_().getSheetByName('快照');
  const n = sh.getLastRow();
  let snaps = [];
  if (n >= 2) {
    const from = Math.max(2, n - 60000); // 只讀最近約 1～2 年
    snaps = sh.getRange(from, 1, n - from + 1, 8).getValues()
      .filter(r => pfNormId_(r[0]) === u.id)
      .map(r => [pfYmd_(r[1]), String(r[2]), String(r[3]), Number(r[4]), Number(r[5]), Number(r[6]), Number(r[7])])
      .filter(r => r[0] && r[2]);
  }
  const out = {
    accts: h.accts, order: h.order, snaps: snaps, name: u.name, needPw: !u.hash, admin: u.admin, hasRc: !!u.rc,
    set: { disc: u.disc, minFee: u.minFee, taxStk: s.taxStk, taxEtf: s.taxEtf, taxBond: s.taxBond, since: s.since }
  };
  if (u.admin) out.sheetUrl = pfSs_().getUrl(); // 試算表網址只給管理員
  return out;
}

// 網頁整份寫回自己的持股：accts = {帳戶: [[代號, 名稱, 股數, 總成本], ...]}，order = 帳戶順序
function pfSave_(u, b) {
  const accts = b.accts || {};
  const order = (b.order || Object.keys(accts)).filter(a => accts[a]);
  const mine = [];
  const now = Utilities.formatDate(new Date(), TZ, 'yyyy/MM/dd HH:mm');
  order.forEach(a => {
    const name = String(a).trim().slice(0, 20);
    if (!name) return;
    const list = accts[a] || [];
    if (!list.length) mine.push([u.id, name, '', '', '', '', now]); // 空帳戶也要留著
    list.forEach(r => {
      const c = String(r[0] || '').trim().toUpperCase();
      const shs = Math.round(Number(r[2]));
      const cost = Math.round(Number(r[3]) * 100) / 100;
      if (!/^[0-9][0-9A-Z]{3,5}$/.test(c) || !(shs > 0) || !isFinite(cost) || cost < 0) throw new Error('資料格式不對：' + name + ' ' + c);
      mine.push([u.id, name, c, String(r[1] || '').slice(0, 30), shs, cost, now]);
    });
  });
  if (mine.length > 300) throw new Error('持股太多（每人上限 300 筆）');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = pfSs_().getSheetByName('持股');
    const n = sh.getLastRow();
    const others = n >= 2 ? sh.getRange(2, 1, n - 1, PF_HEAD.length).getValues().filter(r => pfNormId_(r[0]) && pfNormId_(r[0]) !== u.id) : [];
    const rows = others.concat(mine);
    if (n >= 2) sh.getRange(2, 1, n - 1, PF_HEAD.length).clearContent();
    if (rows.length) {
      sh.getRange(2, 1, rows.length, 3).setNumberFormat('@');
      sh.getRange(2, 1, rows.length, PF_HEAD.length).setValues(rows);
    }
    if (b.set) {
      const us = pfSs_().getSheetByName('帳號');
      if (b.set.disc > 0 && b.set.disc <= 1) us.getRange(u.row, U.disc + 1).setValue(Number(b.set.disc));
      if (b.set.minFee >= 0 && b.set.minFee <= 100) us.getRange(u.row, U.minFee + 1).setValue(Number(b.set.minFee));
      CacheService.getScriptCache().remove('pf:users');
    }
  } finally { lock.releaseLock(); }
  return pfGet_(pfUsers_()[u.id]);
}

/* ---------- 截圖匯入：Gemini 讀券商 App 庫存截圖 ---------- */
const PF_OCR_MODEL = 'gemini-3.8-flash';
const PF_OCR_MAX_IMG = 6;          // 一次最多幾張
const PF_OCR_MAX_B64 = 2800000;    // 每張 base64 上限（約 2MB 圖）
const PF_OCR_USER_DAY = 30;        // 每人每天最多辨識幾次
const PF_OCR_ALL_DAY = 300;        // 全站每天最多幾次（防爆量計費）
const PF_OCR_PROMPT = [
  '這些是台灣券商 App 或網頁的「庫存／持股」畫面截圖（可能是同一個帳戶往下捲的好幾張，內容會重疊）。',
  '請把「目前持有的股票」逐列讀出來，只輸出 JSON。規則：',
  '1. 只要現股庫存（含零股、ETF）。不要：合計／總計列、現金、委託單、成交回報、期貨、選擇權、複委託外國股票。',
  '2. 多張截圖重疊的同一列只列一次（代號、股數、成本都一樣就是同一列）。同一檔有「現股」「融資」等不同列時，分開列。',
  '3. code：台股代號（4～6 碼，例如 2330、0050、00878、00679B）。畫面只有名稱沒有代號時 code 留空字串。',
  '4. shares：持有「股數」。欄位單位是「張」時要乘以 1000（1 張＝1000 股）；有零股要加上。只填整數。',
  '5. total_cost：總成本／付出成本／持有成本／買進成本（買進總共付出的錢）。avg_cost：成本均價／平均成本／均價。',
  '   畫面沒有的就填 null。絕對不要拿「市值、現價、參考價、損益、報酬率」當成本。',
  '6. 數字去掉逗號和單位。看不清楚的數字不要猜，填 null，並把該檔寫進 unclear。',
  '7. 畫面不是庫存頁、或看不到任何持股，rows 給空陣列，note 說明看到的是什麼。'
].join('\n');

function pfOcr_(u, b) {
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('GEMINI_KEY');
  if (!key) throw new Error('截圖匯入還沒開通（管理員要先設定 GEMINI_KEY）');
  const imgs = Array.isArray(b.imgs) ? b.imgs : [];
  if (!imgs.length) throw new Error('沒有收到截圖');
  if (imgs.length > PF_OCR_MAX_IMG) throw new Error('一次最多 ' + PF_OCR_MAX_IMG + ' 張截圖');
  const parts = [{ text: PF_OCR_PROMPT }];
  imgs.forEach((im, i) => {
    const m = String(im && im.m || '');
    const d = String(im && im.d || '');
    if (!/^image\/(jpeg|png|webp)$/.test(m) || !d || d.length > PF_OCR_MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(d)) throw new Error('第 ' + (i + 1) + ' 張圖片格式或大小不對');
    parts.push({ inline_data: { mime_type: m, data: d } });
  });

  // 用量上限（每人、全站，以台灣日期算）
  const day = Utilities.formatDate(new Date(), TZ, 'yyyyMMdd');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const kU = 'PF_OCR_' + day + '_' + u.id, kA = 'PF_OCR_' + day;
    const nU = Number(props.getProperty(kU) || 0), nA = Number(props.getProperty(kA) || 0);
    if (nU >= PF_OCR_USER_DAY) throw new Error('今天的截圖辨識次數用完了（每人每天 ' + PF_OCR_USER_DAY + ' 次），明天再試或改用貼上匯入');
    if (nA >= PF_OCR_ALL_DAY) throw new Error('今天全站的截圖辨識量已達上限，明天再試或改用貼上匯入');
    // 先清掉以前日期的計數
    Object.keys(props.getProperties()).forEach(k => { if (/^PF_OCR_\d{8}/.test(k) && k.slice(7, 15) !== day) props.deleteProperty(k); });
    props.setProperty(kU, String(nU + 1));
    props.setProperty(kA, String(nA + 1));
  } finally { lock.releaseLock(); }

  const num = { type: 'NUMBER', nullable: true };
  const body = {
    contents: [{ role: 'user', parts: parts }],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          rows: { type: 'ARRAY', items: { type: 'OBJECT', properties: { code: { type: 'STRING' }, name: { type: 'STRING' }, shares: num, total_cost: num, avg_cost: num }, required: ['code', 'name', 'shares', 'total_cost', 'avg_cost'] } },
          unclear: { type: 'ARRAY', items: { type: 'STRING' } },
          note: { type: 'STRING' }
        },
        required: ['rows', 'unclear', 'note']
      }
    },
    store: false // 不在 Google 端留存這次的圖片和結果
  };
  const model = props.getProperty('GEMINI_MODEL') || PF_OCR_MODEL;
  const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body)
  });
  const code = res.getResponseCode();
  if (code !== 200) {
    Logger.log('Gemini ' + code + ' ' + res.getContentText().slice(0, 500));
    if (code === 429) throw new Error('辨識服務忙碌中，請過一分鐘再試');
    if (code === 404) throw new Error('辨識模型 ' + model + ' 已下架，請管理員更新 GEMINI_MODEL');
    throw new Error('截圖辨識失敗（' + code + '），請稍後再試或改用貼上匯入');
  }
  let out;
  try {
    const j = JSON.parse(res.getContentText());
    const t = (((j.candidates || [])[0] || {}).content || {}).parts || [];
    out = JSON.parse(t.map(p => p.text || '').join(''));
  } catch (e) { throw new Error('辨識結果看不懂，請換一張清楚一點的截圖再試'); }

  const clean = (v) => { const n = Number(v); return v == null || v === '' || !isFinite(n) || n < 0 ? null : n; };
  const seen = {};
  const rows = [];
  (out.rows || []).forEach(r => {
    const c = String(r.code || '').trim().toUpperCase();
    const row = { c: /^[0-9][0-9A-Z]{3,5}$/.test(c) ? c : '', n: String(r.name || '').trim().slice(0, 30), s: clean(r.shares), t: clean(r.total_cost), a: clean(r.avg_cost) };
    if (!row.c && !row.n) return;
    const k = [row.c || row.n, row.s, row.t, row.a].join('|');
    if (seen[k]) return; // 重疊截圖的重複列
    seen[k] = 1;
    rows.push(row);
  });
  return { rows: rows.slice(0, 300), unclear: (out.unclear || []).map(String).slice(0, 30), note: String(out.note || '').slice(0, 200) };
}

/* ---------- 每日收盤快照（所有帳號一起記） ---------- */
function pfSnapshot() {
  const today = ymd_(new Date());
  const hm = Number(Utilities.formatDate(new Date(), TZ, 'HHmm'));
  if (hm < 1335) { Logger.log('還沒收盤'); return; }
  const ss = pfSs_();
  const sh = ss.getSheetByName('快照');
  const n = sh.getLastRow();
  if (n >= 2 && pfYmd_(sh.getRange(n, 2).getValue()) === today) { Logger.log('今天已記過'); return; }
  const all = pfReadHold_();
  const users = pfUsers_();
  const codes = [];
  Object.keys(all).forEach(id => { if (users[id] && !users[id].off) all[id].order.forEach(a => all[id].accts[a].forEach(r => { if (codes.indexOf(r[0]) < 0) codes.push(r[0]); })); });
  if (!codes.length) { Logger.log('沒有持股'); return; }
  const px = {};
  let date = '';
  for (let i = 0; i < codes.length; i += 40) {
    const d = getTab_('自選', codes.slice(i, i + 40));
    if (d.stale) throw new Error('報價是舊資料，稍後補跑');
    date = d.date;
    d.groups.forEach(g => g.items.forEach(x => {
      if (x.p == null) return;
      px[x.c] = { p: x.p, y: x.nt ? x.p : Math.round((x.p - (x.chg || 0)) * 100) / 100 };
    }));
  }
  if (date !== today) { Logger.log('今天沒開盤（資料日 ' + date + '）'); return; }
  const rows = [];
  Object.keys(all).forEach(id => {
    if (!users[id] || users[id].off) return;
    all[id].order.forEach(a => all[id].accts[a].forEach(r => {
      const q = px[r[0]];
      if (q) rows.push([id, today, a, r[0], r[2], q.p, q.y, r[3]]);
    }));
  });
  if (!rows.length) return;
  sh.getRange(n + 1, 1, rows.length, 4).setNumberFormat('@');
  sh.getRange(n + 1, 1, rows.length, PF_SNAP_HEAD.length).setValues(rows);
  if (!pfSettings_().since) {
    const st = ss.getSheetByName('設定');
    const v = st.getRange(1, 1, st.getLastRow(), 1).getValues().map(r => String(r[0]).trim());
    st.getRange(v.indexOf('上線日') + 1, 2).setNumberFormat('@').setValue(today);
    CacheService.getScriptCache().remove('pf:set');
  }
  Logger.log('快照 ' + today + '：' + rows.length + ' 筆');
}

/* ---------- 安裝／升級（重複執行不會清資料）---------- */
function setupPortfolio() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('PF_SHEET_ID');
  let ss;
  if (id) ss = SpreadsheetApp.openById(id);
  else {
    ss = SpreadsheetApp.create('彈指神通・庫存損益（私人）');
    props.setProperty('PF_SHEET_ID', ss.getId());
  }
  // v1 → v2：舊版「設定」B2 的密碼搬成管理員帳號 cayman；持股、快照前面加「使用者」欄
  let oldPw = '';
  const st0 = ss.getSheetByName('設定');
  if (st0 && String(st0.getRange('A2').getValue()).trim() === '密碼') {
    oldPw = String(st0.getRange('B2').getValue()).trim();
    st0.deleteRow(2);
    // 手續費改成每個帳號各自設定（帳號分頁），舊的兩列移除
    for (let i = st0.getLastRow(); i >= 2; i--) if (/^(手續費折扣|最低手續費)$/.test(String(st0.getRange(i, 1).getValue()).trim())) st0.deleteRow(i);
  }
  const hold = ss.getSheetByName('持股') || ss.getSheets()[0];
  hold.setName('持股');
  pfAddUserCol_(hold, PF_HEAD, 'cayman');
  hold.getRange('A:C').setNumberFormat('@');
  const snap = ss.getSheetByName('快照') || ss.insertSheet('快照');
  pfAddUserCol_(snap, PF_SNAP_HEAD, 'cayman');
  snap.getRange('A:D').setNumberFormat('@');

  let us = ss.getSheetByName('帳號');
  if (us) us.getRange(1, 1, 1, PF_USER_HEAD.length).setValues([PF_USER_HEAD]); // 補新欄位表頭
  if (!us) {
    us = ss.insertSheet('帳號', 0);
    us.getRange(1, 1, 1, PF_USER_HEAD.length).setValues([PF_USER_HEAD]);
    us.getRange('A:B').setNumberFormat('@');
    us.getRange(2, 1, 1, 7).setValues([['cayman', oldPw, 'Cayman', '管理員', '', 0.6, 20]]);
    us.getRange(2, U.made + 1).setValue(Utilities.formatDate(new Date(), TZ, 'yyyy/MM/dd HH:mm'));
  }
  let st = ss.getSheetByName('設定');
  if (!st) st = ss.insertSheet('設定');
  if (st.getLastRow() < 1) st.getRange(1, 1, 1, 3).setValues([['項目', '數值', '說明']]);
  const have = st.getRange(1, 1, st.getLastRow(), 1).getValues().map(r => String(r[0]).trim());
  PF_SET.forEach(r => { const i = have.indexOf(r[0]); if (i < 0) st.appendRow(r); else st.getRange(i + 1, 3).setValue(r[2]); });
  st.getRange('B:B').setNumberFormat('@'); // 邀請碼保持原樣（0123 不會變 123）
  pfFormat_(ss);
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'pfSnapshot').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('pfSnapshot').timeBased().everyDays(1).atHour(14).inTimezone(TZ).create();
  ScriptApp.newTrigger('pfSnapshot').timeBased().everyDays(1).atHour(15).inTimezone(TZ).create();
  CacheService.getScriptCache().removeAll(['pf:set', 'pf:users']);
  Logger.log('庫存試算表：' + ss.getUrl() + (oldPw ? '\n已把舊密碼搬到「帳號」分頁 cayman 的初始密碼' : ''));
  return ss.getUrl();
}

function pfAddUserCol_(sh, head, who) {
  if (sh.getLastRow() < 1) { sh.getRange(1, 1, 1, head.length).setValues([head]); return; }
  if (String(sh.getRange('A1').getValue()).trim() === '使用者') return;
  sh.insertColumnBefore(1);
  sh.getRange(1, 1, 1, head.length).setValues([head]);
  const n = sh.getLastRow();
  if (n >= 2) sh.getRange(2, 1, n - 1, 1).setValues(Array.from({ length: n - 1 }, () => [who]));
}

function pfFormat_(ss) {
  ss.getSheets().forEach(sh => {
    const r = sh.getDataRange();
    r.setFontFamily('Arial').setFontSize(9);
    sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold');
    r.setBorder(true, true, true, true, true, true, '#d9d9d9', SpreadsheetApp.BorderStyle.SOLID);
    sh.setFrozenRows(1);
    sh.autoResizeColumns(1, sh.getLastColumn());
  });
}

function pfYmd_(v) {
  if (v instanceof Date) return ymd_(v);
  const s = String(v || '').replace(/\D/g, '');
  return s.length === 8 ? s : '';
}
