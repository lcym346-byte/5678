import './styles.css';
import {
  onAuthStateChanged,
  signOut,
  signInWithEmailAndPassword
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { auth, db, firebaseConfig, hasFirebaseConfig } from './services/firebase.js';
import { DEFAULT_ADMIN, createAuthAccount, loginWithUsername, logout, usernameToEmail } from './services/auth.js';
import { currency, escapeHtml, formatDate, slugify } from './utils/helpers.js';

const seedProducts = [
  { sku: 'TEA-001', name: '招牌紅茶茶葉', category: '茶類', supplier: '春山茶業', unit: '公斤', currentStock: 18, safetyStock: 25, minOrderQty: 5, leadTimeDays: 4, active: true },
  { sku: 'MILK-001', name: '鮮奶基底', category: '乳品', supplier: '鮮乳供應商', unit: '公升', currentStock: 36, safetyStock: 50, minOrderQty: 10, leadTimeDays: 2, active: true },
  { sku: 'CUP-M-001', name: '中杯紙杯', category: '耗材', supplier: '杯材供應商', unit: '個', currentStock: 650, safetyStock: 1200, minOrderQty: 500, leadTimeDays: 5, active: true },
  { sku: 'CUP-L-001', name: '大杯紙杯', category: '耗材', supplier: '杯材供應商', unit: '個', currentStock: 420, safetyStock: 900, minOrderQty: 300, leadTimeDays: 5, active: true },
  { sku: 'TOP-001', name: '珍珠配料', category: '配料', supplier: '配料工坊', unit: '公斤', currentStock: 12, safetyStock: 24, minOrderQty: 6, leadTimeDays: 3, active: true },
  { sku: 'TOP-002', name: '椰果配料', category: '配料', supplier: '配料工坊', unit: '公斤', currentStock: 8, safetyStock: 18, minOrderQty: 6, leadTimeDays: 3, active: true },
  { sku: 'SYRUP-001', name: '糖漿', category: '糖類', supplier: '糖漿食品', unit: '公升', currentStock: 20, safetyStock: 30, minOrderQty: 8, leadTimeDays: 4, active: true },
  { sku: 'CREAM-001', name: '奶蓋粉', category: '乳品', supplier: '乳品供應商', unit: '公斤', currentStock: 6, safetyStock: 14, minOrderQty: 4, leadTimeDays: 4, active: true }
];

const state = {
  authReady: false,
  currentUser: null,
  profile: null,
  products: [],
  users: [],
  submissions: [],
  activeTab: 'overview',
  activeModal: null,
  installPrompt: null,
  toasts: [],
  unsubscribers: []
};

const appRoot = document.querySelector('#app');
const modalRoot = document.querySelector('#modal-root');

function toast(message, type = 'success') {
  state.toasts = [...state.toasts, { id: crypto.randomUUID(), message, type }].slice(-4);
  renderToasts();
  setTimeout(() => {
    state.toasts = state.toasts.slice(1);
    renderToasts();
  }, 2800);
}

function renderToasts() {
  const stack = state.toasts
    .map((item) => `<div class="toast ${item.type}">${escapeHtml(item.message)}</div>`)
    .join('');
  let el = document.querySelector('.toast-stack');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast-stack';
    document.body.appendChild(el);
  }
  el.innerHTML = stack;
}

function closeModal() {
  state.activeModal = null;
  renderModal();
}

function openModal(type, payload = {}) {
  state.activeModal = { type, payload };
  renderModal();
}

function renderModal() {
  if (!state.activeModal) {
    modalRoot.innerHTML = '';
    return;
  }

  const { type, payload } = state.activeModal;
  const content = {
    product: productModal(payload.item),
    stock: stockModal(payload.item),
    store: storeModal(payload.item),
    rules: rulesModal()
  }[type];

  modalRoot.innerHTML = `
    <div class="modal-overlay" data-action="close-modal">
      <div class="modal" onclick="event.stopPropagation()">
        ${content}
      </div>
    </div>
  `;
}

function clearSubscriptions() {
  state.unsubscribers.forEach((unsub) => {
    try { unsub(); } catch {}
  });
  state.unsubscribers = [];
}

function registerPwa() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
  }
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    state.installPrompt = event;
    render();
  });
}

function baseScaffold(content) {
  return `
    <div class="page-shell">
      ${content}
      <div class="footer-note">StockFlow Pro ｜ Web + PWA + Firebase + Capacitor 商用版</div>
    </div>
  `;
}

function render() {
  if (!hasFirebaseConfig) {
    appRoot.innerHTML = renderMissingConfig();
    renderModal();
    return;
  }

  if (!state.authReady) {
    appRoot.innerHTML = renderLoading();
    renderModal();
    return;
  }

  if (!state.profile) {
    appRoot.innerHTML = renderLogin();
    renderModal();
    return;
  }

  appRoot.innerHTML = state.profile.role === 'admin' ? renderAdmin() : renderStore();
  renderModal();
}

function renderMissingConfig() {
  return `
    <div class="login-layout">
      <div class="glass login-card">
        <section class="login-panel">
          <div class="brand">
            <div class="brand-mark">📦</div>
            <div>
              <div class="title-xl">StockFlow Pro</div>
              <p class="muted">尚未注入 Firebase 設定，請依專案說明在 GitHub Secrets 或 .env 填入設定。</p>
            </div>
          </div>
          <div class="notice-box" style="margin-top:18px;">
            <div class="title-md">需要的環境變數</div>
            <div class="chips" style="margin-top:12px;">
              <span class="chip">VITE_FIREBASE_API_KEY</span>
              <span class="chip">VITE_FIREBASE_PROJECT_ID</span>
              <span class="chip">VITE_FIREBASE_APP_ID</span>
              <span class="chip">VITE_FIREBASE_MESSAGING_SENDER_ID</span>
            </div>
          </div>
        </section>
        <aside class="login-side">
          <div class="title-md">上傳 GitHub 後要做的事</div>
          <div class="stack" style="margin-top:16px;">
            <div class="info-box">1. 建立 Firebase 專案與 Firestore</div>
            <div class="info-box">2. 將專案上傳至 GitHub</div>
            <div class="info-box">3. 設定 GitHub Secrets</div>
            <div class="info-box">4. 在 Firebase Console 套用專案內的 Firestore Rules</div>
          </div>
        </aside>
      </div>
    </div>
  `;
}

