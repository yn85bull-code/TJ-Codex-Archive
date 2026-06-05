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

// doGet(e) は既存コード側で統合するため、この分割版には入れていません。
// DoGet_Merge_Snippet.gs の内容を既存 doGet(e) と差し替えてください。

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

