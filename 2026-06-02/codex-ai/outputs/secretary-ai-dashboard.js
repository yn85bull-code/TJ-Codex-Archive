const messages = [
  {
    id: 1,
    source: "Gmail",
    sourceClass: "gmail",
    title: "見積書の再確認依頼",
    summary: "先方が本日18:00までに金額と納期の確認を希望しています。",
    tag: "返信必要",
    filter: ["all", "urgent", "reply"],
  },
  {
    id: 2,
    source: "LINE",
    sourceClass: "line",
    title: "現場到着の遅延連絡",
    summary: "担当者から15分遅れの連絡。顧客への一報が必要です。",
    tag: "重要",
    filter: ["all", "urgent", "reply"],
  },
  {
    id: 3,
    source: "サイボウズ",
    sourceClass: "cybozu",
    title: "経費精算の承認依頼",
    summary: "交通費精算が承認待ちです。領収書添付あり、規定内の候補です。",
    tag: "承認待ち",
    filter: ["all", "urgent"],
  },
  {
    id: 4,
    source: "LINE",
    sourceClass: "line",
    title: "チーム週次の進捗報告",
    summary: "3件完了、2件遅延。遅延理由の追記依頼が必要です。",
    tag: "返信必要",
    filter: ["all", "reply"],
  },
];

const drafts = [
  {
    to: "山田様",
    channel: "Gmail",
    subject: "見積書の再確認について",
    body:
      "山田様\n\nご連絡ありがとうございます。\n見積金額と納期について、社内で最終確認のうえ本日17:30までにご返信いたします。\n恐れ入りますが、少々お待ちください。\n\nよろしくお願いいたします。",
  },
  {
    to: "現場チーム",
    channel: "LINE",
    subject: "到着遅延の共有",
    body:
      "ご連絡ありがとうございます。\n15分遅れの件、こちらで把握しました。\n到着予定時刻が確定したら、すぐに顧客側へ共有します。",
  },
];

const defaultIssues = [
  {
    category1: "事業課題",
    category2: "潜在課題",
    priority: "Should",
    department: "ALL",
    asIs: "MVVの共有が浸透しておらず、内部統制が取りづらく人依存経営に陥る。",
    todo: "Mission / Vision / Valueの言語化と共有運用を整備する。",
    result: "起票済み。共有方法と責任者を設定予定。",
    owner: "未設定",
    toBe: "判断基準が共通化され、部門横断で同じ価値観で動ける。",
    status: "起票",
    created: "2026-05-24",
    due: "未設定",
  },
  {
    category1: "事業課題",
    category2: "顕在課題",
    priority: "Should",
    department: "買取営業",
    asIs: "研修がルール通りに実施されておらず、スキル不十分のままお客様対応に移行している。",
    todo: "入社後7daysシート、スキルチェック、OJT完了条件を整備する。",
    result: "教育責任者の確認待ち。",
    owner: "佐藤",
    toBe: "研修完了基準を満たした人だけが顧客対応に移行する。",
    status: "対応中",
    created: "2026-05-25",
    due: "2026-06-14",
  },
  {
    category1: "事業課題",
    category2: "顕在課題",
    priority: "Should",
    department: "営業事務",
    asIs: "マニュアルや手順書が不足しており属人化が進み、新人が育ちにくい。",
    todo: "マニュアル整備、手順書作成、OJTプログラム作成。",
    result: "優先業務の洗い出し中。",
    owner: "田中",
    toBe: "誰が見ても同じ手順で対応できる状態。",
    status: "対応中",
    created: "2026-05-25",
    due: "2026-06-21",
  },
  {
    category1: "事業課題",
    category2: "潜在課題",
    priority: "must",
    department: "情シス",
    asIs: "顧客/従業員情報がUSB等で取得しやすく、情報漏洩リスクが高い。",
    todo: "USB制限、端末管理、ID/PASS管理の運用ルールを作る。",
    result: "制限方法を比較中。",
    owner: "鈴木",
    toBe: "情報持ち出しを制御し、退職後もデータが残らない。",
    status: "要承認",
    created: "2026-05-26",
    due: "2026-06-10",
  },
  {
    category1: "事業課題",
    category2: "顕在課題",
    priority: "must",
    department: "労務",
    asIs: "買取営業の打刻がなく、勤怠管理上のリスクが発生している。",
    todo: "事業場外みなし労働時間制の導入検討、求人媒体表記の見直し。",
    result: "労務確認が必要。",
    owner: "未設定",
    toBe: "勤怠実態と制度が一致し、残業代請求リスクを抑制できる。",
    status: "起票",
    created: "2026-05-26",
    due: "未設定",
  },
  {
    category1: "事業課題",
    category2: "顕在課題",
    priority: "Should",
    department: "営業",
    asIs: "回送ナンバーの配備基準と貸出・返却管理ルールが未整備。",
    todo: "配備基準、貸出台帳、返却確認フローを作る。",
    result: "台帳テンプレート作成待ち。",
    owner: "高橋",
    toBe: "不足や紛失が起きても追跡できる。",
    status: "起票",
    created: "未設定",
    due: "2026-06-30",
  },
];

