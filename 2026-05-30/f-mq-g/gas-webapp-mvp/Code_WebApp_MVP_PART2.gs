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

