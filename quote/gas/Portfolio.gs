/**
 * 彈指神通・庫存損益 GAS 後端 v2（多人版；和 Code.gs 放在同一個專案）
 * - 所有人的持股、快照都放在管理員的「私人」試算表（setupPortfolio() 建立），每列標明是哪個帳號的
 * - 帳號：管理員在「帳號」分頁新增一列（帳號、初始密碼、名稱）；對方第一次登入後在網頁改成自己的密碼，
 *         改完試算表只留雜湊、初始密碼自動清掉（管理員看不到對方的新密碼）
 * - 網頁用 POST 呼叫（密碼不放在網址上）：login / get / save / pw
 * - 登入後發 30 天通行證；改密碼、停用帳號 → 該帳號舊通行證全部失效
 * - 同一帳號連錯 8 次鎖 15 分鐘；全站 15 分鐘內錯 40 次也先鎖
 * - 每天收盤記快照：每天 14 點、15 點各跑一次（第二次是補跑；已記過、週末、休市自動跳過）
 * 安裝／升級：編輯器執行 setupPortfolio（重複執行不會清資料）→ 部署新版本
 */

const PF_TOKEN_DAYS = 30;
const PF_MAX_FAIL = 8;
const PF_MAX_FAIL_ALL = 40;
const PF_LOCK_SEC = 900;
const PF_USER_HEAD = ['帳號', '初始密碼', '名稱', '角色', '停用', '手續費折扣', '最低手續費', '密碼雜湊（系統）', '最後登入（系統）'];
const PF_HEAD = ['使用者', '帳戶', '代號', '名稱', '股數', '總成本', '更新時間'];
const PF_SNAP_HEAD = ['使用者', '日期', '帳戶', '代號', '股數', '收盤', '昨收', '總成本'];
const PF_SET = [ // [項目, 預設值, 說明]
  ['證交稅_股票(%)', 0.3, ''],
  ['證交稅_ETF(%)', 0.1, ''],
  ['證交稅_債券ETF(%)', 0, '代號結尾 B 的債券 ETF 目前停徵'],
  ['上線日', '', '第一次記快照的日期（系統自動填）'],
  ['開帳號', '', '在「帳號」分頁加一列：帳號（英數字）、初始密碼、名稱。對方登入後在網頁改成自己的密碼。停用填「是」']
];
const U = { id: 0, init: 1, name: 2, role: 3, off: 4, disc: 5, minFee: 6, hash: 7, last: 8 }; // 帳號分頁欄位

/* ---------- 入口 ---------- */
function doPost(e) {
  let out;
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (b.a === 'login') out = pfLogin_(String(b.id || ''), String(b.pw || ''));
    else {
      const u = pfCheckToken_(b.tk);
      if (b.a === 'get') out = pfGet_(u);
      else if (b.a === 'save') out = pfSave_(u, b);
      else if (b.a === 'pw') out = pfChangePw_(u, String(b.old || ''), String(b.pw || ''));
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
      disc: num(r[U.disc], 0.6), minFee: num(r[U.minFee], 20), hash: String(r[U.hash]).trim()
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
  const s = { taxStk: n('證交稅_股票(%)', 0.3), taxEtf: n('證交稅_ETF(%)', 0.1), taxBond: n('證交稅_債券ETF(%)', 0), since: pfYmd_(get('上線日')) };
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
    accts: h.accts, order: h.order, snaps: snaps, name: u.name, needPw: !u.hash,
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
  if (!us) {
    us = ss.insertSheet('帳號', 0);
    us.getRange(1, 1, 1, PF_USER_HEAD.length).setValues([PF_USER_HEAD]);
    us.getRange('A:B').setNumberFormat('@');
    us.getRange(2, 1, 1, 7).setValues([['cayman', oldPw, 'Cayman', '管理員', '', 0.6, 20]]);
  }
  let st = ss.getSheetByName('設定');
  if (!st) st = ss.insertSheet('設定');
  if (st.getLastRow() < 1) st.getRange(1, 1, 1, 3).setValues([['項目', '數值', '說明']]);
  const have = st.getRange(1, 1, st.getLastRow(), 1).getValues().map(r => String(r[0]).trim());
  PF_SET.forEach(r => { if (have.indexOf(r[0]) < 0) st.appendRow(r); });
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
