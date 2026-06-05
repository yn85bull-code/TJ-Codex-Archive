// ==========================================
// Sales Department Dashboard WEB
// Lightweight GAS dashboard using prebuilt DASH sheets.
// ==========================================

const SALES_DEPT_DASH = {
  sheets: {
    sourceDept: '営業部別集計',
    sourceStore: '店舗別集計',
    sourcePersonal: '個人別集計',
    sourceEmployee: '社員名簿',
    sourceDaily: '日別集計',
    dashDb: '営業部DASH_DB',
    dashDaily: '営業部DASH_日別',
    dashPersonal: '営業部DASH_個人',
    dashTarget: '営業部DASH_目標'
  },
  cacheSeconds: 120
};

const SALES_DEPT_DASH_DB_HEADERS = [
  '対象月', '更新日時', '営業部名',
  '今月日数', '経過日数', '日数進捗',
  'スタッフ数', '平均@', '成約率', 'AA割合', '展示割合',
  '責任者人数', '買取営業人数', '販売営業人数', '事務人数', 'その他人数',
  'トータルMQ', 'トータルF', 'G', '売上',
  'AAMQ', 'AA純MQ', '販売MQ', '販売純MQ', '納車済MQ', '未納車MQ',
  '付帯MQ', '付帯総MQ', 'KBMQ', 'スクラップMQ', 'クレジットMQ',
  '固定費', '契約金', '人件費', '情報料', '広告費', 'その他経費',
  '買取情報数', '開示数', '査定台数実績', '買取台数実績',
  '査定CVR', '買取成約CVR', '買取情報成約率',
  'AA処理Q', 'AA未処理Q', 'AA平均粗利', 'AA@',
  '買取Q目標', '買取Q進捗', '査定Q目標', '査定Q進捗', 'AAQ目標', 'AAQ進捗',
  'AA台数', '展示台数', 'スクラップ台数', '代車台数', '営業車台数', 'その他台数',
  '落札台数', '流札台数', '取消台数', '翌月台数', '落札率', '流札率', '取消率',
  '販売台数実績', '受注Q', '納車台数実績', '販売Q目標', '販売Q進捗',
  'クレジット件数', 'クレジット比率', '保証件数', '保証比率',
  'メンテナンス件数', 'メンテナンス比率', 'クリーニング件数', 'クリーニング比率',
  'エアコン件数', 'エアコン比率', '楽々納車件数', '楽々納車比率',
  'タイヤ交換件数', 'タイヤ交換比率',
  '買取情報数目標', '買取情報数進捗', 'MQ目標', 'MQ進捗', 'F目標', 'F進捗',
  'G目標', 'G進捗', '予約数目標', '予約数進捗', '契約数目標', '契約数進捗',
  '決裁数目標', '決裁数進捗'
];

const SALES_DEPT_DAILY_HEADERS = [
  '対象月', '営業部名', '日付', '曜日',
  '査定件数', '買取件数', '販売件数', '契約件数',
  '買取成約CVR', '査定CVR', 'MQ', 'F', 'G'
];

const SALES_DEPT_PERSONAL_HEADERS = [
  '対象月', '営業部名', '拠点名', '氏名', '役職', 'ランク',
  '査定Q', '買取Q', '成約率', 'MQ',
  '予約数', '予約契約数', '決裁数',
  '目標査定数', '目標買取数', '目標契約数', '目標予約数', '目標決裁数',
  '査定進捗', '買取進捗', 'MQ進捗', '目標差分', 'MQ差分'
];

const SALES_DEPT_TARGET_HEADERS = [
  '対象月', '種別', '営業部名', '拠点名', '氏名',
  '買取情報数目標', '買取Q目標', '査定Q目標', 'AAQ目標', '販売Q目標',
  'MQ目標', 'F目標', 'G目標', '予約数目標', '契約数目標', '決裁数目標'
];

