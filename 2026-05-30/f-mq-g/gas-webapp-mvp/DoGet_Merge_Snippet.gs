// ==========================================
// 既存 doGet(e) の統合例
// すでに doGet がある場合は、既存の doGet をこの形に寄せてください。
// ==========================================

function doGet(e) {
  const page = e && e.parameter && e.parameter.page ? e.parameter.page : '';

  if (page === 'dept') {
    return HtmlService
      .createHtmlOutputFromFile('SalesDeptDaily')
      .setTitle('営業部日報WEB')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  if (page === 'inventory') {
    return HtmlService
      .createHtmlOutputFromFile('WebApp')
      .setTitle('在庫管理WEB')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  if (page === 'mvp' || page === '') {
    return HtmlService
      .createHtmlOutputFromFile('WebApp_MVP')
      .setTitle('業務管理WEB')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }

  return HtmlService
    .createHtmlOutput('<p>ページが見つかりません。</p>')
    .setTitle('業務管理WEB');
}
