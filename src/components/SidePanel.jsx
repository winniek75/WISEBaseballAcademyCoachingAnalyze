import { useState, useMemo, useRef } from "react";
import { analyzeVideo } from "../lib/pose";
import { evaluateRules, suggestDrills, buildDraft } from "../lib/rules";
import { ALL_TAGS, METRIC_DEFS, GOOD_POINT_PRESETS, OPENING_PRESETS, CLOSING_PRESETS, CATEGORIES, migrateRules } from "../lib/defaults";
import { exportAll, importAll } from "../lib/store";
import { saveVideo, getVideo, deleteVideo } from "../lib/videoStore";
import { openReportWindow } from "../lib/report";

const TABS = [
  { id: "ai", label: "🤖 AI分析" },
  { id: "drills", label: "📚 ドリル" },
  { id: "rules", label: "⚙ ルール" },
  { id: "history", label: "🕘 履歴" },
];

export default function SidePanel({
  videoRef, hasVideo,
  drills, setDrills,
  selectedDrillIds, setSelectedDrillIds,
  rules, setRules,
  history, setHistory,
  onClose, onLoadToAnalyzer, onShowMarker,
  reportImages, setReportImages,
}) {
  const [tab, setTab] = useState("ai");

  return (
    <div style={P.panel}>
      <div style={P.tabBar}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            style={{ ...P.tabBtn, ...(tab === t.id ? P.tabBtnActive : {}) }}>{t.label}</button>
        ))}
        <button onClick={onClose} style={{ ...P.tabBtn, marginLeft: "auto", flex: "0 0 auto", color: "#6e7681" }}>✕</button>
      </div>
      <div style={P.body}>
        {tab === "ai" && (
          <AiTab videoRef={videoRef} hasVideo={hasVideo} rules={rules}
            drills={drills} selectedDrillIds={selectedDrillIds} setSelectedDrillIds={setSelectedDrillIds}
            history={history} setHistory={setHistory}
            onShowMarker={onShowMarker}
            reportImages={reportImages} setReportImages={setReportImages} />
        )}
        {tab === "drills" && (
          <DrillsTab drills={drills} setDrills={setDrills}
            selectedDrillIds={selectedDrillIds} setSelectedDrillIds={setSelectedDrillIds}
            onLoadToAnalyzer={onLoadToAnalyzer} />
        )}
        {tab === "rules" && <RulesTab rules={rules} setRules={setRules} />}
        {tab === "history" && <HistoryTab history={history} setHistory={setHistory} />}
      </div>
    </div>
  );
}

