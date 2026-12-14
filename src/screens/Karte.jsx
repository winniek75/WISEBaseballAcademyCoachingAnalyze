import { useState, useEffect } from "react";
import { B, COLORS } from "../lib/brand";
import { CATEGORY_FULL } from "../lib/cloud";

const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString("ja-JP", { year: "numeric", month: "numeric", day: "numeric" }) : "";
const fmtShort = (iso) => iso ? new Date(iso).toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" }) : "";

// 選手カルテ：選手ごとに受信動画・返信が日付順で残る
export default function Karte({ store, mode, students, onRefreshStudents, onStartAnalysis, onError }) {
  const [selected, setSelected] = useState(null); // student
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(null); // {name, grade, uniformNo, tagsText}
  const [openBody, setOpenBody] = useState(null);

  const loadRecords = async (student) => {
    setLoading(true);
    try { setRecords(await store.listRecords(student.id)); } catch (e) { onError(e); setRecords([]); }
    setLoading(false);
  };

  useEffect(() => { if (selected) loadRecords(selected); }, [selected?.id, store.mode]); // eslint-disable-line

  const select = (s) => { setSelected(s); setEditing(null); setOpenBody(null); };

  const saveEdit = async () => {
    try {
      await store.saveStudent({
        id: selected.id, name: editing.name, grade: editing.grade, uniformNo: editing.uniformNo,
        tags: editing.tagsText.split(/[、,]/).map(t => t.trim()).filter(Boolean),
      });
      setEditing(null);
      await onRefreshStudents();
      setSelected(s => ({ ...s, name: editing.name, grade: editing.grade, uniformNo: editing.uniformNo, tags: editing.tagsText.split(/[、,]/).map(t => t.trim()).filter(Boolean) }));
    } catch (e) { onError(e); }
  };

  const removeStudent = async () => {
    if (!confirm(`${selected.name} のカルテを削除しますか？（記録もすべて消えます）`)) return;
    try { await store.deleteStudent(selected.id); setSelected(null); await onRefreshStudents(); } catch (e) { onError(e); }
  };

  const removeRecord = async (id) => {
    if (!confirm("この記録を削除しますか？")) return;
    try { await store.deleteRecord(id); await loadRecords(selected); await onRefreshStudents(); } catch (e) { onError(e); }
  };

  const shown = q.trim() ? students.filter(s => s.name.includes(q.trim())) : students;

  return (
    <div style={B.screen}>
      <div style={B.inner}>
        <div style={B.pageHead}>
          <span style={B.h1}>選手カルテ</span><span style={B.hEn}>PLAYER RECORD</span>
          {selected && <button onClick={() => setSelected(null)} style={{ ...B.mini, marginLeft: "auto" }}>← 一覧へ戻る</button>}
        </div>
        <p style={B.pageSub}>選手ごとの記録。受信動画と返信が日付順に残ります。</p>

        {mode === "local" && !selected && (
          <div style={B.banner}>ローカルモードで動作中。Neon接続後はコーチ間で同じカルテを共有できます。</div>
        )}

        {!selected ? (
          <>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="名前で検索" style={{ ...B.input, maxWidth: 280, marginBottom: 14 }} />
            {shown.length === 0 && (
              <div style={{ padding: "40px 10px", textAlign: "center", color: COLORS.dim, fontSize: 12.5 }}>
                まだ選手が登録されていません。対応キューの「＋ 受信を登録」から最初の選手を登録できます。
              </div>
            )}
            {shown.map(s => (
              <div key={s.id} style={B.row}>
                <div style={B.uni}>{s.uniformNo || "–"}</div>
                <div style={{ flex: 1, minWidth: 160, cursor: "pointer" }} onClick={() => select(s)}>
                  <div style={B.name}>{s.name}<span style={B.nameSub}>{s.grade}</span></div>
                  <div style={B.meta}>
                    {(s.tags || []).slice(0, 3).map(t => <span key={t} style={{ ...B.tag, marginRight: 6, fontSize: 10 }}>{t}</span>)}
                    {s.lastAt ? `最終記録 ${fmtShort(s.lastAt)}` : "記録なし"}
                  </div>
                </div>
                {s.openCount > 0 && <span style={B.stateWait}>未対応 {s.openCount}</span>}
                <button onClick={() => select(s)} style={B.btnLine}>カルテを開く</button>
              </div>
            ))}
          </>
        ) : (
          <div style={{ ...B.card, padding: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16, padding: 18, borderBottom: `1px solid ${COLORS.line}`, flexWrap: "wrap" }}>
              <div style={{ ...B.uni, width: 56, height: 56, fontSize: 28 }}>{selected.uniformNo || "–"}</div>
              {editing ? (
                <div style={{ flex: 1, minWidth: 240 }}>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} placeholder="名前" style={{ ...B.input, flex: 2 }} />
                    <input value={editing.grade} onChange={e => setEditing({ ...editing, grade: e.target.value })} placeholder="学年" style={{ ...B.input, flex: 1 }} />
                    <input value={editing.uniformNo} onChange={e => setEditing({ ...editing, uniformNo: e.target.value })} placeholder="背番号" style={{ ...B.input, flex: 1 }} />
                  </div>
                  <input value={editing.tagsText} onChange={e => setEditing({ ...editing, tagsText: e.target.value })}
                    placeholder="課題タグ（「、」区切り。例：膝抜け、ドアースイング改善）" style={{ ...B.input, marginTop: 8 }} />
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button onClick={saveEdit} style={B.btnGold}>保存</button>
                    <button onClick={() => setEditing(null)} style={B.btnLine}>キャンセル</button>
                    <button onClick={removeStudent} style={{ ...B.mini, color: COLORS.red, marginLeft: "auto" }}>カルテを削除</button>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <div style={{ ...B.name, fontSize: 17 }}>{selected.name}<span style={B.nameSub}>{selected.grade}</span></div>
                    <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                      {(selected.tags || []).map(t => <span key={t} style={B.tag}>{t}</span>)}
                      <button onClick={() => setEditing({ name: selected.name, grade: selected.grade || "", uniformNo: selected.uniformNo || "", tagsText: (selected.tags || []).join("、") })}
                        style={B.mini}>✎ 編集</button>
                    </div>
                  </div>
                  <button onClick={() => onStartAnalysis({ studentId: selected.id, name: selected.name })} style={B.btnGold}>新しい動画を分析</button>
                </>
              )}
            </div>

            <div style={{ padding: "4px 18px 12px" }}>
              {loading && <div style={{ padding: 20, color: COLORS.dim, fontSize: 12 }}>読み込み中...</div>}
              {!loading && records.length === 0 && (
                <div style={{ padding: 24, color: COLORS.dim, fontSize: 12.5 }}>まだ記録がありません。返信を履歴に保存すると、ここに残ります。</div>
              )}
              {records.map(r => (
                <div key={r.id} style={{ display: "grid", gridTemplateColumns: "84px 1fr", gap: 16, padding: "15px 0", borderBottom: `1px solid ${COLORS.lineSoft}` }}>
                  <div>
                    <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 21, color: COLORS.text, lineHeight: 1 }}>{fmtShort(r.createdAt)}</div>
                    <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: ".08em", marginTop: 4, color: r.kind === "reply" ? COLORS.ok : r.status === "done" ? COLORS.ok : COLORS.goldText }}>
                      {r.kind === "reply" ? "返信" : r.status === "done" ? "対応済み" : r.status === "draft" ? "下書き" : "未対応"}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 900, fontSize: 13, color: COLORS.text }}>
                      {CATEGORY_FULL[r.category] || "記録"}{r.kind === "video_in" ? " の動画" : " への返信"}
                    </div>
                    {r.note && <div style={{ fontSize: 12, color: COLORS.sub, marginTop: 2 }}>「{r.note}」</div>}
                    {(r.tags || []).length > 0 && (
                      <div style={{ display: "flex", gap: 5, marginTop: 5, flexWrap: "wrap" }}>
                        {r.tags.map(t => <span key={t} style={{ ...B.tag, fontSize: 9.5 }}>{t}</span>)}
                      </div>
                    )}
                    {r.body && (
                      <div style={{ marginTop: 6 }}>
                        {openBody === r.id
                          ? <div style={{ fontSize: 12, color: COLORS.sub, whiteSpace: "pre-wrap", lineHeight: 1.8, background: COLORS.panel, padding: 10, borderRadius: 3 }}>{r.body}</div>
                          : <div style={{ fontSize: 12, color: COLORS.dim, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 560 }}>{r.body}</div>}
                        <div style={{ display: "flex", gap: 6, marginTop: 5 }}>
                          <button onClick={() => setOpenBody(openBody === r.id ? null : r.id)} style={B.mini}>
                            {openBody === r.id ? "▲ 閉じる" : "▼ 全文"}
                          </button>
                          <button onClick={() => navigator.clipboard?.writeText(r.body)} style={B.mini}>コピー</button>
                          <button onClick={() => removeRecord(r.id)} style={{ ...B.mini, color: COLORS.red }}>削除</button>
                        </div>
                      </div>
                    )}
                    {!r.body && (
                      <div style={{ marginTop: 5 }}>
                        <button onClick={() => removeRecord(r.id)} style={{ ...B.mini, color: COLORS.red }}>削除</button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
