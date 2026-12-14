import { useState, useEffect, useCallback, useRef } from "react";
import CoachAnalyzer from "./CoachAnalyzer";
import Queue from "./screens/Queue";
import Karte from "./screens/Karte";
import Wizard from "./screens/Wizard";
import { checkHealth, cloudStore, localStore, setPin, getPin, PinError } from "./lib/cloud";
import { COLORS } from "./lib/brand";

const TABS = [
  { id: "wizard", label: "カルテ作成" },
  { id: "queue", label: "対応キュー" },
  { id: "karte", label: "選手カルテ" },
  { id: "studio", label: "分析スタジオ" },
];

export default function App() {
  const [tab, setTab] = useState("wizard");
  const [mode, setMode] = useState("checking"); // checking | cloud | local
  const [pinNeeded, setPinNeeded] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [students, setStudents] = useState([]);
  const [queue, setQueue] = useState([]);
  const [stats, setStats] = useState(null);
  const [active, setActive] = useState(null); // {studentId, name, entryId?, category?}
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);

  const store = mode === "cloud" ? cloudStore : localStore;

  const showToast = (m) => {
    setToast(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 4000);
  };

  const onError = useCallback((e) => {
    if (e instanceof PinError) { setPinNeeded(true); return; }
    console.error(e);
    showToast(`⚠ 保存に失敗しました：${e.message || e}`);
  }, []);

  const refresh = useCallback(async (s = store) => {
    try {
      const [st, qs] = await Promise.all([s.listStudents(), s.getQueue()]);
      setStudents(st);
      setQueue(qs.queue);
      setStats(qs.stats);
    } catch (e) {
      if (e instanceof PinError) setPinNeeded(true);
      else console.error(e);
    }
  }, [store]);

  // 起動時：クラウド接続を確認
  useEffect(() => {
    (async () => {
      const h = await checkHealth();
      const m = h.db ? "cloud" : "local";
      setMode(m);
      await refresh(m === "cloud" ? cloudStore : localStore);
    })();
  }, []); // eslint-disable-line

  // バックアップのインポート直後、再読み込みなしでカルテ・キューへ反映
  useEffect(() => {
    const onImported = () => { refresh(); showToast("✓ 取り込んだデータをカルテ・キューに反映しました"); };
    window.addEventListener("wise-data-imported", onImported);
    return () => window.removeEventListener("wise-data-imported", onImported);
  }, [refresh]);

  const submitPin = async () => {
    setPin(pinInput.trim());
    setPinNeeded(false);
    setPinInput("");
    await refresh();
  };

  // キュー/カルテ → 分析スタジオへ（選手コンテキストを引き継ぐ）
  const startAnalysis = (entry) => {
    setActive({
      studentId: entry.studentId,
      name: entry.name,
      entryId: entry.kind === "video_in" ? entry.id : null,
      category: entry.category || null,
    });
    setTab("studio");
    showToast(`${entry.name} さんの分析を開始。動画ファイルを読み込んでください`);
  };

  // 返信を履歴に保存したとき：キュー完了＋カルテに記帳
  const onReplySaved = async (entry) => {
    if (!active?.studentId) return;
    try {
      if (active.entryId) await store.patchRecord({ id: active.entryId, status: "done" });
      await store.addRecord({
        studentId: active.studentId,
        kind: "reply",
        category: entry.category || active.category || "",
        status: "done",
        body: entry.text || "",
        tags: entry.tags || [],
      });
      await refresh();
      showToast(`✓ ${active.name} さんのカルテに記録しました`);
      setActive(a => a ? { ...a, entryId: null } : a);
    } catch (e) { onError(e); }
  };

  const openQueueCount = queue.filter(q => q.status === "open").length;

  return (
    <div style={A.root}>
      <header style={A.header}>
        <div style={A.brand}>
          <div style={A.brandMark}>W</div>
          <div>
            <div style={A.brandName}>WISE COACH STUDIO</div>
            <div style={A.brandSub}>WISE BASEBALL ACADEMY</div>
          </div>
        </div>
        <nav style={A.tabs}>
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              style={{ ...A.tab, ...(tab === t.id ? A.tabOn : {}) }}>
              {t.label}
              {t.id === "queue" && openQueueCount > 0 && <span style={A.badge}>{openQueueCount}</span>}
              {t.id === "studio" && active && <span style={A.activeName}>{active.name}</span>}
            </button>
          ))}
        </nav>
        <div style={A.modeChip}>
          {mode === "checking" ? "接続確認中..." : mode === "cloud" ? "☁ クラウド接続中" : "ローカル保存"}
        </div>
      </header>

      {pinNeeded && (
        <div style={A.pinBar}>
          <span style={{ fontSize: 12, fontWeight: 700 }}>共有PINを入力してください</span>
          <input type="password" value={pinInput} onChange={e => setPinInput(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") submitPin(); }}
            style={A.pinInput} autoFocus />
          <button onClick={submitPin} style={A.pinBtn}>接続</button>
        </div>
      )}

      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {tab === "wizard" && (
          <Wizard store={store} mode={mode} students={students}
            onRefresh={refresh} onError={onError} showToast={showToast} />
        )}
        {tab === "queue" && (
          <Queue store={store} mode={mode} students={students} queue={queue} stats={stats}
            onRefresh={refresh} onStartAnalysis={startAnalysis} onError={onError} />
        )}
        {tab === "karte" && (
          <Karte store={store} mode={mode} students={students}
            onRefreshStudents={refresh} onStartAnalysis={startAnalysis} onError={onError} />
        )}
        {/* スタジオは常にマウントしたまま表示切替（動画の読み込み状態を保持するため） */}
        <div style={{ flex: 1, display: tab === "studio" ? "flex" : "none", flexDirection: "column", overflow: "hidden" }}>
          <CoachAnalyzer embedded visible={tab === "studio"} activeStudentName={active?.name || ""} activeCategory={active?.category || ""} onReplySaved={onReplySaved} />
        </div>
      </div>

      {toast && <div style={A.toast}>{toast}</div>}
    </div>
  );
}