/* ── AI分析タブ：計測 → ルール判定 → 下書き ─────────────── */
function AiTab({ videoRef, hasVideo, rules, drills, selectedDrillIds, setSelectedDrillIds, history, setHistory, onShowMarker, reportImages, setReportImages }) {
  const [studentName, setStudentName] = useState("");
  const [category, setCategory] = useState("batting"); // 動作タイプ：これで使うルールが切り替わる
  const [scanState, setScanState] = useState("idle"); // idle | scanning | done | error
  const [scanProgress, setScanProgress] = useState(0);
  const [scanError, setScanError] = useState("");
  const [metrics, setMetrics] = useState(null);
  const [markers, setMarkers] = useState(null);
  const [detectRate, setDetectRate] = useState(null);
  const [issues, setIssues] = useState([]);          // 判定された課題（採用チェック付き）
  const [goodPoints, setGoodPoints] = useState([]);
  const [opening, setOpening] = useState(OPENING_PRESETS[0]);
  const [closing, setClosing] = useState(CLOSING_PRESETS[0]);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);

  const categoryRules = useMemo(
    () => rules.filter(r => (r.category || "batting") === category),
    [rules, category]
  );
  const categoryLabel = CATEGORIES.find(c => c.id === category)?.label || "";

  const runScan = async () => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    setScanState("scanning"); setScanProgress(0); setScanError("");
    try {
      const res = await analyzeVideo(v, { samples: 24, onProgress: setScanProgress });
      if (!res.ok) {
        setScanState("error"); setScanError(res.reason); setMetrics(null); setMarkers(null);
        return;
      }
      setMetrics(res.metrics); setMarkers(res.markers); setDetectRate(res.detectRate);
      // 選択中の動作タイプのルールだけで評価する
      const triggered = evaluateRules(res.metrics, categoryRules).map(i => ({ ...i, use: true }));
      setIssues(triggered);
      // 推奨ドリルを自動で選択に追加（既存の選択は維持）
      const sug = suggestDrills(triggered, drills);
      setSelectedDrillIds(prev => Array.from(new Set([...prev, ...sug.map(d => d.id)])));
      setScanState("done");
    } catch (e) {
      console.error(e);
      setScanState("error");
      setScanError(`姿勢推定の読み込みに失敗しました：${e?.message || e}。通信環境を確認して再度お試しください。`);
    }
  };

  // 課題 → 対応するマーカー（膝角度は「腰高（>）」と「膝抜け（<）」で最悪の瞬間が逆になる）
  const markerFor = (issue) => {
    if (!markers) return null;
    if (issue.metric === "kneeMinDeg" && issue.op === ">") return markers.kneeMinDeg_high || null;
    return markers[issue.metric] || null;
  };

  const selectedDrills = useMemo(
    () => drills.filter(d => selectedDrillIds.includes(d.id)),
    [drills, selectedDrillIds]
  );

  const generateDraft = () => {
    setDraft(buildDraft({
      studentName, opening,
      goodPoints,
      issues: issues.filter(i => i.use),
      drills: selectedDrills,
      closing,
    }));
  };

  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* noop */ }
  };

  const saveToHistory = () => {
    if (!draft.trim()) return;
    const entry = {
      id: `h${Date.now()}`,
      date: new Date().toISOString(),
      studentName: studentName.trim() || "（名前なし）",
      category,
      tags: issues.filter(i => i.use).map(i => i.label),
      metrics,
      text: draft,
    };
    setHistory([entry, ...history].slice(0, 300));
  };

  const exportReport = () => {
    openReportWindow({ studentName, categoryLabel, draft, images: reportImages });
  };

  return (
    <div>
      <label style={P.label}>生徒名</label>
      <input value={studentName} onChange={e => setStudentName(e.target.value)}
        placeholder="例：太郎" style={P.input} />

      <label style={P.label}>動作タイプ（分析に使うルールが切り替わります）</label>
      <div style={{ display: "flex", gap: 5 }}>
        {CATEGORIES.map(c => (
          <button key={c.id} onClick={() => { setCategory(c.id); setIssues([]); setScanState("idle"); }}
            style={{ ...P.chip, flex: 1, textAlign: "center", padding: "7px 4px", ...(category === c.id ? P.chipOn : {}) }}>
            {c.icon} {c.label}
          </button>
        ))}
      </div>

      <button onClick={runScan} disabled={!hasVideo || scanState === "scanning"}
        style={{ ...P.primaryBtn, opacity: !hasVideo || scanState === "scanning" ? 0.5 : 1, width: "100%", marginTop: 10 }}>
        {scanState === "scanning" ? `解析中... ${scanProgress}%` : `🤖 ${categoryLabel}として自動計測`}
      </button>
      {!hasVideo && <div style={P.note}>※ 先に「分析」画面で動画を読み込んでください</div>}
      {scanState === "scanning" && (
        <div style={P.progressWrap}><div style={{ ...P.progressFill, width: `${scanProgress}%` }} /></div>
      )}
      {scanState === "error" && <div style={{ ...P.note, color: "#ff8a65" }}>⚠ {scanError}</div>}

      {metrics && (
        <div style={P.card}>
          <div style={P.cardTitle}>📐 計測結果 <span style={{ color: "#6e7681", fontWeight: 400 }}>（検出率 {detectRate}%）</span></div>
          {METRIC_DEFS.map(m => (
            <div key={m.key} style={P.metricRow}>
              <span style={{ color: "#8b949e" }}>{m.label}</span>
              <span style={{ color: "#e8eaf0", fontWeight: 700 }}>{metrics[m.key]}<span style={{ color: "#6e7681", fontWeight: 400, fontSize: 10 }}> {m.unit}</span></span>
            </div>
          ))}
          <div style={{ ...P.note, marginTop: 6 }}>※ 撮影角度により誤差が出ます。最終判断は必ずコーチの目で。</div>
        </div>
      )}

      {scanState === "done" && (
        <div style={P.card}>
          <div style={P.cardTitle}>🚩 検出された課題（{categoryLabel}・{issues.length}件）</div>
          {issues.length === 0 && <div style={P.note}>ルールに該当する課題はありませんでした👏 しきい値は「ルール」タブで調整できます。</div>}
          {issues.map((i, idx) => {
            const mk = markerFor(i);
            return (
              <div key={i.id} style={{ borderBottom: "1px solid #1c2128", padding: "5px 0" }}>
                <label style={{ ...P.checkRow, padding: 0 }}>
                  <input type="checkbox" checked={i.use}
                    onChange={() => setIssues(prev => prev.map((x, j) => j === idx ? { ...x, use: !x.use } : x))} />
                  <span>
                    <b style={{ color: "#ffea00" }}>{i.label}</b>
                    <span style={{ color: "#6e7681" }}>（実測 {i.value} / 基準 {i.op}{i.threshold}）</span><br />
                    <span style={{ color: "#8b949e" }}>{i.comment}</span>
                  </span>
                </label>
                {mk && (
                  <button onClick={() => onShowMarker?.(mk, i.label)}
                    style={{ ...P.miniBtn, color: "#ffea00", borderColor: "#ffea00", marginTop: 3, marginLeft: 22 }}
                    title="該当の瞬間へジャンプし、部位に丸を自動描画します">
                    📍 動画で確認（{mk.t.toFixed(1)}秒地点）
                  </button>
                )}
              </div>
            );
          })}
          <div style={{ ...P.note, marginTop: 6 }}>📍を押すと該当時刻へジャンプし、部位に丸とラベルが自動で入ります（描画は編集・削除可）。その画面を「📎 レポートへ」で添付できます。</div>
        </div>
      )}

      <div style={P.card}>
        <div style={P.cardTitle}>👍 良い点（タップで追加）</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
          {GOOD_POINT_PRESETS.map(g => {
            const on = goodPoints.includes(g);
            return (
              <button key={g} onClick={() => setGoodPoints(p => on ? p.filter(x => x !== g) : [...p, g])}
                style={{ ...P.chip, ...(on ? P.chipOn : {}) }}>{g}</button>
            );
          })}
        </div>
      </div>

      <div style={P.card}>
        <div style={P.cardTitle}>📋 メニュー（{selectedDrills.length}件選択中）</div>
        {selectedDrills.length === 0
          ? <div style={P.note}>「ドリル」タブから選択、または自動計測で推奨が入ります</div>
          : selectedDrills.map(d => (
            <div key={d.id} style={P.metricRow}>
              <span style={{ color: "#c9d1d9" }}>{d.name} {d.reps}</span>
              <button onClick={() => setSelectedDrillIds(prev => prev.filter(id => id !== d.id))}
                style={P.miniBtn}>外す</button>
            </div>
          ))}
      </div>

      <label style={P.label}>書き出し</label>
      <select value={opening} onChange={e => setOpening(e.target.value)} style={P.input}>
        {OPENING_PRESETS.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
      <label style={P.label}>結び</label>
      <select value={closing} onChange={e => setClosing(e.target.value)} style={P.input}>
        {CLOSING_PRESETS.map(c => <option key={c} value={c}>{c}</option>)}
      </select>

      <button onClick={generateDraft} style={{ ...P.primaryBtn, width: "100%", marginTop: 10 }}>
        ✍ 下書きを生成
      </button>

      <textarea value={draft} onChange={e => setDraft(e.target.value)}
        placeholder="ここに下書きが生成されます。自由に添削してください。"
        style={{ ...P.input, height: 220, marginTop: 8, lineHeight: 1.7, resize: "vertical" }} />

      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
        <button onClick={copyDraft} disabled={!draft.trim()}
          style={{ ...P.primaryBtn, flex: 1, opacity: draft.trim() ? 1 : 0.5 }}>
          {copied ? "✅ コピーしました" : "📋 コピー（LINEに貼付）"}
        </button>
        <button onClick={saveToHistory} disabled={!draft.trim()}
          style={{ ...P.btn, opacity: draft.trim() ? 1 : 0.5 }}>💾 履歴へ</button>
      </div>

      <div style={P.card}>
        <div style={P.cardTitle}>📄 レポート出力（添付画像 {reportImages.length}枚）</div>
        {reportImages.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 8 }}>
            {reportImages.map((src, i) => (
              <div key={i} style={{ position: "relative", width: 70 }}>
                <img src={src} alt={`添付${i + 1}`} style={{ width: "100%", borderRadius: 4, border: "1px solid #30363d", display: "block" }} />
                <button onClick={() => setReportImages(prev => prev.filter((_, j) => j !== i))}
                  style={{ position: "absolute", top: -6, right: -6, width: 18, height: 18, borderRadius: "50%", border: "none", background: "#ff4444", color: "#fff", fontSize: 10, cursor: "pointer", lineHeight: 1 }}>✕</button>
              </div>
            ))}
          </div>
        )}
        <div style={P.note}>動画に丸や矢印を描いた画面を、ヘッダーの「📎 レポートへ」で添付 → 文面と合わせて印刷用レポートに。これまで手作業で作っていたPDFがこの流れで完成します。</div>
        <button onClick={exportReport} disabled={!draft.trim() && reportImages.length === 0}
          style={{ ...P.primaryBtn, width: "100%", marginTop: 8, background: "linear-gradient(135deg,#40c4ff,#0091ea)", opacity: (draft.trim() || reportImages.length > 0) ? 1 : 0.5 }}>
          📄 レポートを開く（印刷 / PDF保存）
        </button>
      </div>
    </div>
  );
}