function doGet(e) {
  const page = e && e.parameter && e.parameter.page ? String(e.parameter.page) : 'salesDeptDashboard';
  if (page === 'salesDeptDashboard' || page === 'deptDash') {
    return HtmlService
      .createHtmlOutputFromFile('SalesDeptDashboard')
      .setTitle('営業部ダッシュボード')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  // Existing pages can be kept below when merging into current doGet(e).
  return HtmlService
    .createHtmlOutputFromFile('SalesDeptDashboard')
    .setTitle('営業部ダッシュボード')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function createSalesDeptDashboardSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureSalesDeptSheet_(ss, SALES_DEPT_DASH.sheets.dashDb, SALES_DEPT_DASH_DB_HEADERS);
  ensureSalesDeptSheet_(ss, SALES_DEPT_DASH.sheets.dashDaily, SALES_DEPT_DAILY_HEADERS);
  ensureSalesDeptSheet_(ss, SALES_DEPT_DASH.sheets.dashPersonal, SALES_DEPT_PERSONAL_HEADERS);
  ensureSalesDeptSheet_(ss, SALES_DEPT_DASH.sheets.dashTarget, SALES_DEPT_TARGET_HEADERS);
  return { ok: true };
}

function buildSalesDeptDashboardAllDbs() {
  createSalesDeptDashboardSheets();
  buildSalesDeptDashboardDb();
  buildSalesDeptDailyDb();
  buildSalesDeptPersonalDb();
  clearSalesDeptDashboardCache_();
  return { ok: true, updatedAt: new Date() };
}

function buildSalesDeptDashboardDb() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const source = ss.getSheetByName(SALES_DEPT_DASH.sheets.sourceDept);
  if (!source) throw new Error('営業部別集計シートが見つかりません。');

  const target = ensureSalesDeptSheet_(ss, SALES_DEPT_DASH.sheets.dashDb, SALES_DEPT_DASH_DB_HEADERS);
  const values = source.getDataRange().getDisplayValues();
  if (values.length < 2) return { ok: true, rows: 0 };

  const header = values[0];
  const idx = makeSalesDeptHeaderIndex_(header);
  const month = getSalesDeptTargetMonth_();
  const now = new Date();
  const days = getMonthProgress_();
  const targetMap = getTargetMap_();
  const staffCounts = getSalesDeptStaffCounts_();

  const rows = values.slice(1)
    .filter(row => row[0])
    .map(row => {
      const dept = row[0];
      const targets = targetMap[makeTargetKey_(month, '営業部', dept, '', '')] || {};
      const counts = staffCounts[dept] || {};
      const totalMq = firstNumber_(row, idx, ['トータルMQ', '総MQ', 'MQ', '当月納車MQ', '当月純MQ']);
      const totalF = firstNumber_(row, idx, ['トータルF', 'F合計', 'F']);
      const existingG = firstNumberOrNull_(row, idx, ['G', '営業利益', '利益']);
      const g = existingG === null ? totalMq - totalF : existingG;
      const purchaseQ = firstNumber_(row, idx, ['買取Q', '買取台数実績']);
      const assessmentQ = firstNumber_(row, idx, ['査定Q', '査定台数実績']);
      const aaQ = firstNumber_(row, idx, ['AAQ', 'AA台数', '当月AA出品Q']);
      const salesQ = firstNumber_(row, idx, ['販売Q', '販売台数実績', '当月付帯Q']);

      return SALES_DEPT_DASH_DB_HEADERS.map(label => {
        switch (label) {
          case '対象月': return month;
          case '更新日時': return now;
          case '営業部名': return dept;
          case '今月日数': return days.monthDays;
          case '経過日数': return days.elapsedDays;
          case '日数進捗': return formatRate_(days.elapsedDays, days.monthDays);
          case 'スタッフ数': return counts.total || firstNumber_(row, idx, ['スタッフ数', '人数']);
          case '責任者人数': return counts.manager || '';
          case '買取営業人数': return counts.purchase || '';
          case '販売営業人数': return counts.sales || '';
          case '事務人数': return counts.office || '';
          case 'その他人数': return counts.other || '';
          case 'トータルMQ': return totalMq;
          case 'トータルF': return totalF;
          case 'G': return g;
          case '買取Q目標': return targetNumber_(targets, '買取Q目標');
          case '買取Q進捗': return formatRate_(purchaseQ, targetNumber_(targets, '買取Q目標'));
          case '査定Q目標': return targetNumber_(targets, '査定Q目標');
          case '査定Q進捗': return formatRate_(assessmentQ, targetNumber_(targets, '査定Q目標'));
          case 'AAQ目標': return targetNumber_(targets, 'AAQ目標');
          case 'AAQ進捗': return formatRate_(aaQ, targetNumber_(targets, 'AAQ目標'));
          case '販売Q目標': return targetNumber_(targets, '販売Q目標');
          case '販売Q進捗': return formatRate_(salesQ, targetNumber_(targets, '販売Q目標'));
          case '買取情報数目標': return targetNumber_(targets, '買取情報数目標');
          case '買取情報数進捗': return formatRate_(firstNumber_(row, idx, ['買取情報数', '情報数']), targetNumber_(targets, '買取情報数目標'));
          case 'MQ目標': return targetNumber_(targets, 'MQ目標');
          case 'MQ進捗': return formatRate_(totalMq, targetNumber_(targets, 'MQ目標'));
          case 'F目標': return targetNumber_(targets, 'F目標');
          case 'F進捗': return formatRate_(totalF, targetNumber_(targets, 'F目標'));
          case 'G目標': return targetNumber_(targets, 'G目標');
          case 'G進捗': return formatRate_(g, targetNumber_(targets, 'G目標'));
          case '予約数目標': return targetNumber_(targets, '予約数目標');
          case '予約数進捗': return formatRate_(firstNumber_(row, idx, ['予約数', '総予約']), targetNumber_(targets, '予約数目標'));
          case '契約数目標': return targetNumber_(targets, '契約数目標');
          case '契約数進捗': return formatRate_(firstNumber_(row, idx, ['契約数', '総契約']), targetNumber_(targets, '契約数目標'));
          case '決裁数目標': return targetNumber_(targets, '決裁数目標');
          case '決裁数進捗': return formatRate_(firstNumber_(row, idx, ['決裁数']), targetNumber_(targets, '決裁数目標'));
          default: return resolveSalesDeptDashValue_(label, row, idx);
        }
      });
    });

  writeSalesDeptRows_(target, SALES_DEPT_DASH_DB_HEADERS, rows);
  return { ok: true, rows: rows.length };
}

