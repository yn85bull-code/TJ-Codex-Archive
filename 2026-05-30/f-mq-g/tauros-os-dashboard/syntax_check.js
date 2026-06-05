// ==========================================
// Tauros OS Dashboard
// 既存GASへ追加する閲覧専用ダッシュボード関数群
// ==========================================

const TAUROS_OS = {
  appName: 'Tauros OS',
  cacheSeconds: 300,
  maxDashboardRows: 40,
  maxAlertScanRows: 1200,
  sheets: {
    personal: '個人別集計',
    store: '店舗別集計',
    dept: '営業部別集計',
    inventory: '在庫管理',
    salesStock: '商品販売在庫一覧',
    users: 'ユーザー権限',
    employee: '社員名簿',
    settings: '設定',
    notificationLog: '通知ログ'
  },
  roles: {
    admin: '管理者',
    hq: '本部',
    deptManager: '営業部長',
    storeManager: '店舗責任者',
    general: '一般'
  },
  pageMap: {
    top: { file: 'DashboardTop', title: '経営TOP' },
    alerts: { file: 'DashboardAlerts', title: 'アラート' },
    dept: { file: 'DashboardDept', title: '営業部別' },
    store: { file: 'DashboardStore', title: '店舗別' },
    personal: { file: 'DashboardPersonal', title: '個人別' },
    target: { file: 'DashboardTarget', title: '目標管理' },
    profit: { file: 'DashboardProfit', title: '収益管理' },
    expense: { file: 'DashboardExpense', title: '経費管理' }
  }
};