/* ── ドリルライブラリタブ ─────────────────────── */
const EMPTY_DRILL = { name: "", reps: "", tags: [], note: "", videoUrl: "", videoKey: "" };

function DrillsTab({ drills, setDrills, selectedDrillIds, setSelectedDrillIds, onLoadToAnalyzer }) {
  const [filterTag, setFilterTag] = useState("");
  const [editing, setEditing] = useState(null); // {id, isNew?, ...form}
  const [preview, setPreview] = useState(null); // {id, url}
  const importRef = useRef(null);
  const [importMsg, setImportMsg] = useState("");
  const [busyId, setBusyId] = useState(null);

  const shown = filterTag ? drills.filter(d => d.tags?.includes(filterTag)) : drills;

  const saveDrill = () => {
    if (!editing?.name?.trim()) return;
    if (editing.isNew) {
      const { isNew, ...d } = editing;
      setDrills(prev => [...prev, d]);
    } else {
      setDrills(prev => prev.map(d => d.id === editing.id ? { ...editing } : d));
    }
    setEditing(null);
  };

  const cancelEdit = async () => {
    // 新規作成を取りやめた場合、アップロード済み動画も掃除する
    if (editing?.isNew && editing.videoKey) await deleteVideo(editing.videoKey);
    setEditing(null);
  };

  const attachVideo = async (file) => {
    if (!editing || !file) return;
    setBusyId(editing.id);
    try {
      const key = `drill_${editing.id}`;
      await saveVideo(key, file);
      setEditing(e => ({ ...e, videoKey: key }));
    } catch (err) {
      console.error(err);
      alert("動画の保存に失敗しました。ブラウザの空き容量をご確認ください。");
    }
    setBusyId(null);
  };

  const detachVideo = async () => {
    if (!editing?.videoKey) return;
    await deleteVideo(editing.videoKey);
    setEditing(e => ({ ...e, videoKey: "" }));
  };

  const removeDrill = async (d) => {
    if (d.videoKey) await deleteVideo(d.videoKey);
    setDrills(prev => prev.filter(x => x.id !== d.id));
    setSelectedDrillIds(prev => prev.filter(id => id !== d.id));
    if (preview?.id === d.id) closePreview();
  };

  const closePreview = () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    setPreview(null);
  };

  const togglePreview = async (d) => {
    if (preview?.id === d.id) { closePreview(); return; }
    closePreview();
    setBusyId(d.id);
    const blob = await getVideo(d.videoKey);
    setBusyId(null);
    if (!blob) { alert("動画が見つかりません。編集から再アップロードしてください。"); return; }
    setPreview({ id: d.id, url: URL.createObjectURL(blob) });
  };

  const openInAnalyzer = async (d) => {
    setBusyId(d.id);
    const blob = await getVideo(d.videoKey);
    setBusyId(null);
    if (!blob) { alert("動画が見つかりません。編集から再アップロードしてください。"); return; }
    onLoadToAnalyzer?.(URL.createObjectURL(blob));
  };

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 10 }}>
        <button onClick={() => setFilterTag("")}
          style={{ ...P.chip, ...(filterTag === "" ? P.chipOn : {}) }}>すべて</button>
        {ALL_TAGS.map(t => (
          <button key={t} onClick={() => setFilterTag(t)}
            style={{ ...P.chip, ...(filterTag === t ? P.chipOn : {}) }}>{t}</button>
        ))}
      </div>

      {shown.map(d => {
        // 編集中のドリルはカードの位置でそのままフォームに切り替わる
        if (editing && !editing.isNew && editing.id === d.id) {
          return <DrillForm key={d.id} editing={editing} setEditing={setEditing}
            onSave={saveDrill} onCancel={cancelEdit}
            onAttachVideo={attachVideo} onDetachVideo={detachVideo} busy={busyId === d.id} />;
        }
        const on = selectedDrillIds.includes(d.id);
        return (
          <div key={d.id} style={{ ...P.card, marginTop: 8, borderColor: on ? "#00e676" : "#21262d" }}>
            <label style={{ ...P.checkRow, marginBottom: 4 }}>
              <input type="checkbox" checked={on}
                onChange={() => setSelectedDrillIds(prev => on ? prev.filter(id => id !== d.id) : [...prev, d.id])} />
              <b style={{ color: "#e8eaf0" }}>{d.name} <span style={{ color: "#00e676" }}>{d.reps}</span></b>
            </label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 4 }}>
              {(d.tags || []).map(t => <span key={t} style={P.tagBadge}>{t}</span>)}
              {d.videoKey && <span style={{ ...P.tagBadge, color: "#00e676", borderColor: "rgba(0,230,118,0.4)", background: "rgba(0,230,118,0.08)" }}>🎬 お手本動画あり</span>}
            </div>
            {d.note && <div style={{ fontSize: 11, color: "#8b949e", lineHeight: 1.6 }}>{d.note}</div>}
            {d.videoUrl && <div style={{ fontSize: 11, color: "#40c4ff", wordBreak: "break-all" }}>🔗 {d.videoUrl}</div>}
            {preview?.id === d.id && (
              <video src={preview.url} controls playsInline
                style={{ width: "100%", borderRadius: 6, marginTop: 6, background: "#000" }} />
            )}
            <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
              {d.videoKey && (
                <>
                  <button onClick={() => togglePreview(d)} style={{ ...P.miniBtn, color: "#00e676", borderColor: "#00e676" }}>
                    {busyId === d.id ? "..." : preview?.id === d.id ? "⏹ 閉じる" : "▶ お手本を再生"}
                  </button>
                  <button onClick={() => openInAnalyzer(d)} style={{ ...P.miniBtn, color: "#40c4ff", borderColor: "#40c4ff" }}>
                    🎬 分析画面で開く
                  </button>
                </>
              )}
              <button onClick={() => { closePreview(); setEditing({ ...EMPTY_DRILL, ...d }); }} style={P.miniBtn}>✎ 編集</button>
              <button onClick={() => removeDrill(d)} style={{ ...P.miniBtn, color: "#ff4444" }}>🗑 削除</button>
            </div>
          </div>
        );
      })}

      {editing?.isNew ? (
        <DrillForm editing={editing} setEditing={setEditing}
          onSave={saveDrill} onCancel={cancelEdit}
          onAttachVideo={attachVideo} onDetachVideo={detachVideo} busy={busyId === editing.id} />
      ) : !editing && (
        <button onClick={() => setEditing({ ...EMPTY_DRILL, id: `d${Date.now()}`, isNew: true })}
          style={{ ...P.primaryBtn, width: "100%", marginTop: 10 }}>
          ＋ ドリルを追加
        </button>
      )}

      <div style={{ ...P.card, marginTop: 12 }}>
        <div style={P.cardTitle}>💾 バックアップ（ドリル・ルール・履歴）</div>
        <div style={{ display: "flex", gap: 6 }}>
          <button onClick={exportAll} style={{ ...P.btn, flex: 1 }}>⬇ エクスポート</button>
          <button onClick={() => importRef.current?.click()} style={{ ...P.btn, flex: 1 }}>⬆ インポート</button>
        </div>
        {importMsg && <div style={{ ...P.note, marginTop: 4 }}>{importMsg}</div>}
        <input ref={importRef} type="file" accept="application/json" style={{ display: "none" }}
          onChange={e => {
            const f = e.target.files[0];
            if (f) importAll(f, ok => {
              setImportMsg(ok ? "✅ 読み込みました。ページを再読み込みすると反映されます。" : "⚠ ファイル形式が違います");
            });
            e.target.value = "";
          }} />
        <div style={{ ...P.note, marginTop: 4 }}>※ テキストデータはこの端末のブラウザ内に保存。お手本動画（🎬）は容量が大きいためエクスポート対象外です。動画の元ファイルは別途保管してください。</div>
      </div>
    </div>
  );
}