function buildSalesDeptDailyDb() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const target = ensureSalesDeptSheet_(ss, SALES_DEPT_DASH.sheets.dashDaily, SALES_DEPT_DAILY_HEADERS);
  const source = ss.getSheetByName(SALES_DEPT_DASH.sheets.sourceDaily);
  const month = getSalesDeptTargetMonth_();

  if (!source) {
    writeSalesDeptRows_(target, SALES_DEPT_DAILY_HEADERS, []);
    return { ok: true, rows: 0, note: '日別集計シートがないため空で作成しました。' };
  }

  const values = source.getDataRange().getDisplayValues();
  if (values.length < 2) return { ok: true, rows: 0 };

  const header = values[0];
  const idx = makeSalesDeptHeaderIndex_(header);
  const rows = values.slice(1)
    .filter(row => row.some(Boolean))
    .map(row => {
      const date = getByHeader_(row, idx, ['日付', '日']);
      const dept = getByHeader_(row, idx, ['営業部名', '営業部', '部門']);
      if (!dept || !date) return null;
      return [
        month,
        dept,
        date,
        getWeekday_(date),
        firstNumber_(row, idx, ['査定件数', '査定Q', '査定数']),
        firstNumber_(row, idx, ['買取件数', '買取Q', '契約数']),
        firstNumber_(row, idx, ['販売件数', '販売Q']),
        firstNumber_(row, idx, ['契約件数', '契約数']),
        getByHeader_(row, idx, ['買取成約CVR', '成約率']),
        getByHeader_(row, idx, ['査定CVR']),
        firstNumber_(row, idx, ['MQ', '総MQ']),
        firstNumber_(row, idx, ['F', 'F合計']),
        firstNumber_(row, idx, ['G'])
      ];
    })
    .filter(Boolean);

  writeSalesDeptRows_(target, SALES_DEPT_DAILY_HEADERS, rows);
  return { ok: true, rows: rows.length };
}