// ==========================================
// doGet(e) 統合版
// 既存 doGet(e) がある場合は、既存の分岐を残しつつこの形へ統合してください。
// ==========================================
function doGet(e) {
  const page = e && e.parameter && e.parameter.page ? String(e.parameter.page) : 'top';

  if (TAUROS_OS.pageMap[page]) {
    return renderTaurosPage_(page);
  }

  // 既存WEBを残したい場合の退避口
  if (page === 'inventory') {
    return HtmlService
      .createHtmlOutputFromFile('WebApp')
      .setTitle('在庫管理WEB')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  if (page === 'legacyDept') {
    return HtmlService
      .createHtmlOutputFromFile('SalesDeptDaily')
      .setTitle('営業部日報WEB')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  return renderTaurosPage_('top');
}

function renderTaurosPage_(page) {
  const config = TAUROS_OS.pageMap[page] || TAUROS_OS.pageMap.top;
  const user = getTaurosCurrentUser_();
  const allowed = getTaurosAllowedPages_(user).some(item => item.page === page);

  if (!allowed) {
    return HtmlService
      .createTemplateFromFile('DashboardNoAccess')
      .evaluate()
      .setTitle('閲覧権限がありません')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  try {
    const template = HtmlService.createTemplateFromFile(config.file);
    template.page = page;
    template.title = config.title;
    template.user = user;
    return template
      .evaluate()
      .setTitle(`${TAUROS_OS.appName} - ${config.title}`)
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (err) {
    return HtmlService
      .createHtmlOutput(
        `<h2>Tauros OS HTMLファイル不足</h2>` +
        `<p>必要なHTMLファイル: <b>${config.file}.html</b></p>` +
        `<pre>${escapeTaurosHtml_(err.message || String(err))}</pre>`
      )
      .setTitle('HTMLファイル不足');
  }
}

function includeTauros_(filename, data) {
  const template = HtmlService.createTemplateFromFile(filename);
  template.data = data || {};
  return template.evaluate().getContent();
}

// ==========================================
// 権限
// ==========================================
function getTaurosBootstrap(page) {
  const user = getTaurosCurrentUser_();
  return {
    appName: TAUROS_OS.appName,
    page: page || 'top',
    user: user,
    menu: getTaurosAllowedPages_(user),
    webAppUrl: ScriptApp.getService().getUrl()
  };
}

function getTaurosCached_(key, builder, seconds) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(key);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (err) {
      // 壊れたキャッシュは無視して再作成する
    }
  }

  const value = builder();
  try {
    const text = JSON.stringify(value);
    if (text.length < 95000) {
      cache.put(key, text, seconds || TAUROS_OS.cacheSeconds);
    }
  } catch (err) {
    // CacheServiceの上限を超えた場合はキャッシュしない
  }
  return value;
}

function clearTaurosDashboardCache() {
  CacheService.getScriptCache().removeAll([
    'tauros:top',
    'tauros:alerts'
  ]);
}

function getTaurosCurrentUser_() {
  const email = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  const fallback = {
    email: email,
    name: email || '未ログイン',
    role: '',
    department: '',
    store: '',
    isAuthorized: false
  };

  if (!email) return fallback;

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(TAUROS_OS.sheets.users);
  if (!sheet) return fallback;

  const values = sheet.getDataRange().getDisplayValues();
  if (values.length < 2) return fallback;

  const header = values[0];
  const idx = makeTaurosHeaderIndex_(header);

  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const rowEmail = getTaurosValue_(row, idx, ['メール', 'メールアドレス', 'email']).toLowerCase();
    if (rowEmail !== email) continue;

    return {
      email: email,
      name: getTaurosValue_(row, idx, ['氏名', '名前', '社員名']) || email,
      role: getTaurosValue_(row, idx, ['権限', 'ロール']) || TAUROS_OS.roles.general,
      department: getTaurosValue_(row, idx, ['営業部', '部門']),
      store: getTaurosValue_(row, idx, ['店舗', '所属', '拠点']),
      isAuthorized: true
    };
  }

  return fallback;
}

function getTaurosAllowedPages_(user) {
  const all = [
    { page: 'top', label: '経営TOP' },
    { page: 'alerts', label: 'アラート' },
    { page: 'dept', label: '営業部別' },
    { page: 'store', label: '店舗別' },
    { page: 'personal', label: '個人別' },
    { page: 'target', label: '目標管理' },
    { page: 'profit', label: '収益管理' },
    { page: 'expense', label: '経費管理' },
    { page: 'settings', label: '設定' }
  ];

  if (!user || !user.isAuthorized) return [];
  if ([TAUROS_OS.roles.admin, TAUROS_OS.roles.hq].includes(user.role)) return all;
  if (user.role === TAUROS_OS.roles.deptManager) {
    return all.filter(item => ['top', 'alerts', 'dept', 'store', 'personal', 'target', 'profit', 'expense'].includes(item.page));
  }
  if (user.role === TAUROS_OS.roles.storeManager) {
    return all.filter(item => ['alerts', 'store', 'personal', 'target', 'profit', 'expense'].includes(item.page));
  }
  return all.filter(item => ['alerts', 'personal'].includes(item.page));
}

function canTaurosViewRow_(user, scope, row, idx) {
  if (!user || !user.isAuthorized) return false;
  if ([TAUROS_OS.roles.admin, TAUROS_OS.roles.hq].includes(user.role)) return true;

  const department = getTaurosValue_(row, idx, ['営業部', '所属営業部', '部門']);
  const store = getTaurosValue_(row, idx, ['店舗', '店舗名', '所属', '拠点']);
  const name = getTaurosValue_(row, idx, ['氏名', '名前', '担当者']);

  if (user.role === TAUROS_OS.roles.deptManager) return !department || department === user.department;
  if (user.role === TAUROS_OS.roles.storeManager) return !store || store === user.store;
  if (scope === 'personal') return name === user.name;
  return false;
}

// ==========================================
// 集計ダッシュボードAPI
// ==========================================
function getTaurosTopData() {
  const user = getTaurosCurrentUser_();
  assertTaurosAuthorized_(user);

  const cacheKey = `tauros:top:${user.email}:${user.role}:${user.department}:${user.store}`;
  return getTaurosCached_(cacheKey, function () {
    const deptRows = getTaurosScopedRows_(TAUROS_OS.sheets.dept, 'dept', user);
    const storeRows = getTaurosScopedRows_(TAUROS_OS.sheets.store, 'store', user);
    const personalRows = getTaurosScopedRows_(TAUROS_OS.sheets.personal, 'personal', user);
    const alertSummary = getTaurosAlertsSummaryOnly_(user);

    return {
      user: user,
      alertsSummary: alertSummary,
      kpis: buildTaurosTopKpis_(deptRows.rows, deptRows.header),
      deptRanking: rankTaurosRows_(deptRows.rows, deptRows.header, ['総MQ', 'MQ', '当月納車MQ'], 8),
      storeRanking: rankTaurosRows_(storeRows.rows, storeRows.header, ['F合計', 'MQ', '納車済MQ'], 8),
      personalRanking: rankTaurosRows_(personalRows.rows, personalRows.header, ['当月納車MQ', 'MQ', '販売MQ'], 8),
      expenseSummary: buildTaurosExpenseSummary_(deptRows.rows, deptRows.header)
    };
  });
}

function getTaurosDeptDashboard(selectedName) {
  const user = getTaurosCurrentUser_();
  assertTaurosAuthorized_(user);

  const cacheKey = `tauros:dept:${user.email}:${selectedName || ''}`;
  return getTaurosCached_(cacheKey, function () {

  const data = getTaurosScopedRows_(TAUROS_OS.sheets.dept, 'dept', user);
  const names = data.rows.map(row => row[0]).filter(Boolean);
  const name = selectedName && names.includes(selectedName) ? selectedName : names[0] || '';
  const row = data.rows.find(item => item[0] === name) || data.rows[0] || [];

  return {
    names: names,
    selectedName: name,
    cards: buildTaurosCards_(row, data.header, [
      '買取Q', '査定Q', '総MQ', 'F', 'F合計', 'G', '成約率', 'AA割合', '展示割合'
    ]),
    revenueCards: buildTaurosCards_(row, data.header, [
      'AA純MQ', '販売純MQ', '付帯純MQ', 'KBMQ', 'スクラップMQ', 'クレジット', '付帯総MQ'
    ]),
    expenseCards: buildTaurosCards_(row, data.header, [
      '固定費', '契約金', '人件費', '情報料', '広告費', 'F合計', 'G'
    ]),
    progress: buildTaurosProgress_(row, data.header),
    comparisons: buildTaurosComparison_(data.rows, data.header, [
      'F合計', '総MQ', '成約率', '固定費', '人件費', '広告費'
    ]),
    table: rowsToTaurosObjects_(data.rows, data.header)
  };
  });
}

function getTaurosStoreDashboard(selectedName) {
  const user = getTaurosCurrentUser_();
  assertTaurosAuthorized_(user);

  const cacheKey = `tauros:store:${user.email}:${selectedName || ''}`;
  return getTaurosCached_(cacheKey, function () {

  const data = getTaurosScopedRows_(TAUROS_OS.sheets.store, 'store', user);
  const names = data.rows.map(row => row[0]).filter(Boolean);
  const name = selectedName && names.includes(selectedName) ? selectedName : names[0] || '';
  const row = data.rows.find(item => item[0] === name) || data.rows[0] || [];

  return {
    names: names,
    selectedName: name,
    cards: buildTaurosCards_(row, data.header, [
      'スタッフ数', '人数', '成約率', 'AA割合', '展示割合', 'F合計', '納車済MQ', '未納車MQ'
    ]),
    expenseCards: buildTaurosCards_(row, data.header, [
      '固定費', '契約金', '人件費', '広告費', 'F合計'
    ]),
    progress: buildTaurosProgress_(row, data.header),
    comparisons: buildTaurosComparison_(data.rows, data.header, [
      'F合計', '納車済MQ', '未納車MQ', '付帯MQ', '人件費', '広告費'
    ]),
    table: rowsToTaurosObjects_(data.rows, data.header)
  };
  });
}

function getTaurosPersonalDashboard(selectedName) {
  const user = getTaurosCurrentUser_();
  assertTaurosAuthorized_(user);

  const cacheKey = `tauros:personal:${user.email}:${selectedName || ''}`;
  return getTaurosCached_(cacheKey, function () {

  const data = getTaurosScopedRows_(TAUROS_OS.sheets.personal, 'personal', user);
  const names = data.rows.map(row => row[0]).filter(Boolean);
  const name = selectedName && names.includes(selectedName) ? selectedName : names[0] || '';
  const row = data.rows.find(item => item[0] === name) || data.rows[0] || [];

  return {
    names: names,
    selectedName: name,
    profile: buildTaurosCards_(row, data.header, ['所属', '役職', 'ランク']),
    cards: buildTaurosCards_(row, data.header, [
      '当月納車MQ', '当月未納車MQ', '翌月納車MQ', 'KBMQ', '当月付帯MQ',
      '当月受注件数', '当月納車件数', 'AA落札Q', 'スクラップ粗利', '総成約率'
    ]),
    progress: buildTaurosProgress_(row, data.header),
    comparisons: buildTaurosComparison_(data.rows, data.header, [
      '当月納車MQ', '当月受注件数', '当月納車件数', '総成約率'
    ]),
    table: rowsToTaurosObjects_(data.rows, data.header)
  };
  });
}

function getTaurosSimpleDashboard(kind) {
  const user = getTaurosCurrentUser_();
  assertTaurosAuthorized_(user);
  const cacheKey = `tauros:simple:${kind}:${user.email}:${user.role}:${user.department}:${user.store}`;
  return getTaurosCached_(cacheKey, function () {
  const deptRows = getTaurosScopedRows_(TAUROS_OS.sheets.dept, 'dept', user);
  const fields = kind === 'expense'
    ? ['固定費', '人件費', '広告費', '契約金', 'F合計', '経費率']
    : kind === 'profit'
      ? ['F合計', 'MQ', '総MQ', 'AA粗利', '販売粗利', 'スクラップ粗利', '付帯粗利', '営業利益', 'G']
      : ['買取Q目標', '買取Q実績', '査定Q目標', '査定Q実績', 'AAQ目標', 'AAQ実績', '販売Q目標', '販売Q実績'];
  return {
    cards: buildTaurosTotalCards_(deptRows.rows, deptRows.header, fields),
    comparisons: buildTaurosComparison_(deptRows.rows, deptRows.header, fields),
    table: rowsToTaurosObjects_(deptRows.rows, deptRows.header)
  };
  });
}

function getTaurosScopedRows_(sheetName, scope, user) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return { header: [], rows: [] };

  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  const values = lastRow && lastCol
    ? sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues()
    : [];
  if (values.length < 2) return { header: values[0] || [], rows: [] };

  const header = values[0];
  const idx = makeTaurosHeaderIndex_(header);
  const rows = values.slice(1).filter(row => row.some(Boolean) && canTaurosViewRow_(user, scope, row, idx));
  return { header: header, rows: rows };
}

