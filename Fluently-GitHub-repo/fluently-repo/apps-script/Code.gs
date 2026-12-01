/**
 * SRH IELTS  -  Google Sheet database  (Google Apps Script)
 *
 * FOUR tabs only, no matter how many users you have (created automatically):
 *
 *  1) "Users"    one row per account. Every value has its own column:
 *       username | passwordHash | role | status | resetPassword | createdAt | lastLogin | lastSaved |
 *       trialEndsAt | subscriptionEndsAt | plan | totalPaid |
 *       progressPct | daysCompleted | lessonsCompleted | checkpointsDone | vocabWords | mockTests |
 *       latestMock | streakDays | targetBand | examDate | planStart
 *
 *     YOU CAN EDIT (the app notices within about a minute):
 *       role                 user / admin           (dropdown)
 *       status               active / disabled      (dropdown; disabled = logged out, cannot log in)
 *       resetPassword        type a NEW temporary password; the user logs in with it, then the app stores it
 *                            safely (hashed) and clears this cell
 *       trialEndsAt          end of the free trial, e.g. 2026-12-31  (or a full timestamp)
 *       subscriptionEndsAt   end of the paid subscription, same format. Empty = not subscribed.
 *     READ-ONLY (the app rewrites them): lastSaved, plan, totalPaid, and the growth columns progressPct ... planStart.
 *     passwordHash is a one-way hash. Real passwords are never stored (and cannot be recovered).
 *
 *  2) "Data"     one row per user holding that user's planner data, one column per field:
 *       username | updatedAt | start | target | exam | days | sess | lessons | vocab | mocks | notes | ...
 *     Edit a cell (e.g. target = 7.5) and it shows up in that user's app within about a minute.
 *     Cells hold JSON: numbers like 7, text like "2027-03-01", lists like [1,2], objects like {"1":true}.
 *     A very long field continues in extra columns named  field~2, field~3 ...  (do not rename them).
 *
 *  3) "Payments" one row per payment request: id | username | planId | planName | amount | days | method | trxId |
 *       senderNumber | note | status | createdAt | decidedAt | decidedNote | grantedUntil
 *     Approve or reject payments in the app's Admin panel (editing status here does NOT give the user access).
 *
 *  4) "Settings" the app's own settings (Gemini keys, prices, logo, messages ...), saved here ENCRYPTED so a host whose
 *       disk is wiped on every restart (free hosting) loses nothing. Do not edit or delete this tab.
 *
 * LIMITS (be aware): a Google spreadsheet can hold 10,000,000 cells in total. One user needs roughly 40 cells,
 * so about 200,000+ users fit. Google Sheets is a spreadsheet, not a fast database: it is fine for hundreds to a
 * few thousand people using the app at the same time. For far more, move to a real database.
 *
 * Users from the older version (one "u_<name>" tab each) are moved into "Data" automatically the first time they
 * open the app; the old tab is then deleted.
 *
 * DEPLOY:  Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone
 *          After changing this code: Deploy > Manage deployments > pencil > Version: New version > Deploy
 * Then paste the Web App URL and the API_SECRET below into the app's Admin panel > Google Sheet.
 */

// >>> CHANGE THIS to a long random string (use the same value in the Admin panel)
var API_SECRET = 'CHANGE_ME_TO_A_LONG_RANDOM_STRING';

var USERS_SHEET = 'Users';
var DATA_SHEET = 'Data';
var PAYMENTS_SHEET = 'Payments';
var SETTINGS_SHEET = 'Settings';
var LEGACY_PREFIX = 'u_';
var CHUNK = 45000; // a Sheets cell holds max 50,000 characters

var CORE = ['username', 'passwordHash', 'role', 'status', 'resetPassword', 'createdAt', 'lastLogin', 'lastSaved'];
var BILLING = ['trialEndsAt', 'subscriptionEndsAt', 'plan', 'totalPaid'];
var SUMMARY = ['progressPct', 'daysCompleted', 'lessonsCompleted', 'checkpointsDone', 'vocabWords', 'mockTests',
               'latestMock', 'streakDays', 'targetBand', 'examDate', 'planStart'];
var USER_HEADERS = CORE.concat(BILLING, SUMMARY);
var PAY_HEADERS = ['id', 'username', 'planId', 'planName', 'amount', 'days', 'method', 'trxId', 'senderNumber',
                   'note', 'status', 'createdAt', 'decidedAt', 'decidedNote', 'grantedUntil'];