function buildSalesDeptPersonalDb() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const source = ss.getSheetByName(SALES_DEPT_DASH.sheets.sourcePersonal);
  const target = ensureSalesDeptSheet_(ss, SALES_DEPT_DASH.sheets.dashPersonal, SALES_DEPT_PERSONAL_HEADERS);
  if (!source) {
    writeSalesDeptRows_(target, SALES_DEPT_PERSONAL_HEADERS, []);
    return { ok: true, rows: 0, note: '個人別集計シートがないため空で作成しました。' };
  }

  const values = source.getDataRange().getDisplayValues();
  if (values.length < 2) return { ok: true, rows: 0 };

  const header = values[0];
  const idx = makeSalesDeptHeaderIndex_(header);
  const month = getSalesDeptTargetMonth_();
  const employeeMap = getEmployeeMap_();
  const targetMap = getTargetMap_();

  const rows = values.slice(1)
    .filter(row => row[0])
    .map(row => {
      const name = row[0];
      const employee = employeeMap[name] || {};
      const dept = getByHeader_(row, idx, ['営業部', '所属営業部', '部門']) || employee.department || '';
      const store = getByHeader_(row, idx, ['拠点名', '店舗', '所属']) || employee.store || '';
      const role = getByHeader_(row, idx, ['役職']) || employee.role || '';
      const rank = getByHeader_(row, idx, ['ランク']) || employee.rank || '';
      const targets = targetMap[makeTargetKey_(month, '個人', dept, store, name)] || {};
      const assessment = firstNumber_(row, idx, ['査定Q', '査定数']);
      const purchase = firstNumber_(row, idx, ['買取Q', '買取数']);
      const mq = firstNumber_(row, idx, ['MQ', '当月納車MQ', '販売MQ']);
      const targetAssessment = targetNumber_(targets, '査定Q目標') || targetNumber_(targets, '目標査定数');
      const targetPurchase = targetNumber_(targets, '買取Q目標') || targetNumber_(targets, '目標買取数');
      const targetMq = targetNumber_(targets, 'MQ目標');

      return [
        month,
        dept,
        store,
        name,
        role,
        rank,
        assessment,
        purchase,
        getByHeader_(row, idx, ['成約率', '総成約率']),
        mq,
        firstNumber_(row, idx, ['予約数', '総予約']),
        firstNumber_(row, idx, ['予約契約数', '総契約']),
        firstNumber_(row, idx, ['決裁数']),
        targetAssessment,
        targetPurchase,
        targetNumber_(targets, '契約数目標') || targetNumber_(targets, '目標契約数'),
        targetNumber_(targets, '予約数目標') || targetNumber_(targets, '目標予約数'),
        targetNumber_(targets, '決裁数目標') || targetNumber_(targets, '目標決裁数'),
        formatRate_(assessment, targetAssessment),
        formatRate_(purchase, targetPurchase),
        formatRate_(mq, targetMq),
        assessment - targetAssessment,
        mq - targetMq
      ];
    });

  writeSalesDeptRows_(target, SALES_DEPT_PERSONAL_HEADERS, rows);
  return { ok: true, rows: rows.length };
}

function getSalesDeptOptions() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SALES_DEPT_DASH.sheets.dashDb);
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 3, sheet.getLastRow() - 1, 1).getDisplayValues().flat().filter(Boolean);
}

function getSalesDeptDashboard(deptName) {
  const cacheKey = `salesDeptDash:${deptName || ''}`;
  return getCachedSalesDept_(cacheKey, () => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SALES_DEPT_DASH.sheets.dashDb);
    if (!sheet) throw new Error('営業部DASH_DBがありません。createSalesDeptDashboardSheets()を実行してください。');
    const values = sheet.getDataRange().getDisplayValues();
    if (values.length < 2) return { options: [], selectedDept: '', summary: {}, targets: {}, kpis: [] };
    const header = values[0];
    const idx = makeSalesDeptHeaderIndex_(header);
    const options = values.slice(1).map(row => getByHeader_(row, idx, ['営業部名'])).filter(Boolean);
    const selected = deptName && options.includes(deptName) ? deptName : options[0];
    const row = values.slice(1).find(item => getByHeader_(item, idx, ['営業部名']) === selected) || values[1];
    const obj = rowToObject_(header, row);
    return {
      options,
      selectedDept: selected,
      summary: obj,
      kpis: buildDashboardKpiCards_(obj),
      staff: pickObject_(obj, ['スタッフ数', '責任者人数', '買取営業人数', '販売営業人数', '事務人数', 'その他人数']),
      revenue: pickObject_(obj, ['AAMQ', '販売MQ', '付帯MQ', 'KBMQ', 'スクラップMQ', 'クレジットMQ']),
      expense: pickObject_(obj, ['固定費', '契約金', '人件費', '情報料', '広告費', 'その他経費']),
      purchase: pickObject_(obj, ['買取情報数', '開示数', '査定台数実績', '買取台数実績', '査定CVR', '買取成約CVR', '買取情報成約率', 'AA処理Q', 'AA未処理Q', 'AA純MQ', 'AA@']),
      purchaseTypes: pickObject_(obj, ['AA台数', '展示台数', 'スクラップ台数', '代車台数', '営業車台数', 'その他台数']),
      aaBid: pickObject_(obj, ['落札台数', '流札台数', '取消台数', '翌月台数', '落札率', '流札率', '取消率']),
      sales: pickObject_(obj, ['売上', '販売台数実績', '受注Q', '納車台数実績', '納車済MQ', '未納車MQ', '販売純MQ', '付帯MQ', 'KBMQ']),
      attachments: pickObject_(obj, ['クレジット件数', 'クレジット比率', '保証件数', '保証比率', 'メンテナンス件数', 'メンテナンス比率', 'クリーニング件数', 'クリーニング比率', 'エアコン件数', 'エアコン比率', '楽々納車件数', '楽々納車比率', 'タイヤ交換件数', 'タイヤ交換比率']),
      progress: buildProgressRows_(obj)
    };
  });
}

