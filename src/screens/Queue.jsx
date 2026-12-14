import { useState } from "react";
import { B, COLORS } from "../lib/brand";
import { CATEGORY_LABELS, CATEGORY_FULL } from "../lib/cloud";

const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" }) : "";

// 対応キュー：届いた動画を受付順に管理（未対応・下書き・完了）
export default function Queue({ store, mode, students, queue, stats, onRefresh, onStartAnalysis, onError }) {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ studentId: "", newName: "", newGrade: "", newUniform: "", category: "pitching", note: "" });
  const [busy, setBusy] = useState(false);

  const openCount = queue.filter(q => q.status === "open").length;
  const draftCount = queue.filter(q => q.status === "draft").length;

  const submit = async () => {
    if (busy) return;
    let studentId = form.studentId;
    if (!studentId && !form.newName.trim()) return;
    setBusy(true);
    try {
      if (!studentId) {
        const r = await store.saveStudent({ name: form.newName, grade: form.newGrade, uniformNo: form.newUniform });
        studentId = r.id;
      }
      await store.addRecord({ studentId, kind: "video_in", category: form.category, status: "open", note: form.note.trim() });
      setForm({ studentId: "", newName: "", newGrade: "", newUniform: "", category: "pitching", note: "" });
      setAdding(false);
      await onRefresh();
    } catch (e) { onError(e); }
    setBusy(false);
  };

  const patch = async (id, status) => {
    try { await store.patchRecord({ id, status }); await onRefresh(); } catch (e) { onError(e); }
  };
  const remove = async (id) => {
    if (!confirm("この受信を削除しますか？")) return;
    try { await store.deleteRecord(id); await onRefresh(); } catch (e) { onError(e); }
  };

  return (
    <div style={B.screen}>
      <div style={B.inner}>
        <div style={B.pageHead}>
          <span style={B.h1}>対応キュー</span><span style={B.hEn}>QUEUE</span>
          <span style={{ marginLeft: "auto", fontSize: 11, color: COLORS.dim }}>{new Date().toLocaleDateString("ja-JP", { month: "long", day: "numeric", weekday: "short" })}</span>
        </div>
        <p style={B.pageSub}>届いた動画の受付順。返信を履歴に保存すると、自動で完了になり選手カルテに記録されます。</p>

        {mode === "local" && (
          <div style={B.banner}>
            ローカルモードで動作中（この端末のブラウザ内に保存）。VercelでNeonデータベースを接続すると、コーチ間でデータを共有できます。
          </div>
        )}

        <div style={B.strip}>
          <div style={B.cell}><div style={{ ...B.cellV, color: openCount > 0 ? COLORS.goldText : COLORS.text }}>{openCount}</div><div style={B.cellL}>未対応の動画</div></div>
          <div style={B.cell}><div style={B.cellV}>{draftCount}</div><div style={B.cellL}>下書き中</div></div>
          <div style={B.cell}><div style={B.cellV}>{stats?.weekReplies ?? 0}</div><div style={B.cellL}>直近7日の返信</div></div>
          <div style={{ ...B.cell, borderRight: "none" }}><div style={B.cellV}>{stats?.monthVideos ?? 0}</div><div style={B.cellL}>今月の受信動画</div></div>
        </div>

        <div style={B.secCap}>
          <span style={B.secTitle}>受信一覧</span><span style={{ ...B.hEn, fontSize: 13, color: COLORS.dim }}>INBOX</span>
          <button onClick={() => setAdding(a => !a)} style={{ ...B.btnGold, marginLeft: "auto", padding: "6px 14px" }}>
            {adding ? "閉じる" : "＋ 受信を登録"}
          </button>
        </div>

        {adding && (
          <div style={{ ...B.card, margin: "12px 0" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <label style={B.label}>選手を選ぶ</label>
                <select value={form.studentId} onChange={e => setForm({ ...form, studentId: e.target.value })} style={B.input}>
                  <option value="">（新しい選手を登録）</option>
                  {students.map(s => <option key={s.id} value={s.id}>{s.name}{s.grade ? `（${s.grade}）` : ""}</option>)}
                </select>
                {!form.studentId && (
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <input placeholder="名前 *" value={form.newName} onChange={e => setForm({ ...form, newName: e.target.value })} style={{ ...B.input, flex: 2 }} />
                    <input placeholder="学年" value={form.newGrade} onChange={e => setForm({ ...form, newGrade: e.target.value })} style={{ ...B.input, flex: 1 }} />
                    <input placeholder="背番号" value={form.newUniform} onChange={e => setForm({ ...form, newUniform: e.target.value })} style={{ ...B.input, flex: 1 }} />
                  </div>
                )}
              </div>
              <div>
                <label style={B.label}>動画の種類</label>
                <div style={{ display: "flex", gap: 6 }}>
                  {Object.entries(CATEGORY_FULL).map(([k, v]) => (
                    <button key={k} onClick={() => setForm({ ...form, category: k })}
                      style={{ ...B.btnLine, flex: 1, borderColor: form.category === k ? COLORS.gold : COLORS.line, color: form.category === k ? COLORS.goldText : COLORS.text }}>
                      {v}
                    </button>
                  ))}
                </div>
                <label style={B.label}>メモ（保護者コメントなど・任意）</label>
                <input value={form.note} onChange={e => setForm({ ...form, note: e.target.value })}
                  onKeyDown={e => { if (e.key === "Enter") submit(); }}
                  placeholder="例：踏み込み足を意識して練習しました" style={B.input} />
              </div>
            </div>
            <button onClick={submit} disabled={busy || (!form.studentId && !form.newName.trim())}
              style={{ ...B.btnGold, width: "100%", marginTop: 14, opacity: busy || (!form.studentId && !form.newName.trim()) ? 0.5 : 1 }}>
              {busy ? "登録中..." : "キューに登録"}
            </button>
          </div>
        )}

        {queue.length === 0 && !adding && (
          <div style={{ padding: "40px 10px", textAlign: "center", color: COLORS.dim, fontSize: 12.5 }}>
            未対応の動画はありません。LINEで動画が届いたら「＋ 受信を登録」で記帳してください。
          </div>
        )}

        {queue.map(q => (
          <div key={q.id} style={{ ...B.row, background: q.status === "open" ? "linear-gradient(90deg, rgba(255,193,7,.05), transparent 55%)" : "transparent" }}>
            <div style={B.uni}>{q.uniformNo || "–"}</div>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={B.name}>{q.name}<span style={B.nameSub}>{q.grade}</span></div>
              <div style={B.meta}>
                <span style={B.kind}>{CATEGORY_LABELS[q.category] || "–"}</span>
                {fmtDate(q.createdAt)} 受信
                {q.lastReplyAt && ` ・ 前回の返信 ${fmtDate(q.lastReplyAt)}`}
                {q.note && <span style={{ display: "block", color: COLORS.dim }}>「{q.note}」</span>}
              </div>
            </div>
            {q.status === "open"
              ? <span style={B.stateWait}>未対応</span>
              : <span style={B.stateDraft}>下書き</span>}
            <button onClick={() => onStartAnalysis(q)} style={B.btn}>分析を始める</button>
            <div style={{ display: "flex", gap: 5 }}>
              {q.status === "open" && <button onClick={() => patch(q.id, "draft")} style={B.mini}>下書きに</button>}
              <button onClick={() => patch(q.id, "done")} style={{ ...B.mini, color: COLORS.ok, borderColor: COLORS.ok }}>✓ 完了</button>
              <button onClick={() => remove(q.id)} style={{ ...B.mini, color: COLORS.red }}>削除</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
