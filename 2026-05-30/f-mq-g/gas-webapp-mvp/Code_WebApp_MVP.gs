// ==========================================
// WEBアプリMVP：権限つき在庫・日報・編集API
// 既存GASに追加して使う想定です。
// ==========================================

const WEBAPP_CONFIG = {
  masterSpreadsheetId: '15QeVvu764RKjFKCWA2675ZajmzPM229ZV-oM0-m7Se8',
  sheets: {
    inventory: '在庫管理',
    salesSummary: '営業部別集計',
    dailyReport: '日報入力',
    auditLog: '操作ログ',
    employee: '社員名簿',
    store: '店舗一覧',
    role: '権限マスタ'
  },
  roles: {
    admin: '管理者',
    manager: '責任者',
    staff: '営業',
    viewer: '閲覧'
  }
};

function doGet(e) {
  const page = e && e.parameter && e.parameter.page ? e.parameter.page : '';

  if (page === 'dept') {
    return HtmlService
      .createHtmlOutputFromFile('SalesDeptDaily')
      .setTitle('営業部日報WEB')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  return HtmlService
    .createHtmlOutputFromFile('WebApp_MVP')
    .setTitle('業務管理WEB')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function getAppBootstrap() {
  const user = getCurrentUserProfile_();

  return {
    user: user,
    permissions: {
      canViewAll: canViewAll_(user),
      canEditInventory: canEditInventory_(user),
      canSubmitDaily: canSubmitDaily_(user),
      canManageMaster: user.role === WEBAPP_CONFIG.roles.admin
    },
    salesDepartments: getAllowedSalesDepartments_(user)
  };
}

function getCurrentUserProfile_() {
  const email = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  const fallback = {
    email: email,
    name: email || '未ログイン',
    role: WEBAPP_CONFIG.roles.viewer,
    store: '',
    dept: '',
    isKnownUser: false
  };

  if (!email) return fallback;

  const master = SpreadsheetApp.openById(WEBAPP_CONFIG.masterSpreadsheetId);
  const roleSheet = master.getSheetByName(WEBAPP_CONFIG.sheets.role);

  if (roleSheet) {
    const roleValues = roleSheet.getDataRange().getDisplayValues();
    const roleHeader = roleValues[0] || [];
    const idx = makeHeaderIndex_(roleHeader);

    for (let r = 1; r < roleValues.length; r++) {
      const row = roleValues[r];
      const rowEmail = getByHeader_(row, idx, ['メール', 'メールアドレス', 'email']).toLowerCase();
      if (rowEmail !== email) continue;

      return {
        email: email,
        name: getByHeader_(row, idx, ['氏名', '名前', '社員名']) || email,
        role: getByHeader_(row, idx, ['権限', 'ロール', 'role']) || WEBAPP_CONFIG.roles.viewer,
        store: getByHeader_(row, idx, ['所属', '店舗', '所属店舗']),
        dept: getByHeader_(row, idx, ['営業部', '所属営業部', '部門']),
        isKnownUser: true
      };
    }
  }

  const employeeSheet = master.getSheetByName(WEBAPP_CONFIG.sheets.employee);
  if (!employeeSheet) return fallback;

  const values = employeeSheet.getDataRange().getDisplayValues();
  const header = values[0] || [];
  const idx = makeHeaderIndex_(header);

  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const rowEmail = getByHeader_(row, idx, ['メール', 'メールアドレス', '会社携帯', 'email']).toLowerCase();
    if (rowEmail && rowEmail !== email) continue;

    const name = getByHeader_(row, idx, ['氏名', '名前']);
    if (!rowEmail && !name) continue;

    return {
      email: email,
      name: name || email,
      role: getByHeader_(row, idx, ['権限', '役職']) || WEBAPP_CONFIG.roles.staff,
      store: getByHeader_(row, idx, ['所属', '店舗']),
      dept: resolveDeptByStore_(getByHeader_(row, idx, ['所属', '店舗'])),
      isKnownUser: true
    };
  }

  return fallback;
}

function searchInventoryWebApp(criteria) {
  const user = getCurrentUserProfile_();
  assertCanView_(user);

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(WEBAPP_CONFIG.sheets.inventory);
  if (!sheet) throw new Error('在庫管理シートが見つかりません。');

  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  const header = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  const idx = makeHeaderIndex_(header);
  const keyword = normalizeSearchText_(criteria && criteria.keyword);
  const status = String(criteria && criteria.status || '').trim();
  const dept = String(criteria && criteria.dept || '').trim();
  const hardLimit = keyword || status || dept ? 100 : 30;
  const maxScanRows = keyword || status || dept ? 1500 : 300;
  const startRow = Math.max(2, lastRow - maxScanRows + 1);
  const rowCount = lastRow - startRow + 1;

  const neededLabels = [
    '営業部', '所属営業部', '買取拠点', '店舗', '所属',
    'ステータス', '進捗ステータス', '取引ステータス',
    '車台番号', '車種', '顧客名', '買取担当', '担当', '販売担当',
    '販売先', '買取日付', '買取区分', '決裁者', '契約金額'
  ];
  const neededColIndexes = Array.from(new Set(
    neededLabels.map(label => idx[label]).filter(colIdx => colIdx !== undefined)
  )).sort((a, b) => a - b);

  if (neededColIndexes.length === 0) return [];

  const minColIdx = neededColIndexes[0];
  const maxColIdx = neededColIndexes[neededColIndexes.length - 1];
  const rangeValues = sheet
    .getRange(startRow, minColIdx + 1, rowCount, maxColIdx - minColIdx + 1)
    .getDisplayValues();

  const output = [];

  for (let offset = rowCount - 1; offset >= 0; offset--) {
    const row = [];
    neededColIndexes.forEach(colIdx => {
      row[colIdx] = rangeValues[offset][colIdx - minColIdx];
    });

    if (!isRowVisibleToUser_(row, idx, user)) continue;

    const rowDept = resolveDeptForInventoryRow_(row, idx);
    if (dept && rowDept !== dept) continue;

    const rowStatus = getByHeader_(row, idx, ['ステータス', '進捗ステータス', '取引ステータス']);
    if (status && rowStatus !== status) continue;

    const target = [
      getByHeader_(row, idx, ['車台番号']),
      getByHeader_(row, idx, ['車種']),
      getByHeader_(row, idx, ['顧客名']),
      getByHeader_(row, idx, ['買取担当']),
      getByHeader_(row, idx, ['販売先']),
      rowDept,
      rowStatus
    ].join(' ');

    if (keyword && !normalizeSearchText_(target).includes(keyword)) continue;

    output.push({
      rowNumber: startRow + offset,
      dept: rowDept,
      status: rowStatus,
      kaitoriDate: getByHeader_(row, idx, ['買取日付']),
      type: getByHeader_(row, idx, ['買取区分']),
      store: getByHeader_(row, idx, ['買取拠点', '店舗']),
      buyer: getByHeader_(row, idx, ['買取担当']),
      approver: getByHeader_(row, idx, ['決裁者']),
      carName: getByHeader_(row, idx, ['車種']),
      chassis: getByHeader_(row, idx, ['車台番号']),
      amount: getByHeader_(row, idx, ['契約金額']),
      customer: getByHeader_(row, idx, ['顧客名'])
    });

    if (output.length >= hardLimit) break;
  }

  return output;
}

function getInventoryDetail(rowNumber) {
  const user = getCurrentUserProfile_();
  assertCanView_(user);

  const rowNum = Number(rowNumber);
  if (!rowNum || rowNum < 2) throw new Error('行番号が不正です。');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(WEBAPP_CONFIG.sheets.inventory);
  if (!sheet) throw new Error('在庫管理シートが見つかりません。');

  const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const row = sheet.getRange(rowNum, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const idx = makeHeaderIndex_(header);

  if (!isRowVisibleToUser_(row, idx, user)) {
    throw new Error('この案件を閲覧する権限がありません。');
  }

  return {
    rowNumber: rowNum,
    canEdit: canEditInventoryRow_(user, row, idx),
    fields: header.map((label, i) => ({
      label: label,
      value: row[i] || '',
      editable: isEditableInventoryField_(label, user)
    })).filter(item => item.label)
  };
}

function updateInventoryFields(payload) {
  const user = getCurrentUserProfile_();
  const rowNum = Number(payload && payload.rowNumber);
  const updates = payload && payload.updates ? payload.updates : {};

  if (!rowNum || rowNum < 2) throw new Error('行番号が不正です。');
  if (!canEditInventory_(user)) throw new Error('在庫を編集する権限がありません。');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(WEBAPP_CONFIG.sheets.inventory);
  if (!sheet) throw new Error('在庫管理シートが見つかりません。');

  const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const row = sheet.getRange(rowNum, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const idx = makeHeaderIndex_(header);

  if (!canEditInventoryRow_(user, row, idx)) {
    throw new Error('この案件を編集する権限がありません。');
  }

  const changed = [];
  Object.keys(updates).forEach(label => {
    if (!isEditableInventoryField_(label, user)) return;

    const colIdx = idx[label];
    if (colIdx === undefined) return;

    const oldValue = row[colIdx] || '';
    const newValue = updates[label];
    if (String(oldValue) === String(newValue)) return;

    sheet.getRange(rowNum, colIdx + 1).setValue(newValue);
    changed.push({ label: label, oldValue: oldValue, newValue: newValue });
  });

  if (changed.length > 0) {
    appendAuditLog_({
      action: 'UPDATE_INVENTORY',
      user: user,
      rowNumber: rowNum,
      changes: changed
    });
  }

  return { ok: true, changedCount: changed.length };
}

function submitDailyReport(payload) {
  const user = getCurrentUserProfile_();
  if (!canSubmitDaily_(user)) throw new Error('日報を入力する権限がありません。');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = getOrCreateDailyReportSheet_(ss);

  const now = new Date();
  const row = [
    now,
    user.email,
    user.name,
    user.dept,
    user.store,
    payload && payload.reportDate ? payload.reportDate : Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy/MM/dd'),
    payload && payload.visitCount ? payload.visitCount : '',
    payload && payload.assessmentCount ? payload.assessmentCount : '',
    payload && payload.contractCount ? payload.contractCount : '',
    payload && payload.expectedMq ? payload.expectedMq : '',
    payload && payload.memo ? payload.memo : '',
    payload && payload.tomorrowPlan ? payload.tomorrowPlan : ''
  ];

  sheet.appendRow(row);

  appendAuditLog_({
    action: 'SUBMIT_DAILY_REPORT',
    user: user,
    rowNumber: sheet.getLastRow(),
    changes: [{ label: '日報', oldValue: '', newValue: JSON.stringify(payload || {}) }]
  });

  return { ok: true };
}

function getSalesKpiForWebApp(deptName) {
  const user = getCurrentUserProfile_();
  assertCanView_(user);

  const targetDept = String(deptName || user.dept || '').trim();
  if (!canViewDept_(user, targetDept)) {
    throw new Error('この営業部を閲覧する権限がありません。');
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(WEBAPP_CONFIG.sheets.salesSummary);
  if (!sheet) throw new Error('営業部別集計シートが見つかりません。');

  const values = sheet.getDataRange().getDisplayValues();
  if (values.length < 2) return null;

  const headers = values[0];
  const deptIdx = 0;

  for (let r = 1; r < values.length; r++) {
    if (String(values[r][deptIdx]).trim() !== targetDept) continue;

    return {
      deptName: targetDept,
      items: headers.slice(1).map((label, i) => ({
        label: label,
        value: values[r][i + 1] || ''
      })).filter(item => item.label)
    };
  }

  return null;
}

function assertCanView_(user) {
  if (!user || !user.isKnownUser) {
    throw new Error('ユーザー登録がありません。管理者に権限登録を依頼してください。');
  }
}

function canViewAll_(user) {
  return user.role === WEBAPP_CONFIG.roles.admin;
}

function canEditInventory_(user) {
  return [
    WEBAPP_CONFIG.roles.admin,
    WEBAPP_CONFIG.roles.manager
  ].includes(user.role);
}

function canSubmitDaily_(user) {
  return [
    WEBAPP_CONFIG.roles.admin,
    WEBAPP_CONFIG.roles.manager,
    WEBAPP_CONFIG.roles.staff
  ].includes(user.role);
}

function canViewDept_(user, dept) {
  if (canViewAll_(user)) return true;
  return String(user.dept || '').trim() === String(dept || '').trim();
}

function canEditInventoryRow_(user, row, idx) {
  if (user.role === WEBAPP_CONFIG.roles.admin) return true;
  if (user.role !== WEBAPP_CONFIG.roles.manager) return false;

  const rowDept = resolveDeptForInventoryRow_(row, idx);
  return rowDept && rowDept === user.dept;
}

function isRowVisibleToUser_(row, idx, user) {
  if (canViewAll_(user)) return true;

  const rowDept = resolveDeptForInventoryRow_(row, idx);
  if (rowDept && rowDept === user.dept) return true;

  const buyer = getByHeader_(row, idx, ['買取担当', '担当', '販売担当']);
  return buyer && user.name && buyer === user.name;
}

function isEditableInventoryField_(label, user) {
  if (user.role === WEBAPP_CONFIG.roles.admin) return true;

  const allowedForManager = [
    '入庫予定日',
    '入庫日',
    '入庫方法',
    '入庫ステータス',
    '書類予定日',
    '書類受領日',
    '書類ステータス',
    '名義ステータス',
    '保管場所',
    '備考',
    'メモ'
  ];

  return user.role === WEBAPP_CONFIG.roles.manager && allowedForManager.includes(label);
}

function getAllowedSalesDepartments_(user) {
  if (!canViewAll_(user)) return user.dept ? [user.dept] : [];

  const master = SpreadsheetApp.openById(WEBAPP_CONFIG.masterSpreadsheetId);
  const storeSheet = master.getSheetByName(WEBAPP_CONFIG.sheets.store);
  if (!storeSheet) return [];

  const values = storeSheet.getDataRange().getDisplayValues();
  const header = values[0] || [];
  const idx = makeHeaderIndex_(header);
  const deptSet = {};

  for (let r = 1; r < values.length; r++) {
    const dept = getByHeader_(values[r], idx, ['所属営業部', '営業部']);
    if (dept) deptSet[dept] = true;
  }

  return Object.keys(deptSet);
}

function resolveDeptForInventoryRow_(row, idx) {
  const directDept = getByHeader_(row, idx, ['営業部', '所属営業部']);
  if (directDept) return directDept;

  const store = getByHeader_(row, idx, ['買取拠点', '店舗', '所属']);
  return resolveDeptByStore_(store);
}

function resolveDeptByStore_(storeName) {
  const store = String(storeName || '').trim();
  if (!store) return '';

  const master = SpreadsheetApp.openById(WEBAPP_CONFIG.masterSpreadsheetId);
  const storeSheet = master.getSheetByName(WEBAPP_CONFIG.sheets.store);
  if (!storeSheet) return '';

  const values = storeSheet.getDataRange().getDisplayValues();
  const header = values[0] || [];
  const idx = makeHeaderIndex_(header);

  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const rowStore = getByHeader_(row, idx, ['店舗名', '店舗']);
    if (rowStore === store) {
      return getByHeader_(row, idx, ['所属営業部', '営業部']);
    }
  }

  return '';
}

function getOrCreateDailyReportSheet_(ss) {
  let sheet = ss.getSheetByName(WEBAPP_CONFIG.sheets.dailyReport);
  if (sheet) return sheet;

  sheet = ss.insertSheet(WEBAPP_CONFIG.sheets.dailyReport);
  sheet.getRange(1, 1, 1, 12).setValues([[
    '登録日時',
    'メール',
    '氏名',
    '営業部',
    '店舗',
    '日報日',
    '訪問数',
    '査定数',
    '成約数',
    '見込みMQ',
    'メモ',
    '明日の予定'
  ]]);
  sheet.setFrozenRows(1);
  return sheet;
}

function appendAuditLog_(entry) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(WEBAPP_CONFIG.sheets.auditLog);

  if (!sheet) {
    sheet = ss.insertSheet(WEBAPP_CONFIG.sheets.auditLog);
    sheet.getRange(1, 1, 1, 8).setValues([[
      '日時',
      '操作',
      'メール',
      '氏名',
      '営業部',
      '対象行',
      '変更内容',
      'JSON'
    ]]);
    sheet.setFrozenRows(1);
  }

  sheet.appendRow([
    new Date(),
    entry.action || '',
    entry.user && entry.user.email || '',
    entry.user && entry.user.name || '',
    entry.user && entry.user.dept || '',
    entry.rowNumber || '',
    (entry.changes || []).map(c => c.label).join(', '),
    JSON.stringify(entry)
  ]);
}

function makeHeaderIndex_(header) {
  const idx = {};
  header.forEach((label, i) => {
    const key = String(label || '').trim();
    if (key) idx[key] = i;
  });
  return idx;
}

function getByHeader_(row, idx, candidates) {
  for (let i = 0; i < candidates.length; i++) {
    const key = candidates[i];
    if (idx[key] !== undefined) {
      return String(row[idx[key]] || '').trim();
    }
  }
  return '';
}

function normalizeSearchText_(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[\s　\-－ーｰ−]/g, '')
    .trim();
}
