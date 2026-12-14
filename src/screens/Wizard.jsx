// カルテ作成：コーチの週次ワークフローを1画面で完結させるウィザード
// ① 動画（アップ済みから選ぶ or 新規アップロード）＋診断メモ＋Claudeセカンドオピニオン
// ② 課題ボード（タップで進捗・クリア操作）
// ③ 処方箋（ドリルをライブラリから選択＋クリア条件）
// ④ 今週の変化（Before/After写真と効いた練習）→ 発行 → LINEへリンク
import { useState, useEffect, useCallback, useRef } from "react";
import { upload } from "@vercel/blob/client";
import { COLORS, B } from "../lib/brand";
import { load } from "../lib/store";
import { DEFAULT_DRILLS } from "../lib/defaults";
import { getPin, CATEGORY_FULL } from "../lib/cloud";

const STATUS_LABEL = { new: "今週みつかった課題", doing: "とりくみ中", cleared: "クリア済み" };

export default function Wizard({ store, mode, students, onRefresh, onError, showToast }) {
  const cloud = mode === "cloud";
  const [studentId, setStudentId] = useState("");
  const [videos, setVideos] = useState([]);
  const [issues, setIssues] = useState([]);
  const [selVideo, setSelVideo] = useState(null);
  const [week, setWeek] = useState(1);
  const [coachNote, setCoachNote] = useState("");
  const [category, setCategory] = useState("batting");
  const [uploading, setUploading] = useState(false);
  const [newIssue, setNewIssue] = useState("");
  const [rx, setRx] = useState({ issue: "", risk: "", drills: [], clear: "", filming: "真横から・全身が入るように" });
  const [change, setChange] = useState({ kind: "progress", title: "", body: "", beforeUrl: "", beforeLabel: "", afterUrl: "", afterLabel: "" });
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(null); // {token, url}
  const [drillPickOpen, setDrillPickOpen] = useState(false);
  const fileRef = useRef(null);
  const beforeRef = useRef(null);
  const afterRef = useRef(null);

  const drillLib = load("drills", DEFAULT_DRILLS);
  const student = students.find(s => s.id === studentId);

  const reload = useCallback(async (sid = studentId) => {
    if (!sid) return;
    try {
      const [vs, is] = await Promise.all([store.listVideos(sid), store.listIssues(sid)]);
      setVideos(vs);
      setIssues(is);
      const maxWeek = Math.max(0, ...vs.map(v => v.week || 0));
      setWeek(w => (w === 1 && maxWeek > 0 ? maxWeek + 1 : w));
    } catch (e) { onError(e); }
  }, [store, studentId, onError]);

  useEffect(() => {
    setVideos([]); setIssues([]); setSelVideo(null); setPublished(null); setWeek(1);
    if (studentId) reload(studentId);
  }, [studentId]); // eslint-disable-line

  const pickVideo = (v) => {
    setSelVideo(v);
    setCoachNote(v.coachNote || "");
    setCategory(v.category || "batting");
    if (v.week) setWeek(v.week);
  };

  /* ── 動画アップロード ── */
  const uploadVideo = async (file) => {
    if (!file || !studentId) return;
    setUploading(true);
    try {
      const blob = await upload(`videos/${studentId}/${file.name}`, file, {
        access: "public",
        handleUploadUrl: "/api/upload",
        clientPayload: JSON.stringify({ pin: getPin() }),
      });
      const { id } = await store.addVideo({ studentId, week, url: blob.url, filename: file.name, category, coachNote: "" });
      await reload();
      const fresh = { id, studentId, week, url: blob.url, filename: file.name, category, coachNote: "", reviewStatus: "none" };
      pickVideo(fresh);
      showToast("✓ 動画をアップロードしました");
    } catch (e) { onError(e); }
    setUploading(false);
  };

  const uploadImage = async (file, slot) => {
    if (!file || !studentId) return;
    try {
      const blob = await upload(`captures/${studentId}/${Date.now()}-${file.name}`, file, {
        access: "public",
        handleUploadUrl: "/api/upload",
        clientPayload: JSON.stringify({ pin: getPin() }),
      });
      setChange(c => ({ ...c, [slot]: blob.url }));
    } catch (e) { onError(e); }
  };

  /* ── 診断メモ＋Claudeレビュー ── */
  const saveNote = async () => {
    if (!selVideo) return;
    try {
      await store.patchVideo({ id: selVideo.id, coachNote, week, category });
      showToast("✓ 診断メモを保存しました");
      await reload();
    } catch (e) { onError(e); }
  };

  const requestReview = async () => {
    if (!selVideo) return;
    try {
      await store.patchVideo({ id: selVideo.id, coachNote, week, category, reviewStatus: "requested" });
      await reload();
      showToast("🤖 Claudeにセカンドオピニオンを依頼しました");
    } catch (e) { onError(e); }
  };

  /* ── 課題ボード操作 ── */
  const addIssue = async () => {
    const name = newIssue.trim();
    if (!name || !studentId) return;
    try {
      await store.saveIssue({ studentId, name, status: "new", progress: 1, foundWeek: week });
      setNewIssue("");
      await reload();
    } catch (e) { onError(e); }
  };
  const setProgress = async (i, p) => {
    try { await store.patchIssue({ id: i.id, progress: p, status: i.status === "new" ? "doing" : i.status }); await reload(); } catch (e) { onError(e); }
  };
  const clearIssue = async (i) => {
    try { await store.patchIssue({ id: i.id, status: "cleared", clearedWeek: week, progress: 4 }); await reload();
      if (!change.title) setChange(c => ({ ...c, kind: "cleared", title: `「${i.name}」を克服` }));
      showToast(`🎉 「${i.name}」をクリアにしました`);
    } catch (e) { onError(e); }
  };
  const reopenIssue = async (i) => {
    try { await store.patchIssue({ id: i.id, status: "doing", clearedWeek: null, progress: 3 }); await reload(); } catch (e) { onError(e); }
  };
  const removeIssue = async (i) => {
    if (!confirm(`「${i.name}」を削除しますか？`)) return;
    try { await store.deleteIssue(i.id); await reload(); } catch (e) { onError(e); }
  };

  /* ── 処方箋 ── */
  const toggleDrill = (d) => {
    setRx(r => {
      const has = r.drills.some(x => x.name === d.name);
      return { ...r, drills: has ? r.drills.filter(x => x.name !== d.name) : [...r.drills, { name: d.name, reps: d.reps || "", url: d.videoUrl || "" }] };
    });
  };

  /* ── 発行 ── */
  const publish = async () => {
    if (!studentId) return;
    setPublishing(true);
    try {
      const snapshot = issues.map(i => ({ id: i.id, name: i.name, status: i.status, progress: i.progress, clearedWeek: i.clearedWeek, note: i.note || "" }));
      const { token } = await store.publishReport({
        studentId, week,
        changeTitle: change.title, changeBody: change.body, changeKind: change.kind,
        beforeUrl: change.beforeUrl, beforeLabel: change.beforeLabel,
        afterUrl: change.afterUrl, afterLabel: change.afterLabel,
        rx, issues: snapshot,
      });
      const url = `${location.origin}/r/${token}`;
      setPublished({ token, url });
      showToast("✓ 成長カルテページを発行しました");
      onRefresh && onRefresh();
    } catch (e) { onError(e); }
    setPublishing(false);
  };

  const lineShare = published
    ? `https://line.me/R/share?text=${encodeURIComponent(`【WISE】${student?.name || ""}くんの今週の成長カルテです\n${published.url}`)}`
    : "#";

  const openIssues = issues.filter(i => i.status !== "cleared");
  const closedIssues = issues.filter(i => i.status === "cleared");

  return (
    <div style={B.screen}>
      <div style={{ ...B.inner, maxWidth: 760 }}>
        <div style={B.pageHead}><span style={B.h1}>カルテ作成</span><span style={B.hEn}>WEEKLY KARTE</span></div>
        <div style={B.pageSub}>動画 → 診断 → 課題ボード → 処方箋 → ページ発行。保護者にはLINEでリンクを送ります</div>

        {!cloud && (
          <div style={B.banner}>
            ⚠ クラウド未接続のため、動画アップロードとページ発行はまだ使えません（課題ボードはこの端末に保存されます）。
            管理者がNeon・Blobの接続を完了すると自動で有効になります。
          </div>
        )}

        {/* 選手選択 */}
        <div style={{ ...B.card, marginBottom: 14 }}>
          <label style={{ ...B.label, marginTop: 0 }}>選手を選ぶ</label>
          <select value={studentId} onChange={e => setStudentId(e.target.value)} style={B.input}>
            <option value="">— 選手を選択 —</option>
            {students.map(s => <option key={s.id} value={s.id}>{s.name}{s.grade ? `（${s.grade}）` : ""}</option>)}
          </select>
          {studentId && (
            <div style={{ display: "flex", gap: 10, marginTop: 10, alignItems: "center" }}>
              <label style={{ ...B.label, margin: 0 }}>今週＝</label>
              <input type="number" min="1" value={week} onChange={e => setWeek(Number(e.target.value) || 1)}
                style={{ ...B.input, width: 70 }} />
              <span style={{ fontSize: 11, color: COLORS.sub }}>週目</span>
            </div>
          )}
        </div>

        {studentId && (<>
          {/* ① 動画＋診断メモ */}
          <Section no="①" title="今週の動画と診断メモ">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              <button style={B.btnGold} disabled={!cloud || uploading} onClick={() => fileRef.current?.click()}>
                {uploading ? "アップロード中…" : "＋ 動画をアップロード"}
              </button>
              <input ref={fileRef} type="file" accept="video/*" style={{ display: "none" }}
                onChange={e => { uploadVideo(e.target.files?.[0]); e.target.value = ""; }} />
              <select value={category} onChange={e => setCategory(e.target.value)} style={{ ...B.input, width: "auto" }}>
                {Object.entries(CATEGORY_FULL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>

            {videos.length > 0 && (
              <div style={{ display: "grid", gap: 6, marginBottom: 10 }}>
                {videos.map(v => (
                  <div key={v.id} onClick={() => pickVideo(v)}
                    style={{
                      display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", cursor: "pointer",
                      border: `1px solid ${selVideo?.id === v.id ? COLORS.gold : COLORS.lineSoft}`,
                      background: selVideo?.id === v.id ? COLORS.panel : "transparent", borderRadius: 3,
                    }}>
                    <span style={{ fontFamily: "'Bebas Neue', sans-serif", color: COLORS.goldText, fontSize: 15 }}>W{v.week}</span>
                    <span style={{ fontSize: 12, color: COLORS.text, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.filename || "動画"}</span>
                    {v.reviewStatus === "requested" && <span style={{ ...B.tag, borderColor: COLORS.info, color: COLORS.info }}>🤖 依頼中</span>}
                    {v.reviewStatus === "done" && <span style={{ ...B.tag, borderColor: COLORS.ok, color: COLORS.ok }}>🤖 回答あり</span>}
                  </div>
                ))}
              </div>
            )}

            {selVideo && (<>
              <video key={selVideo.id} src={selVideo.url} controls playsInline preload="metadata" crossOrigin="anonymous"
                style={{ width: "100%", maxHeight: 300, background: "#000", borderRadius: 4 }} />
              <label style={B.label}>コーチの診断メモ（気づいたこと・修正したいポイント）</label>
              <textarea value={coachNote} onChange={e => setCoachNote(e.target.value)} rows={4}
                placeholder="例：トップでヘッドが投手側に倒れる。体の開きは改善してきた。" style={{ ...B.input, resize: "vertical" }} />
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <button style={B.btnLine} onClick={saveNote}>💾 メモを保存</button>
                <button style={B.btnGold} onClick={requestReview} disabled={selVideo.reviewStatus === "requested"}>
                  {selVideo.reviewStatus === "requested" ? "🤖 Claudeが確認待ちです" : "🤖 Claudeにセカンドオピニオンを依頼"}
                </button>
              </div>
              {selVideo.claudeReview && (
                <div style={{ marginTop: 12, border: `1px solid ${COLORS.info}`, borderRadius: 4, overflow: "hidden" }}>
                  <div style={{ background: "rgba(64,196,255,.12)", padding: "7px 12px", fontSize: 11.5, fontWeight: 900, color: COLORS.info }}>
                    🤖 Claudeのセカンドオピニオン
                  </div>
                  <div style={{ padding: "8px 14px 12px", fontSize: 14.5, color: COLORS.text, lineHeight: 1.75 }}>
                    {selVideo.claudeReview.split("\n").map((line, i) => {
                      const t = line.trim();
                      if (!t) return <div key={i} style={{ height: 6 }} />;
                      // 「✅ 〜」「🔄 〜」「⚠ 〜」「✍ 〜」「【〜】」で始まる行は見出しとして大きく表示
                      if (/^(✅|🔄|⚠|✍|【|■)/.test(t)) return <div key={i} style={{ fontWeight: 900, fontSize: 15.5, marginTop: 12, marginBottom: 2 }}>{t}</div>;
                      if (/^[・•\-]/.test(t)) return <div key={i} style={{ paddingLeft: "1.1em", textIndent: "-1.1em", marginBottom: 4 }}>{"・" + t.replace(/^[・•\-]\s*/, "")}</div>;
                      return <div key={i} style={{ marginBottom: 4 }}>{t}</div>;
                    })}
                  </div>
                  <div style={{ padding: "0 12px 10px" }}>
                    <button style={B.mini} onClick={() => { navigator.clipboard.writeText(selVideo.claudeReview); showToast("コピーしました"); }}>📋 コピー</button>
                  </div>
                </div>
              )}
            </>)}
          </Section>

          {/* ② 課題ボード */}
          <Section no="②" title="課題ボード">
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <input value={newIssue} onChange={e => setNewIssue(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") addIssue(); }}
                placeholder="新しい課題（例：トップでヘッドが倒れる）" style={B.input} />
              <button style={B.btnGold} onClick={addIssue}>追加</button>
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              {openIssues.map(i => (
                <div key={i.id} style={{ border: `1px solid ${COLORS.lineSoft}`, borderRadius: 4, padding: "10px 12px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 900, fontSize: 13, color: COLORS.text, flex: 1 }}>{i.name}</span>
                    <span style={{ fontSize: 10, color: i.status === "new" ? COLORS.info : COLORS.goldText, fontWeight: 700 }}>{STATUS_LABEL[i.status]}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
                    <div style={{ display: "flex", gap: 4 }}>
                      {[1, 2, 3, 4].map(p => (
                        <button key={p} onClick={() => setProgress(i, p)} title={`進捗 ${p}/4`}
                          style={{ width: 26, height: 10, border: "none", cursor: "pointer", borderRadius: 3, background: p <= (i.progress || 1) ? COLORS.gold : COLORS.lineSoft }} />
                      ))}
                    </div>
                    <button style={{ ...B.mini, borderColor: COLORS.ok, color: COLORS.ok }} onClick={() => clearIssue(i)}>🎉 クリアにする</button>
                    <button style={B.mini} onClick={() => removeIssue(i)}>削除</button>
                  </div>
                </div>
              ))}
              {closedIssues.map(i => (
                <div key={i.id} style={{ display: "flex", alignItems: "center", gap: 8, border: `1px dashed ${COLORS.lineSoft}`, borderRadius: 4, padding: "8px 12px" }}>
                  <span style={{ fontSize: 12.5, color: COLORS.sub, flex: 1 }}>{i.name}</span>
                  <span style={{ fontSize: 10.5, color: COLORS.ok, fontWeight: 700 }}>✓ {i.clearedWeek ? `${i.clearedWeek}週でクリア` : "クリア済み"}</span>
                  <button style={B.mini} onClick={() => reopenIssue(i)}>戻す</button>
                </div>
              ))}
              {issues.length === 0 && <div style={{ fontSize: 12, color: COLORS.dim }}>まだ課題が登録されていません。上の欄から追加してください。</div>}
            </div>
          </Section>

          {/* ③ 処方箋 */}
          <Section no="③" title="今週の処方箋">
            <label style={{ ...B.label, marginTop: 0 }}>とりくむ課題</label>
            <select value={rx.issue} onChange={e => setRx(r => ({ ...r, issue: e.target.value }))} style={B.input}>
              <option value="">— 課題を選択 —</option>
              {openIssues.map(i => <option key={i.id} value={i.name}>{i.name}</option>)}
            </select>
            <label style={B.label}>ほうっておくとどうなる？（保護者に伝わる言葉で）</label>
            <textarea value={rx.risk} onChange={e => setRx(r => ({ ...r, risk: e.target.value }))} rows={2}
              placeholder="例：ヘッドが遠回りして出るため、空振りやポップフライが増えます" style={{ ...B.input, resize: "vertical" }} />
            <label style={B.label}>今週やるドリル（タップで選択 {rx.drills.length > 0 ? `・${rx.drills.length}件選択中` : ""}）</label>
            <button style={B.btnLine} onClick={() => setDrillPickOpen(o => !o)}>{drillPickOpen ? "閉じる" : "📚 ドリルライブラリから選ぶ"}</button>
            {drillPickOpen && (
              <div style={{ maxHeight: 220, overflowY: "auto", border: `1px solid ${COLORS.lineSoft}`, borderRadius: 4, marginTop: 8 }}>
                {drillLib.map(d => {
                  const on = rx.drills.some(x => x.name === d.name);
                  return (
                    <div key={d.id} onClick={() => toggleDrill(d)}
                      style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", cursor: "pointer", borderBottom: `1px solid ${COLORS.lineSoft}`, background: on ? COLORS.panel : "transparent" }}>
                      <span style={{ color: on ? COLORS.goldText : COLORS.dim, fontSize: 14 }}>{on ? "☑" : "☐"}</span>
                      <span style={{ fontSize: 12.5, color: COLORS.text, flex: 1 }}>{d.name}</span>
                      <span style={{ fontSize: 10.5, color: COLORS.sub }}>{d.reps}</span>
                    </div>
                  );
                })}
              </div>
            )}
            {rx.drills.length > 0 && (
              <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
                {rx.drills.map((d, i) => (
                  <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <span style={{ fontSize: 12.5, color: COLORS.text, flex: 1 }}>▶ {d.name}</span>
                    <input value={d.reps} onChange={e => setRx(r => ({ ...r, drills: r.drills.map((x, j) => j === i ? { ...x, reps: e.target.value } : x) }))}
                      placeholder="回数（例：10×5セット）" style={{ ...B.input, width: 150 }} />
                  </div>
                ))}
              </div>
            )}
            <label style={B.label}>クリアの目安（来週の動画でどうなっていたら合格？）</label>
            <textarea value={rx.clear} onChange={e => setRx(r => ({ ...r, clear: e.target.value }))} rows={2}
              placeholder="例：来週の動画で、トップでバットが45度をキープできていたらクリア！" style={{ ...B.input, resize: "vertical" }} />
            <label style={B.label}>撮影のお願い</label>
            <input value={rx.filming} onChange={e => setRx(r => ({ ...r, filming: e.target.value }))} style={B.input} />
          </Section>

          {/* ④ 今週の変化 */}
          <Section no="④" title="今週の変化">
            <div style={{ display: "flex", gap: 8, marginBottom: 4 }}>
              {[["cleared", "🎉 課題クリア"], ["progress", "📈 成長・経過"]].map(([k, l]) => (
                <button key={k} onClick={() => setChange(c => ({ ...c, kind: k }))}
                  style={{ ...B.btnLine, ...(change.kind === k ? { borderColor: COLORS.gold, color: COLORS.goldText } : {}) }}>{l}</button>
              ))}
            </div>
            <label style={B.label}>見出し</label>
            <input value={change.title} onChange={e => setChange(c => ({ ...c, title: e.target.value }))}
              placeholder="例：「体が後ろに流れる」を克服" style={B.input} />
            <label style={B.label}>効いた練習 → 変化 → 効果（保護者に見せる因果）</label>
            <textarea value={change.body} onChange={e => setChange(c => ({ ...c, body: e.target.value }))} rows={3}
              placeholder="例：軸足スライドスイング 100回×2週間 → 軸足が回り過ぎなくなり → 下半身の力がボールに伝わる体に" style={{ ...B.input, resize: "vertical" }} />
            <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
              {[["before", beforeRef], ["after", afterRef]].map(([slot, ref]) => (
                <div key={slot} style={{ flex: 1 }}>
                  <div onClick={() => cloud && ref.current?.click()}
                    style={{ aspectRatio: "3/4", border: `1px dashed ${COLORS.line}`, borderRadius: 4, display: "flex", alignItems: "center", justifyContent: "center", cursor: cloud ? "pointer" : "default", overflow: "hidden", background: COLORS.navyDeep }}>
                    {change[`${slot}Url`]
                      ? <img src={change[`${slot}Url`]} alt={slot} crossOrigin="anonymous" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      : <span style={{ fontSize: 11, color: COLORS.dim }}>＋ {slot === "before" ? "BEFORE" : "AFTER"}写真</span>}
                  </div>
                  <input ref={ref} type="file" accept="image/*" style={{ display: "none" }}
                    onChange={e => { uploadImage(e.target.files?.[0], `${slot}Url`); e.target.value = ""; }} />
                  <input value={change[`${slot}Label`]} onChange={e => setChange(c => ({ ...c, [`${slot}Label`]: e.target.value }))}
                    placeholder={slot === "before" ? "例：25週目" : "例：今週"} style={{ ...B.input, marginTop: 6, fontSize: 11 }} />
                </div>
              ))}
            </div>
            <div style={{ fontSize: 10.5, color: COLORS.dim, marginTop: 6 }}>
              写真は「分析スタジオ」の📸キャプチャ画像を使うときれいに仕上がります（任意）
            </div>
          </Section>

          {/* 発行 */}
          <div style={{ ...B.card, marginBottom: 40, borderColor: COLORS.gold }}>
            <button style={{ ...B.btnGold, width: "100%", padding: "14px 0", fontSize: 14 }}
              disabled={!cloud || publishing} onClick={publish}>
              {publishing ? "発行中…" : "📄 成長カルテページを発行する"}
            </button>
            {published && (
              <div style={{ marginTop: 12 }}>
                <div style={{ fontSize: 11, color: COLORS.sub, marginBottom: 6 }}>保護者に送るリンク：</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <code style={{ fontSize: 11.5, color: COLORS.goldText, background: COLORS.panel, padding: "6px 10px", borderRadius: 3, flex: 1, minWidth: 200, overflow: "hidden", textOverflow: "ellipsis" }}>{published.url}</code>
                  <button style={B.btnLine} onClick={() => { navigator.clipboard.writeText(published.url); showToast("リンクをコピーしました"); }}>📋 コピー</button>
                  <a href={lineShare} target="_blank" rel="noreferrer" style={{ ...B.btnGold, textDecoration: "none", background: "#06C755", color: COLORS.text }}>LINEで送る</a>
                  <a href={published.url} target="_blank" rel="noreferrer" style={{ ...B.btnLine, textDecoration: "none" }}>プレビュー</a>
                </div>
              </div>
            )}
          </div>
        </>)}
      </div>
    </div>
  );
}

function Section({ no, title, children }) {
  return (
    <div style={{ ...B.card, marginBottom: 14 }}>
      <div style={{ ...B.secCap, marginBottom: 12 }}>
        <span style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 18, color: COLORS.goldText }}>{no}</span>
        <span style={B.secTitle}>{title}</span>
      </div>
      {children}
    </div>
  );
}