var RESERVED = ['username', 'updatedAt'];

function doGet() {
  // Opening the URL in a browser only proves the script is deployed. No data is exposed.
  return out({ ok: true, message: 'SRH IELTS database is running. POST only.' });
}

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    if (!req || req.secret !== API_SECRET || API_SECRET === 'CHANGE_ME_TO_A_LONG_RANDOM_STRING') {
      return out({ ok: false, error: 'Unauthorized (check API_SECRET)' });
    }
    switch (req.action) {
      case 'ping':          return out({ ok: true, time: new Date().toISOString(), sheet: SpreadsheetApp.getActive().getName() });
      case 'getUser':       return out({ ok: true, user: getUser(cleanName(req.username)) });
      case 'createUser':    return out({ ok: true, created: createUser(cleanName(req.username), String(req.passwordHash || ''), String(req.trialEndsAt || '')) });
      case 'updateUser':    return out({ ok: true, updated: updateUser(cleanName(req.username), req.patch || {}) });
      case 'listUsers':     return out(Object.assign({ ok: true }, listUsers(req)));
      case 'deleteUser':    return out({ ok: true, deleted: deleteUser(cleanName(req.username)) });
      case 'touchLogin':    touchLogin(cleanName(req.username)); return out({ ok: true });
      case 'stats':         return out({ ok: true, stats: stats() });
      case 'load':          return out(Object.assign({ ok: true }, loadState(cleanName(req.username))));
      case 'save':          return out({ ok: true, savedAt: saveState(cleanName(req.username), req.state, req.summary || {}, false) });
      case 'addPayment':    addPayment(req.payment || {}); return out({ ok: true });
      case 'getPayment':    return out({ ok: true, payment: getPayment(String(req.id || '')) });
      case 'updatePayment': return out({ ok: true, updated: updatePayment(String(req.id || ''), req.patch || {}) });
      case 'listPayments':  return out({ ok: true, payments: listPayments(req) });
      case 'trxExists':     return out({ ok: true, exists: trxExists(String(req.trxId || '')) });
      case 'kvGet':         return out({ ok: true, doc: kvGet(String(req.name || '')) });
      case 'kvSet':         return out({ ok: true, updatedAt: kvSet(String(req.name || ''), req.value) });
      case 'kvMeta':        return out({ ok: true, meta: kvMeta(req.names || []) });
      case 'lookup':        return out(lookup(req.word));
      default:              return out({ ok: false, error: 'Unknown action: ' + req.action });
    }
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function cleanName(u) {
  var n = String(u || '').toLowerCase();
  if (!/^[a-z0-9][a-z0-9_.-]{2,23}$/.test(n)) throw new Error('Bad username');
  return n;
}

/** Only used when rows or columns are added/removed (the rare, structural changes). Plain reads and
 *  in-place row updates run in parallel, which keeps the app fast. */
function withLock(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ============================ grid helpers ============================ */

function ensureGrid(sh, rows, cols) {
  if (cols > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
  if (rows > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), Math.max(rows - sh.getMaxRows(), 500));
}

function getOrCreate(name, headers, color) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    ensureGrid(sh, 2, headers.length);
    sh.getRange(1, 1, 1, headers.length).setNumberFormat('@').setValues([headers]).setFontWeight('bold').setBackground(color);
    sh.setFrozenRows(1);
    sh.setFrozenColumns(1);
  }
  return sh;
}

/** column name -> 1-based column number, read from the header row (you may reorder columns) */
function colMap(sh) {
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var headers = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  var m = {};
  for (var i = 0; i < headers.length; i++) if (headers[i] !== '') m[String(headers[i])] = i + 1;
  return m;
}

/** Row of an exact value in a column, found by Sheets itself (fast even with very many rows). */
function findRow(sh, col, text) {
  var n = sh.getMaxRows() - 1;
  if (n < 1 || !col) return -1;
  var f = sh.getRange(2, col, n, 1).createTextFinder(text).matchEntireCell(true).matchCase(false).findNext();
  return f ? f.getRow() : -1;
}

function readRow(sh, row) {
  return sh.getRange(row, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0];
}