/* ドリル編集フォーム（カードの位置にインライン表示） */
function DrillForm({ editing, setEditing, onSave, onCancel, onAttachVideo, onDetachVideo, busy }) {
  const videoInputRef = useRef(null);
  return (
    <div style={{ ...P.card, marginTop: 8, borderColor: "#40c4ff" }}>
      <div style={P.cardTitle}>{editing.isNew ? "新しいドリル" : "✎ ドリルを編集"}</div>
      <label style={P.label}>ドリル名 *</label>
      <input value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} style={P.input} autoFocus />
      <label style={P.label}>回数（例：×20 / 30秒×3）</label>
      <input value={editing.reps} onChange={e => setEditing({ ...editing, reps: e.target.value })} style={P.input} />
      <label style={P.label}>タグ</label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
        {ALL_TAGS.map(t => {
          const on = editing.tags.includes(t);
          return <button key={t} onClick={() => setEditing({ ...editing, tags: on ? editing.tags.filter(x => x !== t) : [...editing.tags, t] })}
            style={{ ...P.chip, ...(on ? P.chipOn : {}) }}>{t}</button>;
        })}
      </div>
      <label style={P.label}>ポイント・注意点</label>
      <textarea value={editing.note} onChange={e => setEditing({ ...editing, note: e.target.value })}
        style={{ ...P.input, height: 60, resize: "vertical" }} />

      <label style={P.label}>🎬 お手本動画（コーチが一度撮ればずっと使い回せます）</label>
      {editing.videoKey ? (
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <span style={{ fontSize: 11, color: "#00e676" }}>✅ 動画を登録済み</span>
          <button onClick={() => videoInputRef.current?.click()} style={P.miniBtn}>🔄 差し替え</button>
          <button onClick={onDetachVideo} style={{ ...P.miniBtn, color: "#ff4444" }}>削除</button>
        </div>
      ) : (
        <button onClick={() => videoInputRef.current?.click()} style={{ ...P.btn, width: "100%" }}>
          {busy ? "保存中..." : "⬆ 動画ファイルをアップロード"}
        </button>
      )}
      <input ref={videoInputRef} type="file" accept="video/*" style={{ display: "none" }}
        onChange={e => { const f = e.target.files[0]; if (f) onAttachVideo(f); e.target.value = ""; }} />

      <label style={P.label}>外部リンク（YouTube限定公開など・任意）</label>
      <input value={editing.videoUrl} onChange={e => setEditing({ ...editing, videoUrl: e.target.value })} style={P.input} placeholder="https://..." />
      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
        <button onClick={onSave} style={{ ...P.primaryBtn, flex: 1 }}>💾 保存</button>
        <button onClick={onCancel} style={P.btn}>キャンセル</button>
      </div>
    </div>
  );
}