function getSalesDeptDaily(deptName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SALES_DEPT_DASH.sheets.dashDaily);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getDisplayValues();
  const header = values[0];
  const idx = makeSalesDeptHeaderIndex_(header);
  return values.slice(1)
    .filter(row => getByHeader_(row, idx, ['営業部名']) === deptName)
    .map(row => rowToObject_(header, row));
}

function getSalesDeptMembers(deptName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SALES_DEPT_DASH.sheets.dashPersonal);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getDisplayValues();
  const header = values[0];
  const idx = makeSalesDeptHeaderIndex_(header);
  return values.slice(1)
    .filter(row => getByHeader_(row, idx, ['営業部名']) === deptName)
    .map(row => rowToObject_(header, row));
}

function getSalesDeptStores(deptName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SALES_DEPT_DASH.sheets.sourceStore);

  if (sheet && sheet.getLastRow() >= 2) {
    const values = sheet.getDataRange().getDisplayValues();
    const header = values[0];
    const idx = makeSalesDeptHeaderIndex_(header);
    const rows = values.slice(1)
      .filter(row => {
        const dept = getByHeader_(row, idx, ['営業部名', '所属営業部', '営業部', '部門']);
        return deptName ? dept === deptName : true;
      })
      .map(row => {
        const storeName = getByHeader_(row, idx, ['店舗名', '拠点名', '店舗']);
        return {
          '店舗名': storeName,
          '営業部名': getByHeader_(row, idx, ['営業部名', '所属営業部', '営業部', '部門']),
          'スタッフ数': getByHeader_(row, idx, ['スタッフ数', '人数']),
          '売上': getByHeader_(row, idx, ['売上', '売上合計', '販売売上', '販売価格合計', '販売総額', '販売価格']),
          'MQ': getByHeader_(row, idx, ['MQ', 'トータルMQ', '総MQ', '当月納車MQ']),
          'F': getByHeader_(row, idx, ['F', 'F合計']),
          'G': getByHeader_(row, idx, ['G', '営業利益', '利益']),
          '買取Q': getByHeader_(row, idx, ['買取Q', '買取台数実績']),
          '販売Q': getByHeader_(row, idx, ['販売Q', '販売台数実績']),
          '査定Q': getByHeader_(row, idx, ['査定Q', '査定台数実績']),
          '成約率': getByHeader_(row, idx, ['成約率', '成約CVR', '買取成約CVR']),
          'AA割合': getByHeader_(row, idx, ['AA割合', 'AA比率']),
          '展示割合': getByHeader_(row, idx, ['展示割合', '商品比率']),
          '固定費': getByHeader_(row, idx, ['固定費', '固定費合計']),
          '人件費': getByHeader_(row, idx, ['人件費', '人件費合計']),
          '広告費': getByHeader_(row, idx, ['広告費', '広告費合計'])
        };
      })
      .filter(row => row['店舗名']);

    if (rows.length > 0) return rows;
  }

  return buildStoresFromMembers_(deptName);
}

function getTargetSettings(deptName) {
  const targetMap = getTargetMap_();
  const month = getSalesDeptTargetMonth_();
  return targetMap[makeTargetKey_(month, '営業部', deptName, '', '')] || {};
}