const A = {
  root: { height: "100vh", display: "flex", flexDirection: "column", background: COLORS.navy, fontFamily: "'Noto Sans JP', 'Hiragino Sans', sans-serif", color: COLORS.text },
  header: { display: "flex", alignItems: "center", gap: 20, background: COLORS.navyDeep, borderBottom: `3px solid ${COLORS.gold}`, padding: "0 16px", flexShrink: 0, flexWrap: "wrap" },
  brand: { display: "flex", alignItems: "center", gap: 10, padding: "10px 0" },
  brandMark: { width: 34, height: 34, background: COLORS.gold, color: COLORS.ink, fontFamily: "'Bebas Neue', sans-serif", fontSize: 22, display: "flex", alignItems: "center", justifyContent: "center", paddingTop: 2 },
  brandName: { fontFamily: "'Bebas Neue', sans-serif", fontSize: 21, letterSpacing: ".05em", lineHeight: 1, color: COLORS.text },
  brandSub: { fontSize: 8.5, color: COLORS.sub, letterSpacing: ".25em", marginTop: 2 },
  tabs: { display: "flex", alignSelf: "stretch", marginLeft: 6 },
  tab: { appearance: "none", background: "none", border: "none", borderBottomWidth: 3, borderBottomStyle: "solid", borderBottomColor: "transparent", marginBottom: -3, color: COLORS.sub, fontFamily: "inherit", fontSize: 13, fontWeight: 700, padding: "0 14px", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 },
  tabOn: { color: COLORS.text, borderBottomColor: COLORS.ink },
  badge: { fontFamily: "'Bebas Neue', sans-serif", fontSize: 13, background: COLORS.gold, color: COLORS.ink, minWidth: 18, height: 18, display: "inline-flex", alignItems: "center", justifyContent: "center", padding: "1px 4px 0" },
  activeName: { fontSize: 10, color: COLORS.goldText, fontWeight: 700 },
  modeChip: { marginLeft: "auto", fontSize: 10.5, color: COLORS.dim, fontWeight: 700, padding: "4px 0" },
  pinBar: { display: "flex", alignItems: "center", gap: 10, background: "#fff6e0", borderBottom: `1px solid ${COLORS.gold}`, padding: "8px 16px", color: COLORS.goldText },
  pinInput: { background: COLORS.navyDeep, border: `1px solid ${COLORS.gold}`, color: COLORS.text, padding: "6px 10px", fontSize: 13, width: 140, fontFamily: "inherit" },
  pinBtn: { background: COLORS.gold, border: "none", color: COLORS.ink, fontWeight: 700, padding: "7px 16px", cursor: "pointer", fontFamily: "inherit", fontSize: 12 },
  toast: { position: "fixed", bottom: 18, left: "50%", transform: "translateX(-50%)", background: COLORS.navyDeep, border: `1px solid ${COLORS.gold}`, color: COLORS.text, fontSize: 12.5, fontWeight: 700, padding: "10px 18px", borderRadius: 4, zIndex: 100, boxShadow: "0 6px 24px rgba(0,0,0,.5)", maxWidth: "90vw" },
};
