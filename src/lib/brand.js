// WISEブランド共通スタイル（ネイビー #001f3f × ゴールド #ffc107）
export const COLORS = {
  // 白背景テーマ（2026-12 文字の読みやすさ優先）
  navyDeep: "#f6f8fb",   // カード・入力欄の背景
  navy: "#ffffff",       // 画面の背景
  panel: "#eef2f7",
  panel2: "#e6ecf3",
  line: "#c9d3e0",
  lineSoft: "#e1e7ef",
  gold: "#ffc107",       // 塗り（ボタン・バッジ・進捗バー）用
  goldText: "#8a6100",   // 白背景の上の文字用（金色の文字は読みにくいため濃いめ）
  goldDim: "#c99a00",
  ink: "#001f3f",        // 金色の上の文字・濃いボタン
  text: "#14233a",
  sub: "#4a5d78",
  dim: "#6b7d96",
  ok: "#1e8a4c",
  red: "#d32f2f",
  info: "#0277bd",
};

export const B = {
  screen: { flex: 1, overflowY: "auto", padding: "26px 22px 60px", background: COLORS.navy },
  inner: { maxWidth: 1060, margin: "0 auto" },
  pageHead: { display: "flex", alignItems: "baseline", gap: 14, marginBottom: 4 },
  h1: { fontSize: 17, fontWeight: 900, letterSpacing: ".04em", color: COLORS.text },
  hEn: { fontFamily: "'Bebas Neue', sans-serif", fontSize: 16, color: COLORS.goldText, letterSpacing: ".12em" },
  pageSub: { fontSize: 12, color: COLORS.sub, marginBottom: 20 },
  card: { background: COLORS.navyDeep, border: `1px solid ${COLORS.line}`, borderRadius: 4, padding: 16 },
  secCap: { display: "flex", alignItems: "baseline", gap: 10, borderBottom: `2px solid ${COLORS.gold}`, paddingBottom: 7, marginBottom: 2 },
  secTitle: { fontSize: 13, fontWeight: 900, letterSpacing: ".06em", color: COLORS.text },
  row: { display: "flex", alignItems: "center", gap: 14, padding: "14px 4px", borderBottom: `1px solid ${COLORS.lineSoft}`, flexWrap: "wrap" },
  uni: { fontFamily: "'Bebas Neue', sans-serif", fontSize: 22, width: 44, height: 44, border: `1.5px solid ${COLORS.line}`, color: COLORS.goldText, background: COLORS.navyDeep, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, paddingTop: 3 },
  name: { fontWeight: 900, fontSize: 14.5, color: COLORS.text },
  nameSub: { fontWeight: 500, fontSize: 11, color: COLORS.sub, marginLeft: 7 },
  meta: { fontSize: 11.5, color: COLORS.sub, marginTop: 2 },
  kind: { display: "inline-block", fontSize: 10.5, fontWeight: 700, color: COLORS.text, border: `1px solid ${COLORS.line}`, background: COLORS.navyDeep, padding: "1px 8px", marginRight: 8, verticalAlign: 1 },
  stateWait: { fontSize: 11, fontWeight: 900, letterSpacing: ".1em", padding: "5px 12px", background: COLORS.gold, color: COLORS.ink, flexShrink: 0 },
  stateDraft: { fontSize: 11, fontWeight: 900, letterSpacing: ".1em", padding: "4px 11px", border: `1.5px dashed ${COLORS.goldDim}`, color: COLORS.goldText, flexShrink: 0 },
  btn: { appearance: "none", fontFamily: "inherit", fontSize: 12.5, fontWeight: 700, letterSpacing: ".04em", cursor: "pointer", border: "none", background: COLORS.ink, color: "#fff", padding: "9px 16px" },
  btnGold: { appearance: "none", fontFamily: "inherit", fontSize: 12.5, fontWeight: 700, letterSpacing: ".04em", cursor: "pointer", border: "none", background: COLORS.gold, color: COLORS.ink, padding: "9px 16px" },
  btnLine: { appearance: "none", fontFamily: "inherit", fontSize: 12, fontWeight: 700, cursor: "pointer", background: "none", border: `1.5px solid ${COLORS.line}`, color: COLORS.text, padding: "7.5px 14px" },
  mini: { appearance: "none", fontFamily: "inherit", fontSize: 10.5, fontWeight: 700, cursor: "pointer", background: "none", border: `1px solid ${COLORS.line}`, color: COLORS.sub, padding: "3px 9px" },
  input: { width: "100%", boxSizing: "border-box", background: COLORS.panel, border: `1px solid ${COLORS.line}`, color: COLORS.text, padding: "8px 10px", fontSize: 12.5, fontFamily: "inherit", outline: "none", borderRadius: 3 },
  label: { display: "block", fontSize: 10.5, color: COLORS.dim, fontWeight: 700, margin: "10px 0 4px" },
  tag: { fontSize: 10.5, fontWeight: 700, color: COLORS.goldText, border: `1px solid ${COLORS.goldDim}`, padding: "2px 9px" },
  banner: { border: `1px solid ${COLORS.line}`, borderLeft: `4px solid ${COLORS.gold}`, background: COLORS.navyDeep, padding: "10px 14px", fontSize: 12, color: COLORS.sub, marginBottom: 16 },
  strip: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", border: `1px solid ${COLORS.line}`, background: COLORS.navyDeep, marginBottom: 24 },
  cell: { padding: "14px 16px 11px", borderRight: `1px solid ${COLORS.line}` },
  cellV: { fontFamily: "'Bebas Neue', sans-serif", fontSize: 44, lineHeight: 0.9, color: COLORS.text },
  cellL: { fontSize: 11, color: COLORS.sub, marginTop: 6 },
};