/* ── ルール編集タブ ───────────────────────── */
function RulesTab({ rules, setRules }) {
  const [catFilter, setCatFilter] = useState("batting");
  const upd = (id, patch) => setRules(prev => prev.map(r => r.id === id ? { ...r, ...patch } : r));
  const shown = rules.filter(r => (r.category || "batting") === catFilter);
  const catLabel = CATEGORIES.find(c => c.id === catFilter)?.label;

  return (
    <div>
      <div style={{ ...P.note, marginBottom: 8 }}>
        自動計測の値がしきい値を超えると、課題としてコメント案とドリルを提案します。動作タイプごとにルールが分かれており、数値・文面は自由に調整できます。
      </div>
      <div style={{ display: "flex", gap: 5, marginBottom: 4 }}>
        {CATEGORIES.map(c => (
          <button key={c.id} onClick={() => setCatFilter(c.id)}
            style={{ ...P.chip, flex: 1, textAlign: "center", padding: "7px 4px", ...(catFilter === c.id ? P.chipOn : {}) }}>
            {c.icon} {c.label}
          </button>
        ))}
      </div>
      {shown.length === 0 && <div style={{ ...P.note, marginTop: 8 }}>{catLabel}のルールがありません。下の「＋」で追加してください。</div>}
      {shown.map(r => (
        <div key={r.id} style={{ ...P.card, marginTop: 8, opacity: r.enabled ? 1 : 0.5 }}>
          <label style={P.checkRow}>
            <input type="checkbox" checked={r.enabled} onChange={() => upd(r.id, { enabled: !r.enabled })} />
            <input value={r.label} onChange={e => upd(r.id, { label: e.target.value })}
              style={{ ...P.input, fontWeight: 700, margin: 0 }} />
          </label>
          <div style={{ display: "flex", gap: 6, alignItems: "center", margin: "6px 0" }}>
            <select value={r.metric} onChange={e => upd(r.id, { metric: e.target.value })} style={{ ...P.input, flex: 1, margin: 0 }}>
              {METRIC_DEFS.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
            <select value={r.op} onChange={e => upd(r.id, { op: e.target.value })} style={{ ...P.input, width: 56, margin: 0 }}>
              <option value=">">＞</option><option value="<">＜</option>
            </select>
            <input type="number" value={r.threshold} onChange={e => upd(r.id, { threshold: Number(e.target.value) })}
              style={{ ...P.input, width: 64, margin: 0 }} />
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontSize: 10, color: "#6e7681" }}>動作タイプ</span>
            <select value={r.category || "batting"} onChange={e => upd(r.id, { category: e.target.value })} style={{ ...P.input, flex: 1, margin: 0 }}>
              {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
            </select>
          </div>
          <textarea value={r.comment} onChange={e => upd(r.id, { comment: e.target.value })}
            style={{ ...P.input, height: 56, resize: "vertical", margin: 0 }} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
            {ALL_TAGS.map(t => {
              const on = (r.drillTags || []).includes(t);
              return <button key={t} onClick={() => upd(r.id, { drillTags: on ? r.drillTags.filter(x => x !== t) : [...(r.drillTags || []), t] })}
                style={{ ...P.chip, ...(on ? P.chipOn : {}) }}>{t}</button>;
            })}
          </div>
          <button onClick={() => setRules(prev => prev.filter(x => x.id !== r.id))}
            style={{ ...P.miniBtn, color: "#ff4444", marginTop: 6 }}>🗑 このルールを削除</button>
        </div>
      ))}
      <button onClick={() => setRules(prev => [...prev, {
        id: `r${Date.now()}`, category: catFilter, enabled: true, metric: METRIC_DEFS[0].key, op: ">", threshold: 10,
        label: "新しいルール", comment: "", drillTags: [],
      }])} style={{ ...P.primaryBtn, width: "100%", marginTop: 10 }}>＋ {catLabel}のルールを追加</button>
      <button onClick={() => { if (confirm("初期ルールセットを取り込みます（あなたが編集・追加したルールは残ります）。よろしいですか？")) setRules(prev => migrateRules(prev)); }}
        style={{ ...P.btn, width: "100%", marginTop: 6 }}>🔄 初期ルールを取り込み直す</button>
    </div>
  );
}