function rowToObj(cols, vals) {
  var o = {};
  for (var name in cols) if (cols.hasOwnProperty(name)) {
    var v = vals[cols[name] - 1];
    o[name] = v === null || v === undefined ? '' : String(v);
  }
  return o;
}

/** Changes some fields of one row with a single read and a single write. */
function writeFields(sh, cols, row, fields) {
  var vals = readRow(sh, row);
  for (var name in fields) if (fields.hasOwnProperty(name) && cols[name]) {
    while (vals.length < cols[name]) vals.push('');
    vals[cols[name] - 1] = String(fields[name]);
  }
  sh.getRange(row, 1, 1, vals.length).setNumberFormat('@').setValues([vals]); // text: never treated as a formula
}

function addMissingHeaders(sh, names) {
  var cols = colMap(sh);
  var next = Math.max(sh.getLastColumn(), 1);
  for (var i = 0; i < names.length; i++) {
    if (!cols[names[i]]) {
      next++;
      ensureGrid(sh, 2, next);
      sh.getRange(1, next).setNumberFormat('@').setValue(names[i]).setFontWeight('bold');
      cols[names[i]] = next;
    }
  }
  return cols;
}

/* ============================ Users ============================ */

function usersSheet() {
  var sh = getOrCreate(USERS_SHEET, USER_HEADERS, '#e8eaf6');
  var cols = colMap(sh);
  var missing = USER_HEADERS.filter(function (h) { return !cols[h]; });
  if (missing.length) withLock(function () { addMissingHeaders(sh, missing); });
  return sh;
}

function getUser(username) {
  var sh = usersSheet();
  var cols = colMap(sh);
  var row = findRow(sh, cols.username, username);
  return row < 0 ? null : rowToObj(cols, readRow(sh, row));
}

function applyDropdowns(sh, cols, row) {
  var roleRule = SpreadsheetApp.newDataValidation().requireValueInList(['user', 'admin'], true).setAllowInvalid(false).build();
  var statusRule = SpreadsheetApp.newDataValidation().requireValueInList(['active', 'disabled'], true).setAllowInvalid(false).build();
  sh.getRange(row, cols.role).setDataValidation(roleRule);
  sh.getRange(row, cols.status).setDataValidation(statusRule);
}

function createUser(username, passwordHash, trialEndsAt) {
  if (!passwordHash) throw new Error('Missing password hash');
  var sh = usersSheet();
  return withLock(function () {
    var cols = colMap(sh);
    if (findRow(sh, cols.username, username) > 0) return false;
    var row = Math.max(sh.getLastRow(), 1) + 1;
    ensureGrid(sh, row, sh.getLastColumn());
    writeFields(sh, cols, row, {
      username: username, passwordHash: passwordHash, role: 'user', status: 'active',
      createdAt: new Date().toISOString(), trialEndsAt: trialEndsAt
    });
    applyDropdowns(sh, cols, row);
    return true;
  });
}

function updateUser(username, patch) {
  var sh = usersSheet();
  var cols = colMap(sh);
  var row = findRow(sh, cols.username, username);
  if (row < 0) return false;
  var f = {};
  if (patch.passwordHash !== undefined) f.passwordHash = patch.passwordHash;
  if (patch.role === 'user' || patch.role === 'admin') f.role = patch.role;
  if (patch.status === 'active' || patch.status === 'disabled') f.status = patch.status;
  if (patch.resetPassword !== undefined) f.resetPassword = patch.resetPassword;
  if (patch.clearResetPassword) f.resetPassword = '';
  if (patch.trialEndsAt !== undefined) f.trialEndsAt = patch.trialEndsAt;
  if (patch.subscriptionEndsAt !== undefined) f.subscriptionEndsAt = patch.subscriptionEndsAt;
  if (patch.plan !== undefined) f.plan = patch.plan;
  if (patch.totalPaid !== undefined) f.totalPaid = patch.totalPaid;
  writeFields(sh, cols, row, f);
  if (f.role || f.status) applyDropdowns(sh, cols, row);
  return true;
}

function touchLogin(username) {
  var sh = usersSheet();
  var cols = colMap(sh);
  var row = findRow(sh, cols.username, username);
  if (row > 0) writeFields(sh, cols, row, { lastLogin: new Date().toISOString() });
}