const storageKey = "secretary-ai-issues-v1";
let issues = loadIssues();

const members = [
  { name: "あなた", role: "管理者", scope: "全社", detail: "全データ閲覧、権限変更、最終承認" },
  { name: "佐藤", role: "承認者", scope: "買取営業", detail: "部門課題の承認、担当割当" },
  { name: "田中", role: "編集者", scope: "営業事務", detail: "課題編集、進捗更新、コメント" },
  { name: "鈴木", role: "編集者", scope: "情シス", detail: "課題編集、進捗更新、コメント" },
  { name: "閲覧メンバー", role: "閲覧者", scope: "指定部門", detail: "閲覧とコメントのみ" },
];

const permissions = [
  ["管理者", "全課題の作成/編集/削除、権限変更、共有設定、最終承認", "なし"],
  ["承認者", "担当部門の承認、差戻し、担当者変更、期日変更", "権限変更と全社設定は不可"],
  ["編集者", "担当課題の進捗更新、コメント、添付追加", "削除、承認、権限変更は不可"],
  ["閲覧者", "共有された課題の閲覧、コメント", "編集、承認、外部連携実行は不可"],
];

const approvals = [
  { title: "経費精算 承認依頼", summary: "交通費 12,840円。領収書添付あり。規定内のため承認候補です。", action: "承認候補" },
  { title: "稟議書 差戻し候補", summary: "添付見積が1社のみ。比較見積または理由記載が不足しています。", action: "差戻し候補" },
  { title: "休暇申請 確認", summary: "チーム内の同日休暇が2名。業務影響の確認を推奨します。", action: "確認" },
];

const schedules = [
  ["10:00", "営業定例", "既存予定"],
  ["13:30", "契約書レビュー", "登録候補"],
  ["15:00", "顧客フォロー電話", "登録候補"],
  ["17:30", "見積回答期限", "注意"],
];

const activities = [
  "課題管理はチーム共有。部門、担当、Statusで絞り込みできます。",
  "Gmail / LINE / サイボウズは個人連携。本人の承認なしに送信・承認しません。",
  "メンバー権限は管理者、承認者、編集者、閲覧者で分けます。",
];

const priorityList = document.querySelector("#priorityList");
const activityList = document.querySelector("#activityList");
const messageList = document.querySelector("#messageList");
const draftList = document.querySelector("#draftList");
const taskRows = document.querySelector("#taskRows");
const memberGrid = document.querySelector("#memberGrid");
const permissionRows = document.querySelector("#permissionRows");
const approvalList = document.querySelector("#approvalList");
const scheduleGrid = document.querySelector("#scheduleGrid");
const departmentFilter = document.querySelector("#departmentFilter");
const statusFilter = document.querySelector("#statusFilter");
const ownerFilter = document.querySelector("#ownerFilter");
const issueForm = document.querySelector("#issueForm");
const resetDemo = document.querySelector("#resetDemo");
const toast = document.querySelector("#toast");

function withIds(rows) {
  return rows.map((issue, index) => ({
    id: issue.id || `issue-${Date.now()}-${index}`,
    progress: issue.progress ?? 0,
    ...issue,
  }));
}

function loadIssues() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    return Array.isArray(saved) && saved.length ? withIds(saved) : withIds(defaultIssues);
  } catch {
    return withIds(defaultIssues);
  }
}

function saveIssues() {
  localStorage.setItem(storageKey, JSON.stringify(issues));
}

function rebuildFilters() {
  const current = {
    department: departmentFilter.value,
    status: statusFilter.value,
    owner: ownerFilter.value,
  };
  const configs = [
    [departmentFilter, [...new Set(issues.map((issue) => issue.department).filter(Boolean))], current.department],
    [statusFilter, [...new Set(issues.map((issue) => issue.status).filter(Boolean))], current.status],
    [ownerFilter, [...new Set(issues.map((issue) => issue.owner).filter(Boolean))], current.owner],
  ];
  configs.forEach(([select, values, selected]) => {
    select.innerHTML = '<option value="all">すべて</option>';
    values.sort().forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      select.appendChild(option);
    });
    select.value = values.includes(selected) ? selected : "all";
  });
}