function renderLoading() {
  return `
    <div class="login-layout">
      <div class="glass hero-card" style="width:min(520px,100%);text-align:center;">
        <div class="brand-mark" style="margin:0 auto 18px;">📦</div>
        <div class="title-lg">系統載入中</div>
        <p class="muted">正在連線 Firebase 與同步最新資料...</p>
      </div>
    </div>
  `;
}

function renderLogin() {
  return `
    <div class="login-layout">
      <div class="glass login-card">
        <section class="login-panel">
          <div class="brand">
            <div class="brand-mark">📦</div>
            <div>
              <div class="title-xl">StockFlow Pro</div>
              <p class="muted">多店登入、分店回報、叫貨計算、PWA 安裝與 Android APK 產出。</p>
            </div>
          </div>
          <form id="login-form" class="stack" style="margin-top:28px;">
            <div class="field">
              <label>帳號</label>
              <input name="username" placeholder="請輸入帳號，例如 admin 或 taipei01" required />
            </div>
            <div class="field">
              <label>密碼</label>
              <input name="password" type="password" placeholder="請輸入密碼" required />
            </div>
            <button class="btn btn-primary" type="submit">登入系統</button>
          </form>
          <div class="notice-box" style="margin-top:18px;">
            <strong>首次啟用說明</strong>
            <p class="muted" style="margin:8px 0 0;">若 Firebase 尚未建立任何帳號，第一次使用 <span class="code-pill">admin / admin123</span> 登入時，系統會自動建立主帳號與預設貨品。</p>
          </div>
        </section>
        <aside class="login-side">
          <div class="title-md">預設登入資料</div>
          <div class="stack" style="margin-top:16px;">
            <div class="info-box"><strong>主帳號</strong><div class="muted">帳號：admin ｜ 密碼：admin123</div></div>
            <div class="info-box"><strong>分店帳號</strong><div class="muted">由主帳號建立後即可立即登入</div></div>
            <div class="info-box"><strong>PWA 安裝</strong><div class="muted">Web 部署後可安裝到 Android 主畫面，再由 GitHub Actions 產出 APK。</div></div>
          </div>
        </aside>
      </div>
    </div>
  `;
}

function adminMetrics() {
  const reorderRows = buildReorderRows();
  const activeStores = state.users.filter((u) => u.role === 'store' && u.active).length;
  const lowStock = state.products.filter((p) => p.active && Number(p.currentStock) < Number(p.safetyStock)).length;
  return [
    { label: '啟用貨品', value: state.products.filter((p) => p.active).length, hint: '商品主檔數量', tone: 'primary' },
    { label: '啟用分店', value: activeStores, hint: '可登入門市帳號', tone: 'secondary' },
    { label: '低於安全庫存', value: lowStock, hint: '需優先注意', tone: 'warning' },
    { label: '需叫貨品項', value: reorderRows.filter((r) => r.suggestedOrder > 0).length, hint: '依最新分店回報計算', tone: 'danger' }
  ];
}

function renderAdmin() {
  const metrics = adminMetrics();
  const activeStores = state.users.filter((u) => u.role === 'store');
  const latestSubmission = state.submissions[0];

  return baseScaffold(`
    <section class="hero">
      <article class="glass hero-card">
        <div class="brand">
          <div class="brand-mark">📦</div>
          <div>
            <div class="title-lg">主控台</div>
            <p class="muted">歡迎，${escapeHtml(state.profile.displayName)}。你可以管理帳號、貨品、安全庫存、分店回報與叫貨建議。</p>
          </div>
        </div>
        <div class="badge-row" style="margin-top:18px;">
          <span class="badge badge--primary">權限：admin</span>
          <span class="badge badge--secondary">Firebase 即時同步</span>
          <span class="badge">登入帳號：${escapeHtml(state.profile.username)}</span>
        </div>
      </article>
      <article class="glass hero-card">
        <div class="title-md">快速操作</div>
        <div class="stack" style="margin-top:14px;">
          <div class="quick-actions">
            <button class="btn btn-primary" data-action="open-product-modal">新增貨品</button>
            <button class="btn btn-secondary" data-action="open-store-modal">新增分店帳號</button>
            <button class="btn" data-action="open-rules-modal">查看 Rules</button>
          </div>
          <div class="kpi-line"><span>最近回報</span><strong>${latestSubmission ? escapeHtml(latestSubmission.storeName) : '尚無回報'}</strong></div>
          <div class="kpi-line"><span>最近回報時間</span><strong>${latestSubmission ? formatDate(latestSubmission.createdAt) : '—'}</strong></div>
          <div class="kpi-line"><span>可安裝 PWA</span><strong>${state.installPrompt ? '可安裝' : '瀏覽器自行決定顯示時機'}</strong></div>
        </div>
      </article>
    </section>

    <section class="stats-grid">
      ${metrics.map((item) => `
        <article class="glass metric ${item.tone}">
          <div class="label">${item.label}</div>
          <div class="value">${currency(item.value)}</div>
          <div class="hint">${item.hint}</div>
        </article>
      `).join('')}
    </section>

    <div class="toolbar">
      <div class="tab-row">
        ${['overview','products','accounts','reorder','submissions'].map((tab) => `
          <button class="tab ${state.activeTab === tab ? 'active' : ''}" data-action="switch-tab" data-tab="${tab}">${adminTabLabel(tab)}</button>
        `).join('')}
      </div>
      <div class="quick-actions">
        ${state.installPrompt ? '<button class="btn btn-ghost" data-action="install-pwa">安裝 PWA</button>' : ''}
        <button class="btn" data-action="copy-json">匯出 JSON</button>
        <button class="btn btn-ghost" data-action="logout">登出</button>
      </div>
    </div>

    ${renderAdminTab(activeStores)}
  `);
}