function createSalesDeptDashboardRefreshTrigger() {
  ScriptApp.newTrigger('buildSalesDeptDashboardAllDbs')
    .timeBased()
    .everyHours(1)
    .create();
}

function ensureSalesDeptSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    const current = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), headers.length)).getDisplayValues()[0];
    const mismatch = headers.some((h, i) => current[i] !== h);
    if (mismatch) sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
  sheet.setFrozenRows(1);
  return sheet;
}

function writeSalesDeptRows_(sheet, headers, rows) {
  sheet.clearContents();
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (rows.length) sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
}

function resolveSalesDeptDashValue_(label, row, idx) {
  const candidates = {
    '売上': ['売上', '売上合計', '販売売上', '販売価格合計', '販売総額', '販売価格'],
    '平均@': ['平均@', '@'],
    '成約率': ['成約率', '総成約率', '成約CVR'],
    'AA割合': ['AA割合', 'AA比率'],
    '展示割合': ['展示割合', '商品比率'],
    'AAMQ': ['AAMQ', '当月AAMQ', 'AA粗利'],
    'AA純MQ': ['AA純MQ', 'AA処理済MQ'],
    '販売MQ': ['販売MQ', '販売粗利'],
    '販売純MQ': ['販売純MQ'],
    '納車済MQ': ['納車済MQ', '当月納車MQ'],
    '未納車MQ': ['未納車MQ', '当月未納車MQ'],
    '付帯MQ': ['付帯MQ', '当月付帯MQ'],
    '付帯総MQ': ['付帯総MQ'],
    'KBMQ': ['KBMQ', 'KB純MQ'],
    'スクラップMQ': ['スクラップMQ', 'スクラップ粗利'],
    'クレジットMQ': ['クレジットMQ'],
    '固定費': ['固定費'],
    '契約金': ['契約金'],
    '人件費': ['人件費'],
    '情報料': ['情報料'],
    '広告費': ['広告費'],
    'その他経費': ['その他経費', '雑費'],
    '買取情報数': ['買取情報数', '情報数'],
    '開示数': ['開示数'],
    '査定台数実績': ['査定台数実績', '査定Q'],
    '買取台数実績': ['買取台数実績', '買取Q'],
    '査定CVR': ['査定CVR'],
    '買取成約CVR': ['買取成約CVR', '成約率'],
    '買取情報成約率': ['買取情報成約率', '情報成約率'],
    'AA処理Q': ['AA処理Q', 'AA処理済Q'],
    'AA未処理Q': ['AA未処理Q'],
    'AAMQ': ['AAMQ', '当月AAMQ'],
    'AA平均粗利': ['AA平均粗利', 'AA@'],
    'AA@': ['AA@', 'AA平均粗利'],
    'AA台数': ['AA台数', 'AAQ'],
    '展示台数': ['展示台数', '商品Q'],
    'スクラップ台数': ['スクラップ台数', 'スクラップQ'],
    '代車台数': ['代車台数', '代車Q'],
    '営業車台数': ['営業車台数'],
    '落札台数': ['落札台数', 'AA落札Q'],
    '流札台数': ['流札台数'],
    '取消台数': ['取消台数'],
    '翌月台数': ['翌月台数', '翌月Q'],
    '落札率': ['落札率'],
    '流札率': ['流札率'],
    '取消率': ['取消率'],
    '販売台数実績': ['販売台数実績', '販売Q'],
    '受注Q': ['受注Q', '当月受注Q'],
    '納車台数実績': ['納車台数実績', '納車Q', '当月納車Q'],
    'クレジット件数': ['クレジット件数', 'クレジットQ'],
    'クレジット比率': ['クレジット比率'],
    '保証件数': ['保証件数', '保証Q'],
    '保証比率': ['保証比率'],
    'メンテナンス件数': ['メンテナンス件数', 'メンテQ'],
    'メンテナンス比率': ['メンテナンス比率'],
    'クリーニング件数': ['クリーニング件数'],
    'クリーニング比率': ['クリーニング比率'],
    'エアコン件数': ['エアコン件数'],
    'エアコン比率': ['エアコン比率'],
    '楽々納車件数': ['楽々納車件数'],
    '楽々納車比率': ['楽々納車比率'],
    'タイヤ交換件数': ['タイヤ交換件数'],
    'タイヤ交換比率': ['タイヤ交換比率']
  };
  return getByHeader_(row, idx, candidates[label] || [label]);
}