function badgeClass(text) {
  if (["must", "遅延", "差戻し候補", "要承認"].some((word) => text.includes(word))) return "badge danger";
  if (["重要", "注意", "未設定", "起票"].some((word) => text.includes(word))) return "badge warn";
  return "badge";
}

function shortText(text, length = 84) {
  if (!text) return "";
  return text.length > length ? `${text.slice(0, length)}...` : text;
}

function showToast(text) {
  toast.textContent = text;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2600);
}

function populateFilters() {
  rebuildFilters();
}

function renderPriority() {
  const priorityItems = [
    { source: "課題", sourceClass: "cybozu", title: "情報漏洩リスク", summary: "情シスのUSB/端末管理。期限 2026-06-10。", tag: "must" },
    { source: "課題", sourceClass: "line", title: "研修ルール未徹底", summary: "買取営業の教育フロー整備。担当 佐藤。", tag: "対応中" },
    { source: "個人", sourceClass: "gmail", title: "見積書の再確認依頼", summary: "返信下書きあり。あなたの送信承認待ち。", tag: "返信必要" },
  ];
  priorityList.innerHTML = priorityItems
    .map(
      (item) => `
        <article class="item">
          <span class="source ${item.sourceClass}">${item.source}</span>
          <div>
            <h3>${item.title}</h3>
            <p>${item.summary}</p>
          </div>
          <span class="${badgeClass(item.tag)}">${item.tag}</span>
        </article>
      `
    )
    .join("");
}

function renderActivities() {
  activityList.innerHTML = activities
    .map(
      (activity) => `
        <article class="item">
          <div>
            <h3>${activity}</h3>
            <p>チーム共有と個人連携を分離して、情報の見え方を権限で制御します。</p>
          </div>
        </article>
      `
    )
    .join("");
}

function renderMessages(filter = "all") {
  const rows = messages.filter((item) => item.filter.includes(filter));
  messageList.innerHTML = rows
    .map(
      (item) => `
        <article class="item">
          <span class="source ${item.sourceClass}">${item.source}</span>
          <div>
            <h3>${item.title}</h3>
            <p>${item.summary}</p>
          </div>
          <button class="ghost-button" type="button" data-draft="${item.id}">下書きへ</button>
        </article>
      `
    )
    .join("");
}

function renderDrafts() {
  draftList.innerHTML = drafts
    .map(
      (draft, index) => `
        <article class="draft-card">
          <h3>${draft.channel}: ${draft.subject}</h3>
          <p>宛先: ${draft.to}</p>
          <textarea aria-label="返信下書き ${index + 1}">${draft.body}</textarea>
          <div class="card-actions">
            <button class="primary-button" type="button" data-action="approve-draft">送信承認</button>
            <button class="secondary-button" type="button">修正依頼</button>
            <button class="ghost-button" type="button">保留</button>
          </div>
        </article>
      `
    )
    .join("");
}

function filteredIssues() {
  return issues.filter((issue) => {
    const deptOk = departmentFilter.value === "all" || issue.department === departmentFilter.value;
    const statusOk = statusFilter.value === "all" || issue.status === statusFilter.value;
    const ownerOk = ownerFilter.value === "all" || issue.owner === ownerFilter.value;
    return deptOk && statusOk && ownerOk;
  });
}

function statusOptions(current) {
  return ["起票", "対応中", "要承認", "完了", "保留"]
    .map((status) => `<option value="${status}" ${status === current ? "selected" : ""}>${status}</option>`)
    .join("");
}

function renderTasks() {
  taskRows.innerHTML = filteredIssues()
    .map(
      (issue) => `
        <tr data-issue-id="${issue.id}">
          <td data-label="分類1">${issue.category1}</td>
          <td data-label="分類2">${issue.category2}</td>
          <td data-label="優先度"><span class="${badgeClass(issue.priority)}">${issue.priority}</span></td>
          <td data-label="部門">${issue.department}</td>
          <td data-label="As-Is">${shortText(issue.asIs)}</td>
          <td data-label="対策・ToDo">${shortText(issue.todo)}</td>
          <td data-label="進捗・実施結果"><textarea class="inline-textarea" data-field="result">${issue.result || ""}</textarea></td>
          <td data-label="担当"><input class="inline-input" data-field="owner" value="${issue.owner || ""}" /></td>
          <td data-label="To-Be">${shortText(issue.toBe, 56)}</td>
          <td data-label="Status"><select class="inline-select" data-field="status">${statusOptions(issue.status)}</select></td>
          <td data-label="記入日">${issue.created}</td>
          <td data-label="期日"><input class="inline-input date-input" data-field="due" type="date" value="${issue.due === "未設定" ? "" : issue.due}" /></td>
          <td data-label="更新"><button class="ghost-button" type="button" data-save-issue="${issue.id}">保存</button></td>
        </tr>
      `
    )
    .join("");
}