// ==========================================
// アラート
// ==========================================
function getTaurosAlerts() {
  const user = getTaurosCurrentUser_();
  assertTaurosAuthorized_(user);

  const cacheKey = `tauros:alerts:${user.email}:${user.role}:${user.department}:${user.store}`;
  return getTaurosCached_(cacheKey, function () {

  const items = []
    .concat(extractTaurosInventoryAlerts_(user))
    .concat(extractTaurosSalesStockAlerts_(user));

  return {
    items: items,
    summary: summarizeTaurosAlerts_(items),
    byStaff: groupTaurosAlerts_(items, 'staff'),
    byStore: groupTaurosAlerts_(items, 'store'),
    byDepartment: groupTaurosAlerts_(items, 'department')
  };
  });
}

function getTaurosAlertsSummaryOnly_(user) {
  const cacheKey = `tauros:alerts-summary:${user.email}:${user.role}:${user.department}:${user.store}`;
  return getTaurosCached_(cacheKey, function () {
    const items = []
      .concat(extractTaurosInventoryAlerts_(user))
      .concat(extractTaurosSalesStockAlerts_(user));
    return summarizeTaurosAlerts_(items);
  });
}

function extractTaurosInventoryAlerts_(user) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(TAUROS_OS.sheets.inventory);
  if (!sheet) return [];

  const values = getTaurosRecentSheetValues_(sheet, TAUROS_OS.maxAlertScanRows);
  if (values.length < 2) return [];

  const header = values[0];
  const idx = makeTaurosHeaderIndex_(header);
  const today = startTaurosDate_(new Date());
  const out = [];

  values.slice(1).forEach((row, i) => {
    if (!row.some(Boolean)) return;
    if (!canTaurosViewAlertRow_(user, row, idx)) return;

    const common = {
      sheetName: TAUROS_OS.sheets.inventory,
      rowNumber: i + 2,
      chassis: getTaurosValue_(row, idx, ['車台番号']),
      carName: getTaurosValue_(row, idx, ['車種']),
      staff: getTaurosValue_(row, idx, ['買取担当', '担当', '販売担当']),
      store: getTaurosValue_(row, idx, ['買取拠点', '店舗', '所属']),
      department: getTaurosValue_(row, idx, ['営業部', '所属営業部'])
    };

    pushDateAlert_(out, common, '入庫予定日', getTaurosValue_(row, idx, ['入庫予定日', '入庫日予定日']), getTaurosValue_(row, idx, ['入庫日']), today, [
      { diff: 5, type: '入庫予定日5日前', severity: 'notice' },
      { diff: 1, type: '入庫予定日前日', severity: 'warning' },
      { diff: 0, type: '入庫予定日当日', severity: 'today' },
      { overdue: true, type: '入庫予定日超過', severity: 'critical' }
    ]);

    pushDateAlert_(out, common, '書類予定日', getTaurosValue_(row, idx, ['書類予定日']), getTaurosValue_(row, idx, ['書類受領日', '書類完了日']), today, [
      { diff: 3, type: '書類予定日3日前', severity: 'notice' },
      { diff: 0, type: '書類予定日当日', severity: 'today' },
      { overdue: true, type: '書類予定日超過', severity: 'critical' }
    ]);

    pushDateAlert_(out, common, '振込予定日', getTaurosValue_(row, idx, ['振込予定日']), getTaurosValue_(row, idx, ['振込日', '振込完了日']), today, [
      { diff: 3, type: '振込予定日3日前', severity: 'notice' },
      { diff: 0, type: '振込予定日当日', severity: 'today' },
      { overdue: true, type: '振込予定日超過', severity: 'critical' }
    ]);

    const appValue = getTaurosValue_(row, idx, ['APP', 'APPフィールド', 'アプリ']);
    if (!appValue) out.push(makeTaurosAlert_(common, 'APPフィールド入力漏れ', 'warning', '', 'APP項目が未入力です。'));

    const mismatch = getTaurosValue_(row, idx, ['査定相違', '査定相違確認']);
    if (String(mismatch).includes('即') || String(mismatch).includes('要')) {
      out.push(makeTaurosAlert_(common, '査定相違 即確認', 'critical', '', '査定相違の即確認が必要です。'));
    }
  });

  return out;
}