/** Newest accounts first. Paged, so a huge sheet is never read all at once. */
function listUsers(req) {
  var sh = usersSheet();
  var cols = colMap(sh);
  var lastRow = sh.getLastRow();
  var offset = Math.max(0, Number(req.offset) || 0);
  var limit = Math.min(100, Math.max(1, Number(req.limit) || 25));
  var q = String(req.q || '').trim().toLowerCase();
  var users = [];
  var lastCol = Math.max(sh.getLastColumn(), 1);

  if (q) {
    var rows = [];
    var found = sh.getRange(2, cols.username, Math.max(sh.getMaxRows() - 1, 1), 1)
      .createTextFinder(q).matchEntireCell(false).matchCase(false).findAll();
    for (var i = 0; i < found.length; i++) rows.push(found[i].getRow());
    rows.sort(function (a, b) { return b - a; });
    var page = rows.slice(offset, offset + limit);
    for (var j = 0; j < page.length; j++) users.push(rowToObj(cols, sh.getRange(page[j], 1, 1, lastCol).getValues()[0]));
    return { users: users, total: rows.length };
  }

  var total = Math.max(lastRow - 1, 0);
  var endRow = lastRow - offset;
  var startRow = Math.max(2, endRow - limit + 1);
  if (endRow >= startRow) {
    var block = sh.getRange(startRow, 1, endRow - startRow + 1, lastCol).getValues();
    for (var k = block.length - 1; k >= 0; k--) {
      var o = rowToObj(cols, block[k]);
      if (o.username) users.push(o);
    }
  }
  return { users: users, total: total };
}

function endMs(s) {
  s = String(s || '').trim();
  if (!s) return NaN;
  return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + 'T23:59:59Z' : s);
}

/** Dashboard numbers: reads only four columns, however many users there are. */
function stats() {
  var sh = usersSheet();
  var cols = colMap(sh);
  var n = sh.getLastRow() - 1;
  var res = { total: 0, active: 0, disabled: 0, avgProgress: 0, trial: 0, subscribed: 0, expired: 0, revenue: 0 };
  if (n > 0) {
    var col = function (name) { return sh.getRange(2, cols[name], n, 1).getValues(); };
    var st = col('status'), pr = col('progressPct'), tr = col('trialEndsAt'), su = col('subscriptionEndsAt'), un = col('username');
    var now = Date.now(), sum = 0;
    for (var i = 0; i < n; i++) {
      if (!un[i][0]) continue;
      res.total++;
      if (String(st[i][0]).toLowerCase() === 'disabled') res.disabled++; else res.active++;
      sum += Number(pr[i][0]) || 0;
      var s = endMs(su[i][0]), t = endMs(tr[i][0]);
      if (s > now) res.subscribed++;
      else if (isNaN(t) || t > now) res.trial++;   // no date yet = trial starts when the user next opens the app
      else res.expired++;
    }
    res.avgProgress = res.total ? Math.round(sum / res.total) : 0;
  }
  var ps = SpreadsheetApp.getActive().getSheetByName(PAYMENTS_SHEET);
  if (ps && ps.getLastRow() > 1) {
    var pc = colMap(ps);
    var pn = ps.getLastRow() - 1;
    var am = ps.getRange(2, pc.amount, pn, 1).getValues();
    var ss = ps.getRange(2, pc.status, pn, 1).getValues();
    for (var j = 0; j < pn; j++) if (String(ss[j][0]).toLowerCase() === 'approved') res.revenue += Number(am[j][0]) || 0;
  }
  return res;
}

function deleteUser(username) {
  var sh = usersSheet();
  var ss = SpreadsheetApp.getActive();
  return withLock(function () {
    var cols = colMap(sh);
    var row = findRow(sh, cols.username, username);
    if (row < 0) return false;
    sh.deleteRow(row);
    var d = ss.getSheetByName(DATA_SHEET);
    if (d) {
      var dr = findRow(d, colMap(d).username, username);
      if (dr > 0) d.deleteRow(dr);
    }
    var old = ss.getSheetByName(LEGACY_PREFIX + username);
    if (old) ss.deleteSheet(old);
    return true;
  });
}

/* ============================ Data (one row per user) ============================ */

function dataSheet() {
  return getOrCreate(DATA_SHEET, ['username', 'updatedAt'], '#e0f2f1');
}