/* ── 履歴タブ ─────────────────────────────── */
function HistoryTab({ history, setHistory }) {
  const [q, setQ] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const shown = q.trim()
    ? history.filter(h => h.studentName.includes(q.trim()) || h.tags?.some(t => t.includes(q.trim())))
    : history;

  const copy = async (h) => {
    try {
      await navigator.clipboard.writeText(h.text);
      setCopiedId(h.id); setTimeout(() => setCopiedId(null), 1500);
    } catch { /* noop */ }
  };

  return (
    <div>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 生徒名・課題タグで検索" style={P.input} />
      {shown.length === 0 && <div style={{ ...P.note, marginTop: 10 }}>まだ履歴がありません。「AI分析」タブで下書きを保存すると、生徒ごとの指導記録として蓄積され、次回の下書きに再利用できます。</div>}
      {shown.map(h => (
        <div key={h.id} style={{ ...P.card, marginTop: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b style={{ color: "#e8eaf0" }}>{h.studentName}</b>
            <span style={{ fontSize: 10, color: "#6e7681" }}>{new Date(h.date).toLocaleDateString("ja-JP")}</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, margin: "4px 0" }}>
            {h.category && <span style={{ ...P.tagBadge, color: "#ffea00", borderColor: "rgba(255,234,0,0.4)", background: "rgba(255,234,0,0.08)" }}>{CATEGORIES.find(c => c.id === h.category)?.label || h.category}</span>}
            {(h.tags || []).map(t => <span key={t} style={P.tagBadge}>{t}</span>)}
          </div>
          <div style={{ fontSize: 11, color: "#8b949e", whiteSpace: "pre-wrap", maxHeight: 90, overflow: "hidden", lineHeight: 1.6 }}>{h.text}</div>
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            <button onClick={() => copy(h)} style={P.miniBtn}>{copiedId === h.id ? "✅ コピー済" : "📋 コピーして再利用"}</button>
            <button onClick={() => setHistory(prev => prev.filter(x => x.id !== h.id))}
              style={{ ...P.miniBtn, color: "#ff4444" }}>🗑</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── パネル用スタイル ─────────────────────── */
const P = {
  panel: { width: 340, flexShrink: 0, background: "#0d1117", borderLeft: "1px solid #21262d", display: "flex", flexDirection: "column", overflow: "hidden" },
  tabBar: { display: "flex", borderBottom: "1px solid #21262d", flexShrink: 0 },
  tabBtn: { flex: 1, background: "transparent", border: "none", borderBottom: "2px solid transparent", color: "#8b949e", padding: "10px 4px", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" },
  tabBtnActive: { color: "#00e676", borderBottom: "2px solid #00e676", background: "rgba(0,230,118,0.05)" },
  body: { flex: 1, overflowY: "auto", padding: 12 },
  label: { display: "block", fontSize: 10, color: "#6e7681", fontWeight: 700, margin: "10px 0 3px", letterSpacing: 0.5 },
  input: { width: "100%", boxSizing: "border-box", background: "#161b22", border: "1px solid #30363d", borderRadius: 6, color: "#e8eaf0", padding: "7px 9px", fontSize: 12, fontFamily: "inherit", outline: "none", marginBottom: 2 },
  primaryBtn: { background: "linear-gradient(135deg,#00e676,#00b248)", border: "none", borderRadius: 6, padding: "9px 12px", color: "#000", fontWeight: 700, cursor: "pointer", fontSize: 12, fontFamily: "inherit" },
  btn: { background: "transparent", border: "1px solid #30363d", borderRadius: 6, padding: "8px 12px", color: "#8b949e", cursor: "pointer", fontSize: 12, fontFamily: "inherit", fontWeight: 600 },
  miniBtn: { background: "transparent", border: "1px solid #30363d", borderRadius: 5, padding: "3px 8px", color: "#8b949e", cursor: "pointer", fontSize: 10, fontFamily: "inherit", fontWeight: 600 },
  card: { background: "#161b22", border: "1px solid #21262d", borderRadius: 8, padding: 10, marginTop: 12 },
  cardTitle: { fontSize: 11, fontWeight: 700, color: "#c9d1d9", marginBottom: 8 },
  metricRow: { display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, padding: "3px 0", borderBottom: "1px solid #1c2128" },
  checkRow: { display: "flex", gap: 8, alignItems: "flex-start", fontSize: 11, padding: "5px 0", cursor: "pointer", lineHeight: 1.6 },
  chip: { background: "#161b22", border: "1px solid #30363d", borderRadius: 12, padding: "3px 9px", color: "#8b949e", fontSize: 10, cursor: "pointer", fontFamily: "inherit", fontWeight: 600 },
  chipOn: { border: "1px solid #00e676", color: "#00e676", background: "rgba(0,230,118,0.1)" },
  tagBadge: { background: "rgba(64,196,255,0.1)", border: "1px solid rgba(64,196,255,0.3)", borderRadius: 4, padding: "1px 6px", fontSize: 9, color: "#40c4ff", fontWeight: 700 },
  note: { fontSize: 10, color: "#6e7681", lineHeight: 1.6, marginTop: 4 },
  progressWrap: { height: 6, background: "#21262d", borderRadius: 3, overflow: "hidden", marginTop: 6 },
  progressFill: { height: "100%", background: "linear-gradient(90deg,#00e676,#00b248)", transition: "width 0.3s", borderRadius: 3 },
};