function extractTaurosSalesStockAlerts_(user) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(TAUROS_OS.sheets.salesStock);
  if (!sheet) return [];

  const values = getTaurosRecentSheetValues_(sheet, TAUROS_OS.maxAlertScanRows);
  if (values.length < 2) return [];

  const headerRow = detectTaurosHeaderRow_(values, ['車台番号', '車種']);
  const header = values[headerRow];
  const idx = makeTaurosHeaderIndex_(header);
  const today = startTaurosDate_(new Date());
  const out = [];

  values.slice(headerRow + 1).forEach((row, i) => {
    if (!row.some(Boolean)) return;
    if (!canTaurosViewAlertRow_(user, row, idx)) return;

    const common = {
      sheetName: TAUROS_OS.sheets.salesStock,
      rowNumber: headerRow + i + 2,
      chassis: getTaurosValue_(row, idx, ['車台番号']),
      carName: getTaurosValue_(row, idx, ['車種']),
      staff: getTaurosValue_(row, idx, ['販売担当', '買取担当', '担当']),
      store: getTaurosValue_(row, idx, ['店舗', '所属', '買取拠点']),
      department: getTaurosValue_(row, idx, ['営業部', '所属営業部'])
    };

    pushDateAlert_(out, common, '納車予定日', getTaurosValue_(row, idx, ['納車予定日']), getTaurosValue_(row, idx, ['納車日', '納車完了日']), today, [
      { overdue: true, type: '納車予定日超過', severity: 'critical' }
    ]);

    if (!isTaurosDone_(getTaurosValue_(row, idx, ['書類完了', '書類ステータス']))) out.push(makeTaurosAlert_(common, '書類未完了', 'warning', '', '書類が完了していません。'));
    if (!isTaurosDone_(getTaurosValue_(row, idx, ['入金完了', '入金ステータス']))) out.push(makeTaurosAlert_(common, '入金未完了', 'warning', '', '入金が完了していません。'));
    if (!isTaurosDone_(getTaurosValue_(row, idx, ['整備完了', '整備ステータス']))) out.push(makeTaurosAlert_(common, '整備未完了', 'warning', '', '整備が完了していません。'));
    if (!isTaurosDone_(getTaurosValue_(row, idx, ['登録完了', '登録ステータス']))) out.push(makeTaurosAlert_(common, '登録未完了', 'warning', '', '登録が完了していません。'));

    const ready = ['書類完了', '入金完了', '整備完了', '登録完了'].every(label => isTaurosDone_(getTaurosValue_(row, idx, [label, label.replace('完了', 'ステータス')])));
    const requested = isTaurosDone_(getTaurosValue_(row, idx, ['納車申請', '納車申請ステータス']));
    if (ready && !requested) out.push(makeTaurosAlert_(common, '納車申請可能', 'today', '', '納車申請できる状態です。'));
    if (ready && !requested) out.push(makeTaurosAlert_(common, '納車申請漏れ', 'warning', '', '納車申請が未対応です。'));
  });

  return out;
}