function colKey(key) { return RESERVED.indexOf(key) >= 0 ? '_' + key : key; }
function keyOfCol(name) { return /^_(username|updatedAt)$/.test(name) ? name.slice(1) : name; }

/** state object -> { columnName: text }  (long values continue in "name~2", "name~3" ...) */
function planWrite(state) {
  var map = {}, names = [];
  for (var key in state) {
    if (!state.hasOwnProperty(key) || state[key] === undefined) continue;
    var json = JSON.stringify(state[key]);
    var base = colKey(key);
    for (var i = 0, part = 1; i < json.length || part === 1; i += CHUNK, part++) {
      var name = part === 1 ? base : base + '~' + part;
      map[name] = json.substr(i, CHUNK);
      names.push(name);
    }
  }
  return { map: map, names: names };
}

function stateFromRow(headers, vals) {
  var raw = {}, order = [];
  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i]);
    if (!h || h === 'username' || h === 'updatedAt') continue;
    var m = /^(.*)~(\d+)$/.exec(h);
    var base = m ? m[1] : h;
    var part = m ? Number(m[2]) : 1;
    var v = vals[i] === null || vals[i] === undefined ? '' : String(vals[i]);
    if (!raw.hasOwnProperty(base)) { raw[base] = []; order.push(base); }
    raw[base][part - 1] = v;
  }
  var state = {}, any = false;
  for (var k = 0; k < order.length; k++) {
    var text = (raw[order[k]] || []).join('');
    if (text === '') continue;
    any = true;
    try { state[keyOfCol(order[k])] = JSON.parse(text); } catch (e) { state[keyOfCol(order[k])] = text; } // typed by hand
  }
  return any ? state : null;
}

function loadState(username) {
  var sh = dataSheet();
  var cols = colMap(sh);
  var row = findRow(sh, cols.username, username);
  if (row < 0) return migrateLegacy(username);
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var headers = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  var vals = sh.getRange(row, 1, 1, lastCol).getValues()[0];
  var state = stateFromRow(headers, vals);
  return { state: state, savedAt: state ? String(vals[cols.updatedAt - 1] || '') : '' };
}

function saveState(username, state, summary, skipUsers) {
  if (!state || typeof state !== 'object') throw new Error('Bad state');
  var sh = dataSheet();
  var plan = planWrite(state);
  var cols = colMap(sh);
  var row = findRow(sh, cols.username, username);
  var missing = plan.names.filter(function (n) { return !cols[n]; });
  var now = new Date().toISOString();

  var write = function () {
    cols = colMap(sh);
    if (missing.length) cols = addMissingHeaders(sh, missing);
    row = findRow(sh, cols.username, username);
    if (row < 0) { row = Math.max(sh.getLastRow(), 1) + 1; ensureGrid(sh, row, sh.getLastColumn()); }
    var lastCol = Math.max(sh.getLastColumn(), 1);
    var vals = [];
    for (var i = 0; i < lastCol; i++) vals.push('');
    vals[cols.username - 1] = username;
    vals[cols.updatedAt - 1] = now;
    for (var name in plan.map) if (plan.map.hasOwnProperty(name)) vals[cols[name] - 1] = plan.map[name];
    sh.getRange(row, 1, 1, lastCol).setNumberFormat('@').setValues([vals]); // fields not in the state are cleared
  };

  if (row < 0 || missing.length) withLock(write); else write();

  if (!skipUsers) {
    var us = usersSheet();
    var uc = colMap(us);
    var ur = findRow(us, uc.username, username);
    if (ur > 0) {
      var f = { lastSaved: now };
      for (var s = 0; s < SUMMARY.length; s++) if (summary && summary.hasOwnProperty(SUMMARY[s])) f[SUMMARY[s]] = summary[SUMMARY[s]];
      writeFields(us, uc, ur, f);
    }
  }
  return now;
}

