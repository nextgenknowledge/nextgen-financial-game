/**
 * Fin City Trading Competition sheet. The contest's server sends every sign-up and finished run
 * here, and this fills in the Players tab: one row per player, with their details on the left and
 * what each run made across the row. The Leaderboard tab works itself out from that with formulas.
 * Ticking "Off the board" takes a player off the sheet's leaderboard at once and off the game's
 * within about a minute. Setup is in docs/COMPETE.md, step 3.
 *
 * The team's own test runs go to the two Test tabs, never the real ones.
 */

// Players columns: A Nickname, B Full name, C Phone or email, D Age, E Parent or guardian,
// F Parent's phone or email, G Runs, H Most made, I Off the board, J Joined, K Best run at,
// L Entry ID, M onwards Run 1, Run 2...
var OFF = 9;
var ID = 12;
var RUN1 = 13;
var FIRST_ROW = 2;

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Fin City').addItem('Show connection link', 'showLink').addToUi();
}

/**
 * The link to paste into Cloudflare as COMPETE_SHEET_URL. Keep it private: it can add rows.
 * It asks for the web app's address because Google only tells a script the address of its test copy.
 */
function showLink() {
  var ui = SpreadsheetApp.getUi();
  var ask = ui.prompt('Connection link', 'In Apps Script, open Deploy > Manage deployments, copy the Web app URL (it ends in /exec) and paste it here.', ui.ButtonSet.OK_CANCEL);
  if (ask.getSelectedButton() !== ui.Button.OK) return;
  var url = ask.getResponseText().trim();
  if (!/^https:\/\/script\.google\.com\/\S+\/exec$/.test(url)) return ui.alert('That is not a web app URL. It should start with https://script.google.com/ and end in /exec.');
  ui.alert('Connection link (keep it private)', url + '?key=' + key_(), ui.ButtonSet.OK);
}

function key_() {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('KEY');
  if (!key) {
    key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    props.setProperty('KEY', key);
  }
  return key;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** Everything a player typed is stored as plain text, so nothing can run as a formula. */
function text_(v) {
  return v === null || v === undefined || v === '' ? '' : "'" + String(v);
}

function doPost(e) {
  if (!e.parameter.key || e.parameter.key !== key_()) return json_({ ok: false, error: 'wrong key' });
  var players = JSON.parse(e.postData.contents).players || [];
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var tabs = [ss.getSheetByName('Players'), ss.getSheetByName('Test players')];
    write_(tabs[0], players.filter(function (p) { return !p.test; }));
    write_(tabs[1], players.filter(function (p) { return p.test; }));
    SpreadsheetApp.flush();
    return json_({ ok: true, off: off_(tabs[0]).concat(off_(tabs[1])) });
  } finally {
    lock.releaseLock();
  }
}

/** Entry IDs in this tab, in row order. */
function ids_(sh) {
  var n = sh.getLastRow() - FIRST_ROW + 1;
  return n < 1 ? [] : sh.getRange(FIRST_ROW, ID, n, 1).getValues().map(function (r) { return String(r[0]); });
}

function off_(sh) {
  var ids = ids_(sh);
  if (!ids.length) return [];
  var ticks = sh.getRange(FIRST_ROW, OFF, ids.length, 1).getValues();
  return ids.filter(function (id, i) { return id && ticks[i][0] === true; });
}

function write_(sh, players) {
  if (!players.length) return;
  var ids = ids_(sh);
  players.forEach(function (p) {
    var i = ids.indexOf(p.id);
    var isNew = i < 0;
    if (isNew) {
      // The first row with no entry in it (a sheet's empty rows at the bottom don't count)
      i = ids.indexOf('') >= 0 ? ids.indexOf('') : ids.length;
      ids[i] = p.id;
    }
    var row = FIRST_ROW + i;
    if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 50);
    var need = RUN1 + p.runs.length - 1;
    if (need > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), need - sh.getMaxColumns() + 10);
    sh.getRange(row, 1, 1, 6).setValues([[text_(p.nickname), text_(p.fullName), text_(p.contact), p.age, text_(p.parentName), text_(p.parentContact)]]);
    sh.getRange(row, 7, 1, 2).setFormulas([['=COUNT(M' + row + ':' + row + ')', '=IF(G' + row + '=0,,MAX(M' + row + ':' + row + '))']]);
    if (isNew) sh.getRange(row, OFF).insertCheckboxes();
    if (isNew || p.off !== undefined) sh.getRange(row, OFF).setValue(p.off === true);
    sh.getRange(row, 10, 1, 3).setValues([[new Date(p.joined), p.bestAt ? new Date(p.bestAt) : '', text_(p.id)]]);
    if (p.runs.length) {
      headers_(sh, p.runs.length);
      sh.getRange(row, RUN1, 1, p.runs.length).setValues([p.runs]).setNumberFormat('+$#,##0.00;-$#,##0.00;$0.00');
    }
  });
}

/** Adds "Run 11", "Run 12"... to the top row when someone plays more runs than it covers. */
function headers_(sh, runs) {
  var have = sh.getLastColumn() - RUN1 + 1;
  if (runs <= have) return;
  var names = [];
  for (var n = have + 1; n <= runs; n++) names.push('Run ' + n);
  var style = sh.getRange(1, RUN1);
  var cells = sh.getRange(1, RUN1 + have, 1, names.length);
  style.copyTo(cells, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  cells.setValues([names]);
}