function sendTaurosDailyAlertEmails() {
  const alerts = getTaurosAlerts().items;
  const grouped = {};
  const users = getTaurosUsers_();

  alerts.forEach(alert => {
    const user = users.find(item => item.name === alert.staff);
    if (!user || !user.email) return;
    if (!grouped[user.email]) grouped[user.email] = { user: user, alerts: [] };
    grouped[user.email].alerts.push(alert);
  });

  Object.keys(grouped).forEach(email => {
    const item = grouped[email];
    const body = buildTaurosAlertMailBody_(item.user, item.alerts);
    let status = '送信済';
    try {
      MailApp.sendEmail({
        to: email,
        subject: `【Tauros OS】本日の未対応アラート ${item.alerts.length}件`,
        body: body
      });
    } catch (err) {
      status = `失敗: ${err.message || err}`;
    }
    appendTaurosNotificationLog_(email, item.user.name, item.alerts, status);
  });
}

function createTaurosDailyAlertTrigger() {
  ScriptApp.newTrigger('sendTaurosDailyAlertEmails')
    .timeBased()
    .atHour(9)
    .everyDays(1)
    .create();
}

// ==========================================
// Helpers
// ==========================================
function assertTaurosAuthorized_(user) {
  if (!user || !user.isAuthorized) throw new Error('閲覧権限がありません。ユーザー権限シートを確認してください。');
}