/** Older versions kept every user in their own "u_<name>" tab. Move such a user into "Data", then delete the tab. */
function migrateLegacy(username) {
  var ss = SpreadsheetApp.getActive();
  var old = ss.getSheetByName(LEGACY_PREFIX + username);
  if (!old || old.getLastRow() < 2) return { state: null, savedAt: '' };
  var rows = old.getRange(2, 1, old.getLastRow() - 1, 4).getValues();
  var order = [], raw = {};
  for (var i = 0; i < rows.length; i++) {
    var key = String(rows[i][0]).trim();
    if (!key) continue;
    if (!raw.hasOwnProperty(key)) { raw[key] = ''; order.push(key); }
    raw[key] += String(rows[i][2] == null ? '' : rows[i][2]);
  }
  if (!order.length) return { state: null, savedAt: '' };
  var state = {};
  for (var k = 0; k < order.length; k++) {
    try { state[order[k]] = JSON.parse(raw[order[k]]); } catch (e) { state[order[k]] = raw[order[k]]; }
  }
  var savedAt = saveState(username, state, {}, true);
  var back = loadState(username); // only delete the old tab once the new row reads back identically
  if (back.state && stable(back.state) === stable(state)) ss.deleteSheet(old);
  return { state: state, savedAt: savedAt };
}

/** JSON text with sorted keys, so two equal objects always compare equal whatever their key order. */
function stable(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
}

/* ============================ Payments ============================ */

function paymentsSheet() {
  var sh = getOrCreate(PAYMENTS_SHEET, PAY_HEADERS, '#fff8e1');
  return sh;
}

function addPayment(p) {
  var sh = paymentsSheet();
  withLock(function () {
    var cols = colMap(sh);
    var row = Math.max(sh.getLastRow(), 1) + 1;
    ensureGrid(sh, row, sh.getLastColumn());
    var f = {};
    for (var i = 0; i < PAY_HEADERS.length; i++) f[PAY_HEADERS[i]] = p[PAY_HEADERS[i]] === undefined ? '' : p[PAY_HEADERS[i]];
    writeFields(sh, cols, row, f);
  });
}

function getPayment(id) {
  if (!id) return null;
  var sh = paymentsSheet();
  var cols = colMap(sh);
  var row = findRow(sh, cols.id, id);
  return row < 0 ? null : rowToObj(cols, readRow(sh, row));
}

function updatePayment(id, patch) {
  var sh = paymentsSheet();
  var cols = colMap(sh);
  var row = findRow(sh, cols.id, id);
  if (row < 0) return false;
  var f = {};
  var allowed = ['status', 'decidedAt', 'decidedNote', 'days', 'grantedUntil'];
  for (var i = 0; i < allowed.length; i++) if (patch[allowed[i]] !== undefined) f[allowed[i]] = patch[allowed[i]];
  writeFields(sh, cols, row, f);
  return true;
}

function listPayments(req) {
  var sh = paymentsSheet();
  var cols = colMap(sh);
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  var limit = Math.min(500, Math.max(1, Number(req.limit) || 200));
  var rows = [];
  var finder = function (col, text) {
    var found = sh.getRange(2, col, Math.max(sh.getMaxRows() - 1, 1), 1).createTextFinder(text).matchEntireCell(true).matchCase(false).findAll();
    var r = [];
    for (var i = 0; i < found.length; i++) r.push(found[i].getRow());
    return r;
  };
  if (req.username) rows = finder(cols.username, String(req.username));
  else if (req.status) rows = finder(cols.status, String(req.status));
  else for (var r = lastRow; r >= 2 && rows.length < limit; r--) rows.push(r);
  rows.sort(function (a, b) { return b - a; });
  rows = rows.slice(0, 5000);
  if (!rows.length) return [];
  var minRow = rows[rows.length - 1], maxRow = rows[0];
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var block = sh.getRange(minRow, 1, maxRow - minRow + 1, lastCol).getValues();
  var out = [];
  for (var i = 0; i < rows.length && out.length < limit; i++) {
    var o = rowToObj(cols, block[rows[i] - minRow]);
    if (req.username && String(o.username).toLowerCase() !== String(req.username).toLowerCase()) continue;
    if (req.status && String(o.status).toLowerCase() !== String(req.status).toLowerCase()) continue;
    out.push(o);
  }
  return out;
}

function trxExists(trxId) {
  if (!trxId) return false;
  var sh = paymentsSheet();
  var cols = colMap(sh);
  return findRow(sh, cols.trxId, trxId) > 0;
}

/* ============================ Settings (app documents, encrypted by the server) ============================ */

function kvSheet() { return getOrCreate(SETTINGS_SHEET, ['name', 'part', 'value', 'updatedAt'], '#ede7f6'); }

