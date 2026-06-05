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
