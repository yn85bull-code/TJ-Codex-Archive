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