function renderMembers() {
  memberGrid.innerHTML = members
    .map(
      (member) => `
        <article class="member-card">
          <div>
            <h3>${member.name}</h3>
            <p>${member.scope}</p>
          </div>
          <span class="${badgeClass(member.role)}">${member.role}</span>
          <p>${member.detail}</p>
        </article>
      `
    )
    .join("");
  permissionRows.innerHTML = permissions
    .map(([role, can, limit]) => `<tr><td>${role}</td><td>${can}</td><td>${limit}</td></tr>`)
    .join("");
}

function renderApprovals() {
  approvalList.innerHTML = approvals
    .map(
      (approval) => `
        <article class="approval-card">
          <h3>${approval.title}</h3>
          <p>${approval.summary}</p>
          <div class="card-actions">
            <button class="primary-button" type="button" data-action="approve-flow">承認する</button>
            <button class="secondary-button" type="button">差戻し文案</button>
            <span class="${badgeClass(approval.action)}">${approval.action}</span>
          </div>
        </article>
      `
    )
    .join("");
}

function renderSchedules() {
  scheduleGrid.innerHTML = schedules
    .map(
      ([time, title, status]) => `
        <article class="schedule-card">
          <h3>${time} ${title}</h3>
          <p>${status}</p>
          <div class="card-actions">
            <button class="ghost-button" type="button">詳細</button>
            ${status === "登録候補" ? '<button class="primary-button" type="button" data-action="register-schedule">登録承認</button>' : ""}
          </div>
        </article>
      `
    )
    .join("");
}

function activateView(view) {
  document.querySelector(".workspace").classList.toggle("detail-mode", view !== "overview");
  document.querySelectorAll(".nav-item").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  document.querySelectorAll("[data-panel]").forEach((panel) => {
    panel.classList.toggle("hidden", panel.dataset.panel !== view);
  });
  if (view === "overview") {
    document.querySelectorAll('[data-panel="overview"]').forEach((panel) => panel.classList.remove("hidden"));
  }
}

document.addEventListener("click", (event) => {
  const nav = event.target.closest("[data-view]");
  const jump = event.target.closest("[data-view-jump]");
  const action = event.target.closest("[data-action]");
  const draft = event.target.closest("[data-draft]");
  const saveButton = event.target.closest("[data-save-issue]");

  if (nav) activateView(nav.dataset.view);
  if (jump) activateView(jump.dataset.viewJump);
  if (draft) {
    activateView("drafts");
    showToast("関連する返信下書きを表示しました。");
  }
  if (saveButton) {
    const row = saveButton.closest("tr");
    const issue = issues.find((item) => item.id === saveButton.dataset.saveIssue);
    if (issue && row) {
      row.querySelectorAll("[data-field]").forEach((field) => {
        issue[field.dataset.field] = field.value || "未設定";
      });
      saveIssues();
      rebuildFilters();
      renderTasks();
      showToast("課題の進捗・担当・Statusを保存しました。");
    }
  }
  if (action) showToast("承認キューに記録しました。実連携時も最終実行は本人の操作のみです。");
});

document.querySelectorAll("[data-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-filter]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    renderMessages(button.dataset.filter);
  });
});

[departmentFilter, statusFilter, ownerFilter].forEach((select) => {
  select.addEventListener("change", renderTasks);
});

issueForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(issueForm).entries());
  const today = new Date().toISOString().slice(0, 10);
  issues.unshift({
    id: `issue-${Date.now()}`,
    category1: data.category1 || "事業課題",
    category2: data.category2 || "顕在課題",
    priority: data.priority || "Should",
    department: data.department || "未設定",
    asIs: data.asIs || "",
    todo: data.todo || "",
    result: "新規登録",
    owner: data.owner || "未設定",
    toBe: "",
    status: data.status || "起票",
    created: today,
    due: data.due || "未設定",
    progress: 0,
  });
  saveIssues();
  rebuildFilters();
  renderTasks();
  issueForm.reset();
  showToast("新しい課題を登録しました。");
});

resetDemo.addEventListener("click", () => {
  issues = withIds(defaultIssues);
  saveIssues();
  rebuildFilters();
  renderTasks();
  showToast("初期データに戻しました。");
});

document.querySelector("#approveSelected").addEventListener("click", () => {
  activateView("approvals");
  showToast("承認待ち一覧を開きました。");
});

populateFilters();
renderPriority();
renderActivities();
renderMessages();
renderDrafts();
renderTasks();
renderMembers();
renderApprovals();
renderSchedules();