function kvCheckName(name) {
  if (!/^[a-z0-9_.-]{1,40}$/.test(name)) throw new Error('Bad document name');
  return name;
}

/** rows of one document, in chunk order: [{row, part, value, at}] */
function kvRows(sh, name) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var data = sh.getRange(2, 1, last - 1, 4).getValues();
  var rows = [];
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][0]) === name) rows.push({ row: i + 2, part: Number(data[i][1]) || 1, value: String(data[i][2] == null ? '' : data[i][2]), at: String(data[i][3] || '') });
  }
  rows.sort(function (a, b) { return a.part - b.part; });
  return rows;
}

function kvGet(name) {
  var rows = kvRows(kvSheet(), kvCheckName(name));
  if (!rows.length) return null;
  var text = '', at = '';
  for (var i = 0; i < rows.length; i++) { text += rows[i].value; if (rows[i].at > at) at = rows[i].at; }
  return { value: text, updatedAt: at };
}

function kvSet(name, value) {
  kvCheckName(name);
  var sh = kvSheet();
  var text = String(value === null || value === undefined ? '' : value);
  var now = new Date().toISOString();
  return withLock(function () {
    var existing = kvRows(sh, name);
    var chunks = [];
    for (var i = 0, part = 1; i < text.length || part === 1; i += CHUNK, part++) chunks.push(text.substr(i, CHUNK));
    var next = Math.max(sh.getLastRow(), 1) + 1;
    for (var c = 0; c < chunks.length; c++) {
      var row;
      if (c < existing.length) row = existing[c].row; else { row = next++; ensureGrid(sh, row, 4); }
      sh.getRange(row, 1, 1, 4).setNumberFormat('@').setValues([[name, c + 1, chunks[c], now]]);
    }
    for (var e = chunks.length; e < existing.length; e++) sh.getRange(existing[e].row, 1, 1, 4).clearContent(); // document got shorter
    return now;
  });
}

/** last-change time of several documents (cheap: used by the app to notice that another server changed something) */
function kvMeta(names) {
  var sh = kvSheet();
  var last = sh.getLastRow();
  var meta = {};
  if (last < 2) return meta;
  var data = sh.getRange(2, 1, last - 1, 4).getValues();
  for (var i = 0; i < data.length; i++) {
    var n = String(data[i][0]);
    if (!n || (names.length && names.indexOf(n) < 0)) continue;
    var at = String(data[i][3] || '');
    if (!meta[n] || at > meta[n]) meta[n] = at;
  }
  return meta;
}

/* ------------- word lookup (Bangla <-> English + synonyms) ------------- */

function lookup(word) {
  var w = String(word || '').trim().slice(0, 80);
  if (!w) return { ok: false, error: 'No word given' };
  var isBn = /[\u0980-\u09FF]/.test(w);
  var english = isBn ? safeTranslate(w, 'bn', 'en') : w;
  var bangla = isBn ? w : safeTranslate(w, 'en', 'bn');

  var dict = null;
  try {
    var url = 'https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(String(english).toLowerCase());
    var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) {
      var entry = JSON.parse(r.getContentText())[0];
      var phon = '';
      if (entry.phonetic) phon = entry.phonetic;
      else if (entry.phonetics) { for (var i = 0; i < entry.phonetics.length; i++) { if (entry.phonetics[i].text) { phon = entry.phonetics[i].text; break; } } }
      var meanings = (entry.meanings || []).slice(0, 3).map(function (m) {
        return {
          partOfSpeech: m.partOfSpeech,
          definitions: (m.definitions || []).slice(0, 2).map(function (d) { return d.definition; }),
          synonyms: (m.synonyms || []).slice(0, 6)
        };
      });
      var allSyn = [];
      (entry.meanings || []).forEach(function (m) { (m.synonyms || []).forEach(function (s) { if (allSyn.indexOf(s) < 0) allSyn.push(s); }); });
      dict = { phonetic: phon, meanings: meanings, synonyms: allSyn.slice(0, 10) };
    }
  } catch (err) { /* dictionary API down - translation still works */ }

  return { ok: true, word: w, english: english, bangla: bangla, dict: dict };
}

function safeTranslate(text, from, to) {
  try { return LanguageApp.translate(text, from, to); } catch (err) { return text; }
}