function buildTaurosCards_(row, header, labels) {
  const idx = makeTaurosHeaderIndex_(header);
  return labels.map(label => ({
    label: label,
    value: getTaurosValue_(row, idx, [label]) || '-'
  }));
}

function buildTaurosTotalCards_(rows, header, labels) {
  const idx = makeTaurosHeaderIndex_(header);
  return labels.map(label => {
    const total = rows.reduce((sum, row) => sum + parseTaurosNumber_(getTaurosValue_(row, idx, [label])), 0);
    return { label: label, value: formatTaurosNumber_(total) };
  });
}

function buildTaurosTopKpis_(rows, header) {
  return buildTaurosTotalCards_(rows, header, ['F合計', '総MQ', 'MQ', 'G', '買取Q', '査定Q', '契約台数', '納車台数']);
}

function buildTaurosExpenseSummary_(rows, header) {
  return buildTaurosTotalCards_(rows, header, ['固定費', '人件費', '広告費', '契約金', 'F合計', 'G']);
}

function buildTaurosProgress_(row, header) {
  const idx = makeTaurosHeaderIndex_(header);
  const pairs = [
    ['買取Q', '買取Q目標', '買取Q実績'],
    ['査定Q', '査定Q目標', '査定Q実績'],
    ['AAQ', 'AAQ目標', 'AAQ実績'],
    ['販売Q', '販売Q目標', '販売Q実績'],
    ['MQ', 'MQ目標', '総MQ']
  ];
  return pairs.map(([label, targetKey, actualKey]) => {
    const target = parseTaurosNumber_(getTaurosValue_(row, idx, [targetKey]));
    const actual = parseTaurosNumber_(getTaurosValue_(row, idx, [actualKey, label]));
    const rate = target > 0 ? Math.min(999, Math.round(actual / target * 100)) : 0;
    return {
      label: label,
      target: formatTaurosNumber_(target),
      actual: formatTaurosNumber_(actual),
      rate: rate,
      diff: formatTaurosNumber_(actual - target)
    };
  });
}