function getSalesDeptStaffCounts_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SALES_DEPT_DASH.sheets.sourceEmployee);
  const out = {};
  if (!sheet || sheet.getLastRow() < 2) return out;
  const values = sheet.getDataRange().getDisplayValues();
  const idx = makeSalesDeptHeaderIndex_(values[0]);
  values.slice(1).forEach(row => {
    const dept = getByHeader_(row, idx, ['営業部', '部門', '所属']);
    if (!dept) return;
    const role = getByHeader_(row, idx, ['役職', '職種']);
    if (!out[dept]) out[dept] = { total: 0, manager: 0, purchase: 0, sales: 0, office: 0, other: 0 };
    out[dept].total++;
    const bucket = classifyRole_(role);
    out[dept][bucket]++;
  });
  return out;
}

function classifyRole_(role) {
  const text = String(role || '');
  if (/営業部長|部長|店長|MG|責任者|課長/.test(text)) return 'manager';
  if (/買取/.test(text)) return 'purchase';
  if (/販売/.test(text)) return 'sales';
  if (/事務|書類|総務|管理/.test(text)) return 'office';
  return 'other';
}

function getEmployeeMap_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SALES_DEPT_DASH.sheets.sourceEmployee);
  const out = {};
  if (!sheet || sheet.getLastRow() < 2) return out;
  const values = sheet.getDataRange().getDisplayValues();
  const idx = makeSalesDeptHeaderIndex_(values[0]);
  values.slice(1).forEach(row => {
    const name = getByHeader_(row, idx, ['氏名', '名前']);
    if (!name) return;
    out[name] = {
      department: getByHeader_(row, idx, ['営業部', '部門', '所属']),
      store: getByHeader_(row, idx, ['店舗', '拠点', '所属']),
      role: getByHeader_(row, idx, ['役職']),
      rank: getByHeader_(row, idx, ['ランク'])
    };
  });
  return out;
}

function getTargetMap_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureSalesDeptSheet_(ss, SALES_DEPT_DASH.sheets.dashTarget, SALES_DEPT_TARGET_HEADERS);
  if (sheet.getLastRow() < 2) return {};
  const values = sheet.getDataRange().getDisplayValues();
  const header = values[0];
  const idx = makeSalesDeptHeaderIndex_(header);
  const out = {};
  values.slice(1).forEach(row => {
    const key = makeTargetKey_(
      getByHeader_(row, idx, ['対象月']),
      getByHeader_(row, idx, ['種別']),
      getByHeader_(row, idx, ['営業部名']),
      getByHeader_(row, idx, ['拠点名']),
      getByHeader_(row, idx, ['氏名'])
    );
    const obj = rowToObject_(header, row);
    out[key] = obj;
  });
  return out;
}

function makeTargetKey_(month, type, dept, store, name) {
  return [month || '', type || '', dept || '', store || '', name || ''].join('||');
}

function targetNumber_(targets, key) {
  return parseNumber_(targets && targets[key]);
}

function buildDashboardKpiCards_(obj) {
  return [
    ['売上', '売上', 'money'],
    ['トータルMQ', 'トータルMQ', 'money'],
    ['トータルF', 'トータルF', 'money'],
    ['G', 'G', 'money'],
    ['買取Q', '買取台数実績', 'q'],
    ['査定Q', '査定台数実績', 'q'],
    ['成約CVR', '買取成約CVR', 'rate'],
    ['査定CVR', '査定CVR', 'rate'],
    ['AAMQ', 'AAMQ', 'money'],
    ['AA処理Q', 'AA処理Q', 'q'],
    ['AA@', 'AA@', 'money'],
    ['販売Q', '販売台数実績', 'q'],
    ['納車Q', '納車台数実績', 'q'],
    ['納車済MQ', '納車済MQ', 'money'],
    ['未納車MQ', '未納車MQ', 'money']
  ].map(([label, key, type]) => ({ label, value: obj[key] || '0', type }));
}

