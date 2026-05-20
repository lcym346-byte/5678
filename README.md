# StockFlow Pro

純 **Web + PWA + Firebase + Capacitor** 的多店庫存叫貨系統，已包含：

- 主帳號 / 分店帳號管理
- 貨物清單管理
- 安全庫存與最小叫貨量
- 分店回報需求
- 依各分店最新回報自動計算建議叫貨量
- Firebase Auth + Firestore 權限控管
- Firestore Rules / Indexes
- GitHub Pages 部署 Web
- GitHub Actions 產出 Android APK

---

## 一次看懂要做什麼

你只要完成這幾件事：

1. 建立 Firebase 專案
2. 啟用 **Authentication / Firestore Database**
3. 套用本專案內的 **firestore.rules** 與 **firestore.indexes.json**
4. 把整包專案上傳到 GitHub
5. 設定 GitHub Secrets
6. 等 Actions 自動部署 Web 與產出 APK

> 首次登入主帳號請使用：`admin / admin123`  
> 若 Firebase 尚未有任何使用者，系統會在第一次登入時自動建立預設主帳號與預設貨品。

---

## GitHub Secrets 需要設定

在 GitHub Repository → **Settings → Secrets and variables → Actions** 新增以下 Secrets：

| Secret 名稱 | 內容 |
|---|---|
| `VITE_FIREBASE_API_KEY` | Firebase Web API Key |
| `VITE_FIREBASE_AUTH_DOMAIN` | 例如 `your-project.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | Firebase Project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | 例如 `your-project.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase App ID |

---

## Firebase 需要啟用的服務

### 1. Authentication
- Sign-in method：啟用 **Email/Password**

### 2. Firestore Database
- 建議地區：`asia-east1` 或離你最近的區域
- 建立後，把本專案根目錄的 `firestore.rules` 內容貼到 Firestore Rules
- 再把 `firestore.indexes.json` 依 Firebase Console 指示建立索引

---

## Web 與 APK 產出方式

### Web
推送到 `main` 後，`.github/workflows/deploy-web.yml` 會自動：
- 安裝依賴
- 以 GitHub Secrets 內的 Firebase 設定建置 Web
- 部署到 GitHub Pages

### Android APK
推送到 `main` 後，`.github/workflows/build-apk.yml` 會自動：
- 建置 Web 靜態檔
- 用 Capacitor 產生 Android 專案
- 編譯出 `app-debug.apk`
- 上傳到 Actions artifacts 供你下載

---

## 系統內建功能

### 主帳號
- 新增 / 編輯 / 刪除貨品
- 管理目前庫存、安全庫存、最小叫貨量
- 新增分店帳號
- 編輯分店名稱與門市代碼
- 啟用 / 停用分店帳號
- 查看各分店歷史回報
- 查看依最新回報計算的叫貨建議
- 匯出 JSON

### 分店帳號
- 查看貨品清單
- 填寫本次需求數量
- 附加備註
- 查看自己的歷史回報

---

## 本機開發

```bash
npm install
npm run dev
```

如需本機接 Firebase，請把 `.env.example` 複製為 `.env` 後填入設定。

---

## 目錄結構

```text
stockflow-web-pro/
├─ .github/workflows/
├─ public/
├─ src/
│  ├─ services/
│  └─ utils/
├─ firestore.rules
├─ firestore.indexes.json
├─ capacitor.config.ts
├─ vite.config.js
└─ package.json
```

---

## 注意事項

- 分店帳號可於系統內建立、編輯、停用。
- 因 Firebase Auth 前端限制，**重設密碼 / 永久刪除 Auth 使用者** 建議直接到 Firebase Console 的 Authentication 內操作。
- 系統叫貨計算只採用**各分店最後一筆回報**，避免重複累計。

---

## 部署資訊

- **GitHub Repository**: https://github.com/lcym346-byte/5678
- **Firebase Project**: webpos-1f626
- **建置工具**: Vite 7 + Node 20
- **部署日期**: 2026-05-20