function buildTaurosComparison_(rows, header, labels) {
  const idx = makeTaurosHeaderIndex_(header);
  return labels.map(label => {
    const data = rows.map(row => ({
      name: row[0],
      value: parseTaurosNumber_(getTaurosValue_(row, idx, [label]))
    })).filter(item => item.name).sort((a, b) => b.value - a.value);
    const max = Math.max(1, ...data.map(item => Math.abs(item.value)));
    return { label: label, items: data.slice(0, 10).map(item => ({ name: item.name, value: formatTaurosNumber_(item.value), rate: Math.round(Math.abs(item.value) / max * 100) })) };
  });
}

function rankTaurosRows_(rows, header, candidates, limit) {
  const idx = makeTaurosHeaderIndex_(header);
  const key = candidates.find(label => idx[label] !== undefined);
  if (!key) return [];
  return rows.map(row => ({
    name: row[0],
    value: parseTaurosNumber_(getTaurosValue_(row, idx, [key])),
    label: key
  })).filter(item => item.name).sort((a, b) => b.value - a.value).slice(0, limit || 10);
}

function rowsToTaurosObjects_(rows, header) {
  return rows.slice(0, TAUROS_OS.maxDashboardRows).map(row => {
    const obj = {};
    header.forEach((label, i) => {
      if (label) obj[label] = row[i] || '';
    });
    return obj;
  });
}

function getTaurosRecentSheetValues_(sheet, maxRows) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (!lastRow || !lastCol) return [];

  const headerScanRows = Math.min(5, lastRow);
  const headerPart = sheet.getRange(1, 1, headerScanRows, lastCol).getDisplayValues();
  const startRow = Math.max(headerScanRows + 1, lastRow - maxRows + 1);
  const bodyRows = lastRow >= startRow
    ? sheet.getRange(startRow, 1, lastRow - startRow + 1, lastCol).getDisplayValues()
    : [];
  return headerPart.concat(bodyRows);
}

function pushDateAlert_(out, common, dateLabel, planValue, doneValue, today, rules) {
  if (doneValue) return;
  const planDate = parseTaurosDate_(planValue);
  if (!planDate) return;
  const diff = diffTaurosDays_(today, planDate);
  rules.forEach(rule => {
    if (rule.overdue && diff < 0) {
      out.push(makeTaurosAlert_(common, rule.type, rule.severity, planValue, `${dateLabel}を超過しています。`));
    } else if (rule.diff === diff) {
      out.push(makeTaurosAlert_(common, rule.type, rule.severity, planValue, `${dateLabel}が対象日です。`));
    }
  });
}

function makeTaurosAlert_(common, type, severity, dueDate, message) {
  return Object.assign({}, common, {
    type: type,
    severity: severity,
    dueDate: dueDate || '',
    message: message || '',
    key: `${common.sheetName}-${common.rowNumber}-${type}`
  });
}

function summarizeTaurosAlerts_(items) {
  return {
    total: items.length,
    critical: items.filter(item => item.severity === 'critical').length,
    today: items.filter(item => item.severity === 'today').length,
    warning: items.filter(item => item.severity === 'warning').length,
    notice: items.filter(item => item.severity === 'notice').length
  };
}

function groupTaurosAlerts_(items, key) {
  const grouped = {};
  items.forEach(item => {
    const name = item[key] || '未設定';
    grouped[name] = (grouped[name] || 0) + 1;
  });
  return Object.keys(grouped).map(name => ({ name: name, count: grouped[name] })).sort((a, b) => b.count - a.count);
}