function buildProgressRows_(obj) {
  const pairs = [
    ['買取情報数', '買取情報数目標', '買取情報数'],
    ['買取Q', '買取Q目標', '買取台数実績'],
    ['査定Q', '査定Q目標', '査定台数実績'],
    ['AAQ', 'AAQ目標', 'AA台数'],
    ['販売Q', '販売Q目標', '販売台数実績'],
    ['MQ', 'MQ目標', 'トータルMQ'],
    ['F', 'F目標', 'トータルF'],
    ['G', 'G目標', 'G'],
    ['予約数', '予約数目標', '予約数'],
    ['契約数', '契約数目標', '契約数'],
    ['決裁数', '決裁数目標', '決裁数']
  ];
  return pairs.map(([label, targetKey, actualKey]) => {
    const target = parseNumber_(obj[targetKey]);
    const actual = parseNumber_(obj[actualKey]);
    const rate = target ? Math.round(actual / target * 1000) / 10 : 0;
    return { label, target, actual, rate, diff: actual - target };
  });
}

function getSalesDeptTargetMonth_() {
  const now = new Date();
  return Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy/MM');
}

function getMonthProgress_() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const monthDays = new Date(year, month + 1, 0).getDate();
  const elapsedDays = now.getDate();
  return { monthDays, elapsedDays };
}

function getWeekday_(dateValue) {
  const d = new Date(dateValue);
  if (isNaN(d.getTime())) return '';
  return ['日', '月', '火', '水', '木', '金', '土'][d.getDay()];
}

function rowToObject_(header, row) {
  const obj = {};
  header.forEach((h, i) => { if (h) obj[h] = row[i] || ''; });
  return obj;
}

function pickObject_(obj, keys) {
  return keys.map(key => ({ label: key, value: obj[key] || '0' }));
}

function buildStoresFromMembers_(deptName) {
  const members = getSalesDeptMembers(deptName);
  const stores = {};

  members.forEach(member => {
    const store = member['拠点名'] || '未設定';
    if (!stores[store]) {
      stores[store] = {
        '店舗名': store,
        '営業部名': deptName || '',
        'スタッフ数': 0,
        '売上': '',
        'MQ': 0,
        'F': 0,
        'G': 0,
        '買取Q': 0,
        '販売Q': 0,
        '査定Q': 0,
        '成約率': '',
        'AA割合': '',
        '展示割合': '',
        '固定費': '',
        '人件費': '',
        '広告費': ''
      };
    }

    stores[store]['スタッフ数'] += 1;
    stores[store]['MQ'] += parseNumber_(member['MQ']);
    stores[store]['買取Q'] += parseNumber_(member['買取Q']);
    stores[store]['査定Q'] += parseNumber_(member['査定Q']);
  });

  Object.keys(stores).forEach(store => {
    const row = stores[store];
    row['成約率'] = formatRate_(row['買取Q'], row['査定Q']);
  });

  return Object.keys(stores).map(store => stores[store]);
}

function makeSalesDeptHeaderIndex_(header) {
  const idx = {};
  header.forEach((label, i) => {
    const key = String(label || '').trim();
    if (key && idx[key] === undefined) idx[key] = i;
  });
  return idx;
}

function getByHeader_(row, idx, candidates) {
  for (let i = 0; i < candidates.length; i++) {
    const key = candidates[i];
    if (idx[key] !== undefined) return String(row[idx[key]] || '').trim();
  }
  return '';
}

function firstNumber_(row, idx, candidates) {
  const value = getByHeader_(row, idx, candidates);
  return parseNumber_(value);
}

function firstNumberOrNull_(row, idx, candidates) {
  const value = getByHeader_(row, idx, candidates);
  if (value === '') return null;
  return parseNumber_(value);
}

function parseNumber_(value) {
  const num = Number(String(value || '').replace(/[¥￥,%\s]/g, ''));
  return isNaN(num) ? 0 : num;
}

function formatRate_(actual, target) {
  const a = parseNumber_(actual);
  const t = parseNumber_(target);
  if (!t) return '';
  return `${Math.round(a / t * 1000) / 10}%`;
}

function getCachedSalesDept_(key, builder) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(key);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {
      // ignore broken cache
    }
  }
  const value = builder();
  const text = JSON.stringify(value);
  if (text.length < 95000) cache.put(key, text, SALES_DEPT_DASH.cacheSeconds);
  return value;
}

function clearSalesDeptDashboardCache_() {
  CacheService.getScriptCache().removeAll(['salesDeptOptions']);
}
