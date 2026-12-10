import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import ParentReport from "./screens/ParentReport";

// /r/トークン → 保護者向け成長カルテページ（コーチ用アプリは読み込まない）
const reportMatch = location.pathname.match(/^\/r\/([A-Za-z0-9_-]+)\/?$/);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {reportMatch ? <ParentReport token={reportMatch[1]} /> : <App />}
  </StrictMode>
);

// PWA: Service Worker（本番のみ登録）
if ("serviceWorker" in navigator && location.hostname !== "localhost") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => { /* 未対応環境では無視 */ });
  });
}