function canTaurosViewAlertRow_(user, row, idx) {
  if ([TAUROS_OS.roles.admin, TAUROS_OS.roles.hq].includes(user.role)) return true;
  const dept = getTaurosValue_(row, idx, ['営業部', '所属営業部']);
  const store = getTaurosValue_(row, idx, ['店舗', '買取拠点', '所属']);
  const staff = getTaurosValue_(row, idx, ['担当', '買取担当', '販売担当']);
  if (user.role === TAUROS_OS.roles.deptManager) return !dept || dept === user.department;
  if (user.role === TAUROS_OS.roles.storeManager) return !store || store === user.store;
  return staff === user.name;
}

function getTaurosUsers_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(TAUROS_OS.sheets.users);
  if (!sheet) return [];
  const values = sheet.getDataRange().getDisplayValues();
  const header = values[0] || [];
  const idx = makeTaurosHeaderIndex_(header);
  return values.slice(1).map(row => ({
    email: getTaurosValue_(row, idx, ['メール', 'メールアドレス']),
    name: getTaurosValue_(row, idx, ['氏名', '名前']),
    role: getTaurosValue_(row, idx, ['権限']),
    department: getTaurosValue_(row, idx, ['営業部']),
    store: getTaurosValue_(row, idx, ['店舗'])
  })).filter(item => item.email);
}

function buildTaurosAlertMailBody_(user, alerts) {
  const webUrl = ScriptApp.getService().getUrl() || '';
  const lines = [
    `${user.name}さん`,
    '',
    `本日のTauros OS未対応アラートは ${alerts.length} 件です。`,
    '',
    ...alerts.slice(0, 30).map(item => `・${item.type} / ${item.chassis || '-'} / ${item.carName || '-'} / ${item.dueDate || '-'} / ${item.message}`),
    '',
    `Tauros OS: ${webUrl ? webUrl + '?page=alerts' : 'WebアプリURLを確認してください'}`
  ];
  return lines.join('\n');
}

function appendTaurosNotificationLog_(email, name, alerts, status) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(TAUROS_OS.sheets.notificationLog);
  if (!sheet) {
    sheet = ss.insertSheet(TAUROS_OS.sheets.notificationLog);
    sheet.getRange(1, 1, 1, 6).setValues([['送信日時', '宛先メール', '担当者名', '件数', 'アラート内容', 'ステータス']]);
  }
  sheet.appendRow([new Date(), email, name, alerts.length, alerts.map(item => item.type + ':' + item.chassis).join('\n'), status]);
}

function makeTaurosHeaderIndex_(header) {
  const idx = {};
  header.forEach((label, i) => {
    const key = String(label || '').trim();
    if (key && idx[key] === undefined) idx[key] = i;
  });
  return idx;
}

function getTaurosValue_(row, idx, candidates) {
  for (let i = 0; i < candidates.length; i++) {
    const key = candidates[i];
    if (idx[key] !== undefined) return String(row[idx[key]] || '').trim();
  }
  return '';
}

function parseTaurosNumber_(value) {
  const num = Number(String(value || '').replace(/[¥￥,\s%]/g, ''));
  return isNaN(num) ? 0 : num;
}

function formatTaurosNumber_(value) {
  return Number(value || 0).toLocaleString('ja-JP');
}

function parseTaurosDate_(value) {
  if (!value) return null;
  const d = new Date(value);
  if (isNaN(d.getTime())) return null;
  return startTaurosDate_(d);
}

function startTaurosDate_(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function diffTaurosDays_(from, to) {
  return Math.floor((to.getTime() - from.getTime()) / 86400000);
}

function isTaurosDone_(value) {
  const s = String(value || '').trim();
  return ['true', 'TRUE', '済', '完了', '入庫完了', '書類完了', '納車済', '○', '✓'].some(done => s.includes(done));
}

function detectTaurosHeaderRow_(values, requiredLabels) {
  for (let r = 0; r < Math.min(values.length, 5); r++) {
    const row = values[r].map(v => String(v || '').trim());
    if (requiredLabels.every(label => row.includes(label))) return r;
  }
  return 0;
}

function escapeTaurosHtml_(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