function adminTabLabel(tab) {
  return {
    overview: '總覽',
    products: '貨品主檔',
    accounts: '帳號管理',
    reorder: '叫貨建議',
    submissions: '回報紀錄'
  }[tab];
}

function renderAdminTab(storeAccounts) {
  switch (state.activeTab) {
    case 'products':
      return renderProductsSection();
    case 'accounts':
      return renderAccountsSection(storeAccounts);
    case 'reorder':
      return renderReorderSection();
    case 'submissions':
      return renderSubmissionsSection();
    default:
      return renderOverviewSection(storeAccounts);
  }
}

function renderOverviewSection(storeAccounts) {
  const reorderRows = buildReorderRows().filter((row) => row.suggestedOrder > 0).slice(0, 5);
  const latestByStore = getLatestSubmissionsByStore();
  return `
    <section class="grid-two">
      <article class="glass content-card">
        <div class="section-head">
          <div>
            <h2 class="title-md">門市最新需求</h2>
            <div class="muted">每間分店只取最後一次提交，避免重複累加。</div>
          </div>
        </div>
        <div class="stack">
          ${storeAccounts.length === 0 ? '<div class="empty-box">尚未建立任何分店帳號。</div>' : storeAccounts.map((store) => {
            const submission = latestByStore.get(store.uid);
            return `
              <div class="list-item">
                <div class="list-main">
                  <strong>${escapeHtml(store.displayName)}</strong>
                  <span class="muted">帳號：${escapeHtml(store.username)} ｜ 狀態：${store.active ? '啟用' : '停用'}</span>
                  <span class="muted">最後回報：${submission ? formatDate(submission.createdAt) : '尚未提交'}</span>
                </div>
                <div class="badge-row">
                  <span class="badge badge--secondary">${submission ? `${submission.lines.length} 項需求` : '0 項'}</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </article>
      <article class="glass content-card">
        <div class="section-head">
          <div>
            <h2 class="title-md">優先叫貨清單</h2>
            <div class="muted">依最新分店回報 + 安全庫存自動運算。</div>
          </div>
        </div>
        <div class="stack">
          ${reorderRows.length === 0 ? '<div class="empty-box">目前沒有需叫貨項目。</div>' : reorderRows.map((row) => `
            <div class="list-item">
              <div class="list-main">
                <strong>${escapeHtml(row.name)}</strong>
                <span class="muted">SKU：${escapeHtml(row.sku)} ｜ 庫存 ${currency(row.currentStock)} ${escapeHtml(row.unit)} ｜ 安全庫存 ${currency(row.safetyStock)}</span>
              </div>
              <div class="badge badge--warning">建議叫貨 ${currency(row.suggestedOrder)} ${escapeHtml(row.unit)}</div>
            </div>
          `).join('')}
        </div>
      </article>
    </section>
  `;
}

function renderProductsSection() {
  return `
    <section class="glass content-card">
      <div class="section-head">
        <div>
          <h2 class="title-md">貨品主檔管理</h2>
          <div class="muted">管理 SKU、供應商、單位、目前庫存、安全庫存、最小叫貨量與啟用狀態。</div>
        </div>
        <button class="btn btn-primary" data-action="open-product-modal">新增貨品</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>SKU</th>
              <th>貨品</th>
              <th>供應商 / 類別</th>
              <th>庫存</th>
              <th>安全庫存</th>
              <th>最小叫貨量</th>
              <th>狀態</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${state.products.map((item) => `
              <tr>
                <td><span class="code-pill">${escapeHtml(item.sku)}</span></td>
                <td>
                  <strong>${escapeHtml(item.name)}</strong><br />
                  <span class="muted">備貨 ${currency(item.leadTimeDays)} 天</span>
                </td>
                <td>${escapeHtml(item.supplier || '—')}<br /><span class="muted">${escapeHtml(item.category || '未分類')}</span></td>
                <td>${currency(item.currentStock)} ${escapeHtml(item.unit)}</td>
                <td>${currency(item.safetyStock)} ${escapeHtml(item.unit)}</td>
                <td>${currency(item.minOrderQty || 0)} ${escapeHtml(item.unit)}</td>
                <td><span class="badge ${item.active ? 'badge--secondary' : 'badge--danger'}">${item.active ? '啟用' : '停用'}</span></td>
                <td>
                  <div class="list-actions">
                    <button class="btn small" data-action="edit-product" data-id="${item.id}">編輯</button>
                    <button class="btn small" data-action="stock-product" data-id="${item.id}">庫存</button>
                    <button class="btn small btn-danger" data-action="delete-product" data-id="${item.id}">刪除</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderAccountsSection(storeAccounts) {
  return `
    <section class="glass content-card">
      <div class="section-head">
        <div>
          <h2 class="title-md">主帳號 / 分店帳號管理</h2>
          <div class="muted">可建立分店登入帳號、編輯店名與門市代碼、停用/啟用帳號。帳號建立後即可立即登入。</div>
        </div>
        <button class="btn btn-secondary" data-action="open-store-modal">新增分店帳號</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>角色</th>
              <th>帳號</th>
              <th>名稱</th>
              <th>門市代碼</th>
              <th>狀態</th>
              <th>建立時間</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${state.users.map((user) => `
              <tr>
                <td><span class="badge ${user.role === 'admin' ? 'badge--primary' : 'badge--secondary'}">${user.role === 'admin' ? '主帳號' : '分店帳號'}</span></td>
                <td><span class="code-pill">${escapeHtml(user.username)}</span></td>
                <td>${escapeHtml(user.displayName)}</td>
                <td>${escapeHtml(user.storeId || '—')}</td>
                <td><span class="badge ${user.active ? 'badge--secondary' : 'badge--danger'}">${user.active ? '啟用' : '停用'}</span></td>
                <td>${formatDate(user.createdAt)}</td>
                <td>
                  ${user.role === 'admin' ? '<span class="muted">固定主帳號</span>' : `
                    <div class="list-actions">
                      <button class="btn small" data-action="edit-store" data-id="${user.uid}">編輯</button>
                      <button class="btn small ${user.active ? '' : 'btn-secondary'}" data-action="toggle-store" data-id="${user.uid}">${user.active ? '停用' : '啟用'}</button>
                    </div>
                  `}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      ${storeAccounts.length ? '<div class="footer-note">提醒：為了符合 Firebase Auth 限制，分店帳號可在系統內建立、編輯店名與停用；若要重設密碼，可於 Firebase Console 的 Authentication 頁面操作。</div>' : ''}
    </section>
  `;
}

function renderReorderSection() {
  const rows = buildReorderRows();
  return `
    <section class="glass content-card">
      <div class="section-head">
        <div>
          <h2 class="title-md">建議叫貨量</h2>
          <div class="muted">公式：最新分店需求總和 + 安全庫存 - 目前庫存，最低不小於 0，並套用最小叫貨量。</div>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>SKU</th>
              <th>貨品</th>
              <th>目前庫存</th>
              <th>安全庫存</th>
              <th>分店需求</th>
              <th>建議叫貨</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((row) => `
              <tr>
                <td><span class="code-pill">${escapeHtml(row.sku)}</span></td>
                <td>
                  <strong>${escapeHtml(row.name)}</strong>
                  <div class="chips" style="margin-top:8px;">${Object.entries(row.storeDemands).map(([name, qty]) => `<span class="chip">${escapeHtml(name)}：${currency(qty)}</span>`).join('') || '<span class="muted">目前沒有分店需求</span>'}</div>
                </td>
                <td>${currency(row.currentStock)} ${escapeHtml(row.unit)}</td>
                <td>${currency(row.safetyStock)} ${escapeHtml(row.unit)}</td>
                <td>${currency(row.totalDemand)} ${escapeHtml(row.unit)}</td>
                <td><span class="badge ${row.suggestedOrder > 0 ? 'badge--warning' : ''}">${currency(row.suggestedOrder)} ${escapeHtml(row.unit)}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderSubmissionsSection() {
  return `
    <section class="glass content-card">
      <div class="section-head">
        <div>
          <h2 class="title-md">分店回報紀錄</h2>
          <div class="muted">保留完整歷史，叫貨計算採用各分店最新一筆。</div>
        </div>
      </div>
      <div class="stack">
        ${state.submissions.length === 0 ? '<div class="empty-box">目前沒有任何分店回報。</div>' : state.submissions.map((submission) => renderSubmissionCard(submission)).join('')}
      </div>
    </section>
  `;
}

function renderSubmissionCard(submission) {
  return `
    <article class="submission-card">
      <div class="section-head">
        <div>
          <strong>${escapeHtml(submission.storeName)}</strong>
          <div class="muted">${formatDate(submission.createdAt)} ｜ ${submission.lines.length} 項</div>
        </div>
        <span class="badge badge--primary">${escapeHtml(submission.storeId || 'STORE')}</span>
      </div>
      <div class="chips">
        ${submission.lines.map((line) => `<span class="chip">${escapeHtml(line.name)}：${currency(line.qty)} ${escapeHtml(line.unit)}</span>`).join('')}
      </div>
      ${submission.notes ? `<div class="notice-box" style="margin-top:12px;">備註：${escapeHtml(submission.notes)}</div>` : ''}
    </article>
  `;
}

function renderStore() {
  const latest = state.submissions[0];
  const lowStock = state.products.filter((p) => p.active && Number(p.currentStock) < Number(p.safetyStock));
  return baseScaffold(`
    <section class="hero">
      <article class="glass hero-card">
        <div class="brand">
          <div class="brand-mark">🏪</div>
          <div>
            <div class="title-lg">${escapeHtml(state.profile.displayName)}</div>
            <p class="muted">請依貨品清單填寫本次需求，提交後主帳號會即時看到最新需求與建議叫貨量。</p>
          </div>
        </div>
        <div class="badge-row" style="margin-top:18px;">
          <span class="badge badge--secondary">門市代碼：${escapeHtml(state.profile.storeId || state.profile.username)}</span>
          <span class="badge">登入帳號：${escapeHtml(state.profile.username)}</span>
          ${state.installPrompt ? '<button class="btn btn-ghost small" data-action="install-pwa">安裝 PWA</button>' : ''}
        </div>
      </article>
      <article class="glass hero-card">
        <div class="title-md">回報摘要</div>
        <div class="stack" style="margin-top:14px;">
          <div class="kpi-line"><span>貨品清單</span><strong>${currency(state.products.filter((p) => p.active).length)} 項</strong></div>
          <div class="kpi-line"><span>最近提交</span><strong>${latest ? formatDate(latest.createdAt) : '尚未提交'}</strong></div>
          <div class="kpi-line"><span>低庫存品項</span><strong>${currency(lowStock.length)} 項</strong></div>
        </div>
      </article>
    </section>

    <section class="stats-grid">
      <article class="glass metric primary"><div class="label">本次可填品項</div><div class="value">${currency(state.products.filter((p) => p.active).length)}</div><div class="hint">只顯示啟用貨品</div></article>
      <article class="glass metric secondary"><div class="label">歷史回報</div><div class="value">${currency(state.submissions.length)}</div><div class="hint">本分店提交次數</div></article>
      <article class="glass metric warning"><div class="label">低庫存提醒</div><div class="value">${currency(lowStock.length)}</div><div class="hint">主帳號設定的安全庫存</div></article>
      <article class="glass metric danger"><div class="label">最近提交</div><div class="value" style="font-size:20px;">${latest ? formatDate(latest.createdAt).slice(0, 10) : '—'}</div><div class="hint">提交時間</div></article>
    </section>

    <section class="grid-two">
      <article class="glass content-card">
        <div class="section-head">
          <div>
            <h2 class="title-md">本次需求回報</h2>
            <div class="muted">每次提交會保留歷史，但主控台只採用你最後一筆資料作為叫貨計算基準。</div>
          </div>
          <div class="quick-actions">
            <button class="btn" data-action="fill-demo-demand">套用示範數量</button>
            <button class="btn btn-ghost" data-action="logout">登出</button>
          </div>
        </div>
        <form id="submission-form" class="stack">
          <div class="qty-grid">
            ${state.products.filter((p) => p.active).map((product) => `
              <div class="qty-item ${Number(product.currentStock) < Number(product.safetyStock) ? 'low' : ''}">
                <div>
                  <strong>${escapeHtml(product.name)}</strong>
                  <div class="muted">SKU：${escapeHtml(product.sku)} ｜ 庫存 ${currency(product.currentStock)} ${escapeHtml(product.unit)} ｜ 安全庫存 ${currency(product.safetyStock)}</div>
                </div>
                <div class="field">
                  <label>本次需求 (${escapeHtml(product.unit)})</label>
                  <input name="qty:${product.id}" type="number" min="0" step="1" placeholder="0" />
                </div>
              </div>
            `).join('')}
          </div>
          <div class="field">
            <label>備註</label>
            <textarea name="notes" placeholder="例如：週末活動預估增加用量、指定供應商批次、臨時缺貨說明"></textarea>
          </div>
          <button class="btn btn-primary" type="submit">送出本次需求</button>
        </form>
      </article>
      <article class="glass content-card">
        <div class="section-head">
          <div>
            <h2 class="title-md">我的歷史回報</h2>
            <div class="muted">顯示本分店近期待回報資料。</div>
          </div>
        </div>
        <div class="stack">
          ${state.submissions.length === 0 ? '<div class="empty-box">尚未提交任何需求。</div>' : state.submissions.map((item) => renderSubmissionCard(item)).join('')}
        </div>
      </article>
    </section>
  `);
}

function productModal(item) {
  const editing = Boolean(item);
  return `
    <div class="modal-head">
      <div>
        <h3 class="title-md">${editing ? '編輯貨品' : '新增貨品'}</h3>
        <div class="muted">完整管理 SKU、供應商、安全庫存與最小叫貨量。</div>
      </div>
      <button class="btn btn-ghost small" data-action="close-modal">關閉</button>
    </div>
    <form id="product-form" class="stack" style="margin-top:18px;">
      <input type="hidden" name="id" value="${editing ? item.id : ''}" />
      <div class="form-grid three">
        <div class="field"><label>SKU</label><input name="sku" required value="${editing ? escapeHtml(item.sku) : ''}" /></div>
        <div class="field"><label>貨品名稱</label><input name="name" required value="${editing ? escapeHtml(item.name) : ''}" /></div>
        <div class="field"><label>類別</label><input name="category" value="${editing ? escapeHtml(item.category || '') : ''}" /></div>
      </div>
      <div class="form-grid three">
        <div class="field"><label>供應商</label><input name="supplier" value="${editing ? escapeHtml(item.supplier || '') : ''}" /></div>
        <div class="field"><label>單位</label><input name="unit" required value="${editing ? escapeHtml(item.unit || '') : ''}" placeholder="例如 公斤 / 公升 / 個" /></div>
        <div class="field"><label>備貨天數</label><input name="leadTimeDays" type="number" min="0" step="1" value="${editing ? Number(item.leadTimeDays || 0) : 3}" /></div>
      </div>
      <div class="form-grid three">
        <div class="field"><label>目前庫存</label><input name="currentStock" type="number" min="0" step="1" value="${editing ? Number(item.currentStock || 0) : 0}" /></div>
        <div class="field"><label>安全庫存</label><input name="safetyStock" type="number" min="0" step="1" value="${editing ? Number(item.safetyStock || 0) : 0}" /></div>
        <div class="field"><label>最小叫貨量</label><input name="minOrderQty" type="number" min="0" step="1" value="${editing ? Number(item.minOrderQty || 0) : 0}" /></div>
      </div>
      <div class="field">
        <label>狀態</label>
        <select name="active">
          <option value="true" ${editing && item.active === false ? '' : 'selected'}>啟用</option>
          <option value="false" ${editing && item.active === false ? 'selected' : ''}>停用</option>
        </select>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
        <button class="btn btn-primary" type="submit">${editing ? '儲存變更' : '建立貨品'}</button>
      </div>
    </form>
  `;
}

function stockModal(item) {
  return `
    <div class="modal-head">
      <div>
        <h3 class="title-md">更新庫存</h3>
        <div class="muted">${escapeHtml(item.name)} ｜ ${escapeHtml(item.sku)}</div>
      </div>
      <button class="btn btn-ghost small" data-action="close-modal">關閉</button>
    </div>
    <form id="stock-form" class="stack" style="margin-top:18px;">
      <input type="hidden" name="id" value="${item.id}" />
      <div class="field">
        <label>目前庫存 (${escapeHtml(item.unit)})</label>
        <input name="currentStock" type="number" min="0" step="1" required value="${Number(item.currentStock || 0)}" />
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
        <button class="btn btn-primary" type="submit">更新庫存</button>
      </div>
    </form>
  `;
}

function storeModal(item) {
  const editing = Boolean(item);
  return `
    <div class="modal-head">
      <div>
        <h3 class="title-md">${editing ? '編輯分店帳號' : '新增分店帳號'}</h3>
        <div class="muted">建立後可立即使用帳號密碼登入。若需永久刪除 Auth 帳號，可在 Firebase Console 處理。</div>
      </div>
      <button class="btn btn-ghost small" data-action="close-modal">關閉</button>
    </div>
    <form id="store-form" class="stack" style="margin-top:18px;">
      <input type="hidden" name="uid" value="${editing ? item.uid : ''}" />
      <div class="form-grid">
        <div class="field"><label>帳號</label><input name="username" ${editing ? 'readonly' : 'required'} value="${editing ? escapeHtml(item.username) : ''}" placeholder="例如 taipei01" /></div>
        ${editing ? '<div class="info-box"><strong>密碼管理</strong><div class="muted" style="margin-top:8px;">若需重設此分店密碼，請到 Firebase Console → Authentication 進行。</div></div>' : '<div class="field"><label>密碼</label><input name="password" type="password" required placeholder="至少 6 碼" /></div>'}
      </div>
      <div class="form-grid">
        <div class="field"><label>顯示名稱</label><input name="displayName" required value="${editing ? escapeHtml(item.displayName) : ''}" placeholder="例如 台北信義店" /></div>
        <div class="field"><label>門市代碼</label><input name="storeId" required value="${editing ? escapeHtml(item.storeId || '') : ''}" placeholder="例如 TPE-XY" /></div>
      </div>
      <div class="field">
        <label>狀態</label>
        <select name="active">
          <option value="true" ${editing && item.active === false ? '' : 'selected'}>啟用</option>
          <option value="false" ${editing && item.active === false ? 'selected' : ''}>停用</option>
        </select>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
        <button class="btn btn-secondary" type="submit">${editing ? '儲存帳號設定' : '建立分店帳號'}</button>
      </div>
    </form>
  `;
}

function rulesModal() {
  return `
    <div class="modal-head">
      <div>
        <h3 class="title-md">Firebase Rules / Indexes</h3>
        <div class="muted">專案已內建 firestore.rules 與 firestore.indexes.json，請依 README 操作到 Firebase Console 套用。</div>
      </div>
      <button class="btn btn-ghost small" data-action="close-modal">關閉</button>
    </div>
    <div class="stack" style="margin-top:18px;">
      <div class="notice-box">位置：<span class="code-pill">/firestore.rules</span> 與 <span class="code-pill">/firestore.indexes.json</span></div>
      <div class="notice-box">作用：限制主帳號 / 分店權限、保護提交資料、支援分店歷史查詢。</div>
      <div class="modal-actions" style="margin-top:0;justify-content:flex-start;">
        <button class="btn btn-primary" data-action="copy-rules-path">複製檔名提示</button>
      </div>
    </div>
  `;
}

function buildReorderRows() {
  const latest = getLatestSubmissionsByStore();
  return state.products
    .filter((item) => item.active)
    .map((product) => {
      const storeDemands = {};
      let totalDemand = 0;
      latest.forEach((submission) => {
        submission.lines.forEach((line) => {
          if (line.productId === product.id) {
            storeDemands[submission.storeName] = Number(line.qty || 0);
            totalDemand += Number(line.qty || 0);
          }
        });
      });

      let suggestedOrder = Math.max(totalDemand + Number(product.safetyStock || 0) - Number(product.currentStock || 0), 0);
      if (suggestedOrder > 0 && Number(product.minOrderQty || 0) > suggestedOrder) {
        suggestedOrder = Number(product.minOrderQty || 0);
      }

      return {
        ...product,
        storeDemands,
        totalDemand,
        suggestedOrder
      };
    })
    .sort((a, b) => b.suggestedOrder - a.suggestedOrder);
}

function getLatestSubmissionsByStore() {
  const map = new Map();
  state.submissions.forEach((submission) => {
    if (!map.has(submission.storeUid)) {
      map.set(submission.storeUid, submission);
    }
  });
  return map;
}

async function ensureDefaultAdminProfile(user) {
  const userRef = doc(db, 'users', user.uid);
  const snapshot = await getDoc(userRef);
  if (!snapshot.exists()) {
    await setDoc(userRef, {
      uid: user.uid,
      username: DEFAULT_ADMIN.username,
      email: usernameToEmail(DEFAULT_ADMIN.username),
      displayName: DEFAULT_ADMIN.displayName,
      role: 'admin',
      storeId: DEFAULT_ADMIN.storeId,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  }

  const settingsRef = doc(db, 'settings', 'app');
  const settingsSnap = await getDoc(settingsRef);
  if (!settingsSnap.exists()) {
    await setDoc(settingsRef, {
      initializedAt: serverTimestamp(),
      appName: 'StockFlow Pro',
      version: '1.0.0'
    });

    for (const item of seedProducts) {
      await addDoc(collection(db, 'products'), {
        ...item,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  }
}

async function bootstrapDefaultAdmin() {
  try {
    await createAuthAccount({
      apiKey: firebaseConfig.apiKey,
      username: DEFAULT_ADMIN.username,
      password: DEFAULT_ADMIN.password
    });
  } catch (error) {
    if (!String(error.message).includes('EMAIL_EXISTS')) throw error;
  }
  await signInWithEmailAndPassword(auth, usernameToEmail(DEFAULT_ADMIN.username), DEFAULT_ADMIN.password);
}

async function loadProfileForCurrentUser(user) {
  const profileRef = doc(db, 'users', user.uid);
  const snap = await getDoc(profileRef);

  if (!snap.exists() && user.email === usernameToEmail(DEFAULT_ADMIN.username)) {
    await ensureDefaultAdminProfile(user);
  }

  const fresh = await getDoc(profileRef);
  if (!fresh.exists()) {
    await signOut(auth);
    throw new Error('找不到帳號設定檔，請先由主帳號建立此門市帳號。');
  }

  const profile = normalizeUser({ id: fresh.id, ...fresh.data() });
  if (!profile.active) {
    await signOut(auth);
    throw new Error('此帳號已停用，請聯絡主控台。');
  }

  state.profile = profile;
}

function subscribeData() {
  clearSubscriptions();

  const productQuery = query(collection(db, 'products'), orderBy('createdAt', 'asc'));
  state.unsubscribers.push(onSnapshot(productQuery, (snapshot) => {
    state.products = snapshot.docs.map((docSnap) => normalizeProduct({ id: docSnap.id, ...docSnap.data() }));
    render();
  }));

  if (state.profile.role === 'admin') {
    const usersQuery = query(collection(db, 'users'), orderBy('createdAt', 'asc'));
    state.unsubscribers.push(onSnapshot(usersQuery, (snapshot) => {
      state.users = snapshot.docs.map((docSnap) => normalizeUser({ id: docSnap.id, ...docSnap.data() }));
      render();
    }));

    const submissionsQuery = query(collection(db, 'submissions'), orderBy('createdAt', 'desc'));
    state.unsubscribers.push(onSnapshot(submissionsQuery, (snapshot) => {
      state.submissions = snapshot.docs.map((docSnap) => normalizeSubmission({ id: docSnap.id, ...docSnap.data() }));
      render();
    }));
  } else {
    const mySubmissionsQuery = query(
      collection(db, 'submissions'),
      where('storeUid', '==', state.profile.uid),
      orderBy('createdAt', 'desc')
    );
    state.unsubscribers.push(onSnapshot(mySubmissionsQuery, (snapshot) => {
      state.submissions = snapshot.docs.map((docSnap) => normalizeSubmission({ id: docSnap.id, ...docSnap.data() }));
      render();
    }));
  }
}

function normalizeUser(data) {
  return {
    uid: data.uid || data.id,
    username: data.username || '',
    email: data.email || '',
    displayName: data.displayName || '',
    role: data.role || 'store',
    storeId: data.storeId || '',
    active: data.active !== false,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null
  };
}

function normalizeProduct(data) {
  return {
    id: data.id,
    sku: data.sku || '',
    name: data.name || '',
    category: data.category || '',
    supplier: data.supplier || '',
    unit: data.unit || '',
    currentStock: Number(data.currentStock || 0),
    safetyStock: Number(data.safetyStock || 0),
    minOrderQty: Number(data.minOrderQty || 0),
    leadTimeDays: Number(data.leadTimeDays || 0),
    active: data.active !== false,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null
  };
}

function normalizeSubmission(data) {
  return {
    id: data.id,
    storeUid: data.storeUid || '',
    storeId: data.storeId || '',
    storeName: data.storeName || '',
    notes: data.notes || '',
    lines: Array.isArray(data.lines) ? data.lines.map((line) => ({
      productId: line.productId,
      sku: line.sku,
      name: line.name,
      unit: line.unit,
      qty: Number(line.qty || 0)
    })) : [],
    createdAt: data.createdAt || null
  };
}

function formDataJson(form) {
  return Object.fromEntries(new FormData(form).entries());
}

async function handleLogin(form) {
  const { username, password } = formDataJson(form);
  try {
    await loginWithUsername(auth, username, password);
  } catch (error) {
    const code = String(error?.message || '');
    if ((username === DEFAULT_ADMIN.username) && (password === DEFAULT_ADMIN.password)) {
      try {
        await bootstrapDefaultAdmin();
        toast('已自動建立預設主帳號與系統資料。');
        return;
      } catch (bootstrapError) {
        toast(`初始化主帳號失敗：${bootstrapError.message}`, 'error');
        return;
      }
    }
    const readable = code.includes('invalid-credential') || code.includes('INVALID_LOGIN_CREDENTIALS')
      ? '帳號或密碼錯誤'
      : code.includes('too-many-requests')
        ? '登入次數過多，請稍後再試'
        : '登入失敗，請確認帳號是否已由主控台建立';
    toast(readable, 'error');
  }
}

async function saveProduct(form) {
  const data = formDataJson(form);
  const payload = {
    sku: data.sku.trim().toUpperCase(),
    name: data.name.trim(),
    category: data.category.trim(),
    supplier: data.supplier.trim(),
    unit: data.unit.trim(),
    currentStock: Number(data.currentStock || 0),
    safetyStock: Number(data.safetyStock || 0),
    minOrderQty: Number(data.minOrderQty || 0),
    leadTimeDays: Number(data.leadTimeDays || 0),
    active: data.active === 'true',
    updatedAt: serverTimestamp()
  };

  if (!payload.sku || !payload.name || !payload.unit) {
    toast('SKU、貨品名稱與單位為必填。', 'warning');
    return;
  }

  if (data.id) {
    await updateDoc(doc(db, 'products', data.id), payload);
    toast('貨品已更新。');
  } else {
    await addDoc(collection(db, 'products'), { ...payload, createdAt: serverTimestamp() });
    toast('貨品已建立。');
  }
  closeModal();
}

async function saveStock(form) {
  const data = formDataJson(form);
  await updateDoc(doc(db, 'products', data.id), {
    currentStock: Number(data.currentStock || 0),
    updatedAt: serverTimestamp()
  });
  toast('庫存已更新。');
  closeModal();
}

async function saveStoreAccount(form) {
  const data = formDataJson(form);
  const payload = {
    displayName: data.displayName.trim(),
    storeId: data.storeId.trim(),
    active: data.active === 'true',
    updatedAt: serverTimestamp()
  };

  if (!payload.displayName || !payload.storeId) {
    toast('請填寫完整的分店名稱與門市代碼。', 'warning');
    return;
  }

  if (data.uid) {
    await updateDoc(doc(db, 'users', data.uid), payload);
    toast('分店帳號已更新。');
  } else {
    const username = slugify(data.username);
    const password = data.password;
    if (!username || !password || password.length < 6) {
      toast('新增分店帳號時，帳號不得為空且密碼至少 6 碼。', 'warning');
      return;
    }

    const created = await createAuthAccount({
      apiKey: firebaseConfig.apiKey,
      username,
      password
    });

    await setDoc(doc(db, 'users', created.localId), {
      uid: created.localId,
      username,
      email: created.email,
      displayName: payload.displayName,
      role: 'store',
      storeId: payload.storeId,
      active: payload.active,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    toast(`分店帳號 ${username} 已建立。`);
  }
  closeModal();
}

async function submitDemand(form) {
  const formData = new FormData(form);
  const notes = String(formData.get('notes') || '').trim();
  const lines = state.products
    .filter((product) => product.active)
    .map((product) => {
      const qty = Number(formData.get(`qty:${product.id}`) || 0);
      if (!qty) return null;
      return {
        productId: product.id,
        sku: product.sku,
        name: product.name,
        unit: product.unit,
        qty
      };
    })
    .filter(Boolean);

  if (!lines.length) {
    toast('請至少填寫一項需求數量。', 'warning');
    return;
  }

  await addDoc(collection(db, 'submissions'), {
    storeUid: state.profile.uid,
    storeId: state.profile.storeId,
    storeName: state.profile.displayName,
    notes,
    lines,
    createdAt: serverTimestamp()
  });

  form.reset();
  toast('需求已成功提交給主控台。');
}

function exportCurrentState() {
  const latest = buildReorderRows();
  return JSON.stringify({
    exportedAt: new Date().toISOString(),
    profile: state.profile,
    products: state.products,
    users: state.users,
    submissions: state.submissions,
    reorder: latest
  }, null, 2);
}

function bindGlobalEvents() {
  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    event.preventDefault();
    try {
      if (form.id === 'login-form') await handleLogin(form);
      if (form.id === 'product-form') await saveProduct(form);
      if (form.id === 'stock-form') await saveStock(form);
      if (form.id === 'store-form') await saveStoreAccount(form);
      if (form.id === 'submission-form') await submitDemand(form);
    } catch (error) {
      toast(error.message || '操作失敗，請稍後再試。', 'error');
    }
  });

  document.addEventListener('click', async (event) => {
    const trigger = event.target.closest('[data-action]');
    if (!trigger) return;

    const { action, id, tab } = trigger.dataset;

    try {
      if (action === 'close-modal') closeModal();
      if (action === 'switch-tab') {
        state.activeTab = tab;
        render();
      }
      if (action === 'logout') {
        await logout(auth);
        toast('已登出。');
      }
      if (action === 'install-pwa' && state.installPrompt) {
        await state.installPrompt.prompt();
        state.installPrompt = null;
        render();
      }
      if (action === 'open-product-modal') openModal('product');
      if (action === 'edit-product') openModal('product', { item: state.products.find((item) => item.id === id) });
      if (action === 'stock-product') openModal('stock', { item: state.products.find((item) => item.id === id) });
      if (action === 'delete-product') {
        const product = state.products.find((item) => item.id === id);
        if (product && confirm(`確定要刪除「${product.name}」嗎？`)) {
          await deleteDoc(doc(db, 'products', id));
          toast('貨品已刪除。');
        }
      }
      if (action === 'open-store-modal') openModal('store');
      if (action === 'edit-store') openModal('store', { item: state.users.find((item) => item.uid === id) });
      if (action === 'toggle-store') {
        const user = state.users.find((item) => item.uid === id);
        if (user) {
          await updateDoc(doc(db, 'users', user.uid), {
            active: !user.active,
            updatedAt: serverTimestamp()
          });
          toast(`已${user.active ? '停用' : '啟用'} ${user.displayName}。`);
        }
      }
      if (action === 'fill-demo-demand') {
        document.querySelectorAll('#submission-form input[type="number"]').forEach((input, index) => {
          input.value = String((index % 4 + 1) * 2);
        });
        toast('已套用示範數量，可直接送出測試。');
      }
      if (action === 'copy-json') {
        await navigator.clipboard.writeText(exportCurrentState());
        toast('系統資料已複製為 JSON。');
      }
      if (action === 'open-rules-modal') openModal('rules');
      if (action === 'copy-rules-path') {
        await navigator.clipboard.writeText('firestore.rules\nfirestore.indexes.json');
        toast('已複製 Firestore Rules 檔名提示。');
      }
    } catch (error) {
      toast(error.message || '操作失敗。', 'error');
    }
  });
}

async function initializeAuthFlow() {
  onAuthStateChanged(auth, async (user) => {
    clearSubscriptions();
    state.currentUser = user;
    state.profile = null;
    state.users = [];
    state.products = [];
    state.submissions = [];

    if (!user) {
      state.authReady = true;
      render();
      return;
    }

    try {
      await loadProfileForCurrentUser(user);
      subscribeData();
    } catch (error) {
      toast(error.message || '載入帳號設定失敗。', 'error');
    } finally {
      state.authReady = true;
      render();
    }
  });
}

bindGlobalEvents();
registerPwa();
render();

if (hasFirebaseConfig) {
  initializeAuthFlow();
} else {
  state.authReady = true;
  render();
}
