// フィードバックレポート出力（印刷 → PDF保存でそのままLINE送付できる）
// これまで手作業で作っていた「注釈入り静止画＋文面」のPDFをデジタル化するもの

const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function openReportWindow({ studentName, categoryLabel, draft, images }) {
  const w = window.open("", "_blank");
  if (!w) {
    alert("ポップアップがブロックされました。ブラウザの設定でこのサイトのポップアップを許可してください。");
    return;
  }
  const date = new Date().toLocaleDateString("ja-JP", { year: "numeric", month: "long", day: "numeric" });
  const imgs = (images || []).map(src =>
    `<figure class="shot"><img src="${src}" alt="分析フレーム" /></figure>`
  ).join("");

  w.document.write(`<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<title>フィードバックレポート${studentName ? " - " + esc(studentName) : ""}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif; color: #222; background: #fff; padding: 40px 48px; line-height: 1.9; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #0066cc; padding-bottom: 10px; margin-bottom: 6px; }
  .brand { font-size: 12px; font-weight: 700; letter-spacing: 2px; color: #0066cc; }
  .date { font-size: 11px; color: #888; }
  h1 { font-size: 20px; margin: 14px 0 2px; }
  .cat { display: inline-block; background: #0066cc; color: #fff; font-size: 11px; font-weight: 700; padding: 2px 10px; border-radius: 3px; margin-bottom: 16px; }
  .body-text { font-size: 13.5px; white-space: pre-wrap; margin-bottom: 24px; }
  .shots { display: flex; flex-wrap: wrap; gap: 10px; }
  .shot { flex: 1 1 45%; max-width: 48%; }
  .shot img { width: 100%; border-radius: 4px; border: 1px solid #ddd; }
  .foot { margin-top: 28px; border-top: 1px solid #ddd; padding-top: 8px; font-size: 10px; color: #999; text-align: center; }
  .printbar { position: fixed; top: 12px; right: 12px; }
  .printbar button { background: #0066cc; color: #fff; border: none; border-radius: 6px; padding: 10px 18px; font-size: 13px; font-weight: 700; cursor: pointer; box-shadow: 0 2px 10px rgba(0,0,0,.2); }
  @media print { .printbar { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="printbar"><button onclick="window.print()">🖨 印刷 / PDF保存</button></div>
  <div class="head">
    <div class="brand">⚾ WISE BASEBALL ACADEMY</div>
    <div class="date">${esc(date)}</div>
  </div>
  <h1>${studentName ? esc(studentName) + " さん" : "フィードバックレポート"}</h1>
  <div class="cat">${esc(categoryLabel || "")}</div>
  <div class="body-text">${esc(draft)}</div>
  <div class="shots">${imgs}</div>
  <div class="foot">WISE Baseball Academy — Coaching Analyzer</div>
</body>
</html>`);
  w.document.close();
}
