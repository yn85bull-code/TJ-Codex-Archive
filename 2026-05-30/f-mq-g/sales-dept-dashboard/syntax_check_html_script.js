
    let currentDept = '';

    function runGas(name, args) {
      return new Promise((resolve, reject) => {
        google.script.run.withSuccessHandler(resolve).withFailureHandler(reject)[name].apply(google.script.run, args || []);
      });
    }

    function esc(value) {
      return String(value ?? '').replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[s]));
    }

    function num(value) {
      const n = Number(String(value || '').replace(/[¥￥,%\s]/g, ''));
      return isNaN(n) ? 0 : n;
    }

    function fmt(value, type) {
      if (String(value || '').includes('%')) return value;
      if (type === 'rate') return value || '-';
      if (type === 'q') return `${Number(num(value)).toLocaleString('ja-JP')}Q`;
      return Number(num(value)).toLocaleString('ja-JP');
    }

    function valueClass(value) {
      return num(value) < 0 ? 'negative' : 'black';
    }

    function formatCountValue(value, type, noSuffix) {
      if (String(value || '').includes('%') || type === 'rate') return value || '-';
      if (type === 'q' && !noSuffix) return `${Number(num(value)).toLocaleString('ja-JP')}Q`;
      return Number(num(value)).toLocaleString('ja-JP');
    }

    function animateNumber(el, value, type, options = {}) {
      if (!el) return;
      el.classList.toggle('negative', num(value) < 0);
      const finalValue = formatCountValue(value, type, options.noSuffix);
      const target = num(value);
      if (String(value || '').includes('%') || type === 'rate') {
        el.textContent = finalValue;
        return;
      }
      const duration = options.duration || 1050;
      const start = performance.now();
      const sign = target < 0 ? -1 : 1;
      const absTarget = Math.abs(target);
      function tick(now) {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(absTarget * eased) * sign;
        el.textContent = formatCountValue(current, type, options.noSuffix);
        if (progress < 1) requestAnimationFrame(tick);
        else el.textContent = finalValue;
      }
      requestAnimationFrame(tick);
    }

    function animateCountUps(root = document) {
      root.querySelectorAll('[data-count-value]').forEach(el => {
        animateNumber(el, el.dataset.countValue, el.dataset.countType || '', {
          noSuffix: el.dataset.noSuffix === '1'
        });
      });
    }

    function animateBars() {
      requestAnimationFrame(() => {
        document.querySelectorAll('.bar[data-width]').forEach(bar => {
          bar.style.width = bar.dataset.width;
        });
      });
    }

    function calcAverage(total, count) {
      const c = num(count);
      if (!c) return 0;
      return Math.round(num(total) / c);
    }

    function renderCards(rootId, rows) {
      document.getElementById(rootId).innerHTML = Object.entries(rows || {}).map(([label, value]) => `
        <div class="mini"><span class="label">${esc(label)}</span><b class="${valueClass(value)}" data-count-value="${esc(value || 0)}">${esc(value || '0')}</b></div>
      `).join('');
      animateCountUps(document.getElementById(rootId));
    }

    function renderBars(rootId, rows, color = 'red') {
      const entries = Array.isArray(rows) ? rows : Object.entries(rows || {}).map(([label, value]) => ({ label, value }));
      const max = Math.max(1, ...entries.map(item => Math.abs(num(item.value))));
      document.getElementById(rootId).innerHTML = entries.map((item, i) => `
        <div class="bar-row"><div>${esc(item.label)}</div><div class="bar-track"><div class="bar ${color === 'black' || i % 2 ? 'black' : ''}" data-width="${Math.max(3, Math.min(100, Math.abs(num(item.value)) / max * 100))}%"></div></div><div class="${valueClass(item.value)}" data-count-value="${esc(item.value || 0)}">${esc(item.value || 0)}</div></div>
      `).join('');
      animateCountUps(document.getElementById(rootId));
      animateBars();
    }

    async function init() {
      const options = await runGas('getSalesDeptOptions');
      const select = document.getElementById('deptSelect');
      select.innerHTML = options.map(name => `<option>${esc(name)}</option>`).join('');
      currentDept = options[0] || '';
      select.onchange = () => { currentDept = select.value; loadDashboard(); };
      await loadDashboard();
    }

    async function loadDashboard() {
      document.getElementById('status').textContent = '読み込み中...';
      const dept = currentDept || document.getElementById('deptSelect').value;
      const [dash, daily, members, stores] = await Promise.all([
        runGas('getSalesDeptDashboard', [dept]),
        runGas('getSalesDeptDaily', [dept]),
        runGas('getSalesDeptMembers', [dept]),
        runGas('getSalesDeptStores', [dept])
      ]);
      currentDept = dash.selectedDept;
      renderDashboard(dash, daily, members, stores);
      document.getElementById('status').textContent = `${dash.selectedDept} / ${dash.summary['対象月'] || ''} / 更新: ${dash.summary['更新日時'] || '-'}`;
    }

    async function refreshDashDb() {
      document.getElementById('status').textContent = 'DASH DBを更新中...';
      await runGas('buildSalesDeptDashboardAllDbs');
      await loadDashboard();
    }

    function renderDashboard(dash, daily, members, stores) {
      const s = dash.summary || {};

      document.getElementById('basicInfo').innerHTML = [
        ['営業部', dash.selectedDept],
        ['対象月', s['対象月']],
        ['スタッフ数', s['スタッフ数']],
        ['成約率', s['成約率']],
        ['AA割合', s['AA割合']],
        ['展示割合', s['展示割合']]
      ].map(([label, value]) => `<div class="basic-item"><div class="label">${label}</div><div class="value">${esc(value || '-')}</div></div>`).join('');

      animateNumber(document.getElementById('mainG'), s['G'], 'money');
      animateNumber(document.getElementById('mainSales'), s['売上'], 'money');
      animateNumber(document.getElementById('mainMq'), s['トータルMQ'], 'money');
      animateNumber(document.getElementById('mainF'), s['トータルF'], 'money');
      animateNumber(document.getElementById('aaAvg'), s['AA@'] || s['AA平均粗利'], 'money');
      animateNumber(document.getElementById('salesAvg'), calcAverage(s['販売純MQ'] || s['販売MQ'], s['販売台数実績'] || s['販売Q']), 'money');

      const priorityRows = [
        { label: '売上', value: s['売上'], type: 'money', big: true, red: true },
        { label: 'MQ', value: s['トータルMQ'], type: 'money', big: true, red: true },
        { label: 'F', value: s['トータルF'], type: 'money', big: true },
        { label: '買取Q', value: s['買取台数実績'], type: 'q', noSuffix: true },
        { label: '販売Q', value: s['販売台数実績'], type: 'q', noSuffix: true, red: true }
      ];
      document.getElementById('priorityGrid').innerHTML = priorityRows.map(row => `
        <div class="metric ${row.big ? 'big' : ''} ${row.red ? 'red-border' : ''}">
          <div class="label">${esc(row.label)}</div>
          <div class="value ${valueClass(row.value)}" data-count-value="${esc(row.value || 0)}" data-count-type="${esc(row.type || '')}" data-no-suffix="${row.noSuffix ? '1' : '0'}">0</div>
        </div>
      `).join('');
      animateCountUps(document.getElementById('priorityGrid'));

      renderBars('revenueBars', dash.revenue, 'red');
      renderBars('expenseBars', dash.expense, 'black');
      renderCards('staffGrid', Object.fromEntries((dash.staff || []).map(x => [x.label, x.value])));
      renderBars('staffBars', dash.staff, 'red');
      renderCards('purchaseGrid', Object.fromEntries((dash.purchase || []).map(x => [x.label, x.value])));
      renderBars('purchaseTypeBars', dash.purchaseTypes, 'black');
      renderCards('aaGrid', Object.fromEntries((dash.aaBid || []).map(x => [x.label, x.value])));
      renderCards('salesGrid', Object.fromEntries((dash.sales || []).map(x => [x.label, x.value])));
      renderCards('attachGrid', Object.fromEntries((dash.attachments || []).map(x => [x.label, x.value])));
      renderProgress(dash.progress || []);
      renderCalendar(daily || []);
      renderStores(stores || []);
      renderMembers(members || []);
    }

    function renderProgress(rows) {
      document.getElementById('progressTable').innerHTML = `
        <table class="progress-table"><thead><tr><th>項目</th><th>目標</th><th>実績</th><th>進捗</th><th>差分</th></tr></thead><tbody>
        ${rows.map(row => `<tr><td>${esc(row.label)}</td><td>${row.target.toLocaleString('ja-JP')}</td><td>${row.actual.toLocaleString('ja-JP')}</td><td><div class="bar-track"><div class="bar ${row.rate >= 100 ? 'black' : ''}" data-width="${Math.min(100, row.rate)}%"></div></div> ${row.rate}%</td><td class="${row.diff < 0 ? 'red' : 'black'}">${row.diff.toLocaleString('ja-JP')}</td></tr>`).join('')}
        </tbody></table>`;
      animateBars();
    }

    function renderCalendar(rows) {
      document.getElementById('calendar').innerHTML = rows.map(row => `
        <div class="day">
          <div class="day-head">${esc(row['日付'])} ${esc(row['曜日'])}</div>
          <small>査定 ${esc(row['査定件数'])} / 買取 ${esc(row['買取件数'])}</small>
          <small>販売 ${esc(row['販売件数'])} / 契約 ${esc(row['契約件数'])}</small>
          <small>CVR ${esc(row['買取成約CVR'])}</small>
        </div>
      `).join('') || '<div class="status">日別データがありません。</div>';
    }

    function renderMembers(rows) {
      const sorted = [...rows].sort((a, b) => num(b['MQ']) - num(a['MQ']));
      const top = sorted[0];
      const rankingHtml = top ? `
        <div class="rank-hero">
          <div class="rank-label">MQ RANKING 1位</div>
          <div class="rank-name">${esc(top['氏名'] || '-')}</div>
          <div class="rank-value" data-count-value="${esc(top['MQ'] || 0)}">0</div>
        </div>
        <div id="memberRankingBars"></div>
      ` : '<div class="status">個人別データがありません。</div>';
      document.getElementById('memberRanking').innerHTML = rankingHtml;
      if (top) {
        animateCountUps(document.getElementById('memberRanking'));
        renderBars('memberRankingBars', sorted.slice(1, 10).map(row => ({ label: row['氏名'], value: row['MQ'] })), 'red');
      }
      const groups = {};
      rows.forEach(row => {
        const store = row['拠点名'] || '未設定';
        if (!groups[store]) groups[store] = [];
        groups[store].push(row);
      });
      document.getElementById('members').innerHTML = Object.entries(groups).map(([store, list]) => `
        <div class="store-group">
          <h3>${esc(store)}</h3>
          <div class="table-wrap"><table><thead><tr><th>氏名</th><th>役職</th><th>ランク</th><th>査定Q</th><th>買取Q</th><th>成約率</th><th>MQ</th><th>予約</th><th>決裁</th><th>MQ進捗</th><th>MQ差分</th></tr></thead><tbody>
            ${list.map(row => `<tr><td>${esc(row['氏名'])}</td><td>${esc(row['役職'])}</td><td>${esc(row['ランク'])}</td><td>${esc(row['査定Q'])}</td><td>${esc(row['買取Q'])}</td><td>${esc(row['成約率'])}</td><td>${esc(row['MQ'])}</td><td>${esc(row['予約数'])}</td><td>${esc(row['決裁数'])}</td><td>${esc(row['MQ進捗'])}</td><td>${esc(row['MQ差分'])}</td></tr>`).join('')}
          </tbody></table></div>
        </div>
      `).join('');
    }

    function renderStores(rows) {
      const sorted = [...rows].sort((a, b) => num(b['G']) - num(a['G']) || num(b['MQ']) - num(a['MQ']));
      document.getElementById('stores').innerHTML = `
        <div class="table-wrap"><table><thead><tr><th>拠点名</th><th>人数</th><th>売上</th><th>G</th><th>MQ</th><th>F</th><th>買取Q</th><th>販売Q</th><th>査定Q</th><th>成約率</th><th>固定費</th><th>人件費</th><th>広告費</th></tr></thead><tbody>
          ${sorted.map(row => `<tr>
            <td>${esc(row['店舗名'])}</td>
            <td>${esc(row['スタッフ数'] || 0)}</td>
            <td class="${valueClass(row['売上'])}">${esc(fmt(row['売上']))}</td>
            <td class="${valueClass(row['G'])}">${esc(fmt(row['G']))}</td>
            <td>${esc(fmt(row['MQ']))}</td>
            <td>${esc(fmt(row['F']))}</td>
            <td>${esc(fmt(row['買取Q'], 'q'))}</td>
            <td>${esc(fmt(row['販売Q'], 'q'))}</td>
            <td>${esc(fmt(row['査定Q'], 'q'))}</td>
            <td>${esc(row['成約率'] || '-')}</td>
            <td>${esc(fmt(row['固定費']))}</td>
            <td>${esc(fmt(row['人件費']))}</td>
            <td>${esc(fmt(row['広告費']))}</td>
          </tr>`).join('')}
        </tbody></table></div>
      ` || '<div class="status">拠点データがありません。</div>';
    }

    init().catch(err => {
      document.getElementById('status').textContent = err.message || String(err);
    });
  
