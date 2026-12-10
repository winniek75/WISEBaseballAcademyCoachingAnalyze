// データ層：Neon（クラウド）とローカル保存の自動切替
// - 起動時に /api/health で接続確認 → mode: "cloud" | "local"
// - cloud: APIを呼び、取得結果はローカルにもキャッシュ（オフライン時の閲覧用）
// - local: DB未接続でも全機能が使えるよう localStorage で同じ形のデータを扱う
//   （ローカルで登録したデータは後からクラウドへ自動では移行されません）
import { load, save } from "./store";

const PIN_KEY = "wise_app_pin";

export function getPin() { try { return localStorage.getItem(PIN_KEY) || ""; } catch { return ""; } }
export function setPin(v) { try { localStorage.setItem(PIN_KEY, v); } catch { /* noop */ } }

class PinError extends Error { constructor() { super("pin_required"); this.pin = true; } }
export { PinError };

async function call(path, opts = {}) {
  const res = await fetch(`/api/${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      "x-app-pin": getPin(),
      ...(opts.headers || {}),
    },
  });
  if (res.status === 401) throw new PinError();
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { msg = (await res.json()).error || msg; } catch { /* noop */ }
    throw new Error(msg);
  }
  return res.json();
}

// 接続確認（タイムアウト3秒）
export async function checkHealth() {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 3000);
    const r = await fetch("/api/health", { signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) return { db: false };
    return await r.json();
  } catch {
    return { db: false, offline: true };
  }
}

/* ── クラウドストア ───────────────────────── */
const cache = (key, data) => { save(`cache_${key}`, data); return data; };
export const cached = (key, fallback) => load(`cache_${key}`, fallback);

export const cloudStore = {
  mode: "cloud",
  async listStudents() { return cache("students", await call("students")); },
  async saveStudent(s) { return call("students", { method: "POST", body: JSON.stringify(s) }); },
  async deleteStudent(id) { return call(`students?id=${encodeURIComponent(id)}`, { method: "DELETE" }); },
  async getQueue() { return cache("queue", await call("records?queue=1")); },
  async listRecords(studentId) { return cache(`records_${studentId}`, await call(`records?studentId=${encodeURIComponent(studentId)}`)); },
  async addRecord(r) { return call("records", { method: "POST", body: JSON.stringify(r) }); },
  async patchRecord(p) { return call("records", { method: "PATCH", body: JSON.stringify(p) }); },
  async deleteRecord(id) { return call(`records?id=${encodeURIComponent(id)}`, { method: "DELETE" }); },
  // 動画（Blob）＋診断メモ＋Claudeレビュー
  async listVideos(studentId) { return cache(`videos_${studentId}`, await call(`videos?studentId=${encodeURIComponent(studentId)}`)); },
  async addVideo(v) { return call("videos", { method: "POST", body: JSON.stringify(v) }); },
  async patchVideo(p) { return call("videos", { method: "PATCH", body: JSON.stringify(p) }); },
  async deleteVideo(id) { return call(`videos?id=${encodeURIComponent(id)}`, { method: "DELETE" }); },
  // 課題ボード
  async listIssues(studentId) { return cache(`issues_${studentId}`, await call(`issues?studentId=${encodeURIComponent(studentId)}`)); },
  async saveIssue(i) { return call("issues", { method: "POST", body: JSON.stringify(i) }); },
  async patchIssue(p) { return call("issues", { method: "PATCH", body: JSON.stringify(p) }); },
  async deleteIssue(id) { return call(`issues?id=${encodeURIComponent(id)}`, { method: "DELETE" }); },
  // 成長カルテページ
  async listReports(studentId) { return cache(`reports_${studentId}`, await call(`reports?studentId=${encodeURIComponent(studentId)}`)); },
  async publishReport(r) { return call("reports", { method: "POST", body: JSON.stringify(r) }); },
};

// 保護者向け公開ページ用（PIN不要）
export async function fetchReportByToken(token) {
  const res = await fetch(`/api/reports?token=${encodeURIComponent(token)}`);
  if (!res.ok) throw new Error(res.status === 404 ? "not_found" : `HTTP ${res.status}`);
  return res.json();
}

/* ── ローカルストア（同じインターフェース） ───────── */
const lload = () => ({ students: load("cl_students", []), records: load("cl_records", []) });
const lsave = (d) => { save("cl_students", d.students); save("cl_records", d.records); };

export const localStore = {
  mode: "local",
  async listStudents() {
    const d = lload();
    return d.students.map(s => ({
      ...s,
      openCount: d.records.filter(r => r.studentId === s.id && r.kind === "video_in" && r.status !== "done").length,
      lastAt: d.records.filter(r => r.studentId === s.id).map(r => r.createdAt).sort().pop() || null,
    })).sort((a, b) => a.name.localeCompare(b.name, "ja"));
  },
  async saveStudent(s) {
    const d = lload();
    const id = s.id || `s${Date.now()}`;
    const i = d.students.findIndex(x => x.id === id);
    const row = { id, name: s.name.trim(), grade: s.grade || "", uniformNo: String(s.uniformNo || ""), tags: s.tags || [], createdAt: new Date().toISOString() };
    if (i >= 0) d.students[i] = { ...d.students[i], ...row };
    else d.students.push(row);
    lsave(d);
    return { id };
  },
  async deleteStudent(id) {
    const d = lload();
    d.students = d.students.filter(s => s.id !== id);
    d.records = d.records.filter(r => r.studentId !== id);
    lsave(d);
    return { ok: true };
  },
  async getQueue() {
    const d = lload();
    const now = Date.now();
    const queue = d.records
      .filter(r => r.kind === "video_in" && r.status !== "done")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(r => {
        const s = d.students.find(x => x.id === r.studentId) || {};
        const lastReplyAt = d.records.filter(x => x.studentId === r.studentId && x.kind === "reply").map(x => x.createdAt).sort().pop() || null;
        return { ...r, name: s.name || "（不明）", grade: s.grade || "", uniformNo: s.uniformNo || "", lastReplyAt };
      });
    const stats = {
      weekReplies: d.records.filter(r => r.kind === "reply" && now - new Date(r.createdAt).getTime() < 7 * 864e5).length,
      monthVideos: d.records.filter(r => r.kind === "video_in" && new Date(r.createdAt).getMonth() === new Date().getMonth() && new Date(r.createdAt).getFullYear() === new Date().getFullYear()).length,
    };
    return { queue, stats };
  },
  async listRecords(studentId) {
    const d = lload();
    return d.records.filter(r => r.studentId === studentId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async addRecord(r) {
    const d = lload();
    const id = r.id || `r${Date.now()}`;
    d.records.push({ status: "open", note: "", body: "", tags: [], category: "", ...r, id, createdAt: new Date().toISOString() });
    lsave(d);
    return { id };
  },
  async patchRecord(p) {
    const d = lload();
    const i = d.records.findIndex(r => r.id === p.id);
    if (i >= 0) d.records[i] = { ...d.records[i], ...p };
    lsave(d);
    return { ok: true };
  },
  async deleteRecord(id) {
    const d = lload();
    d.records = d.records.filter(r => r.id !== id);
    lsave(d);
    return { ok: true };
  },
  // 課題ボード（ローカル版）
  async listIssues(studentId) {
    return load("cl_issues", []).filter(i => i.studentId === studentId)
      .sort((a, b) => (a.status === "cleared") - (b.status === "cleared") || b.createdAt.localeCompare(a.createdAt));
  },
  async saveIssue(i) {
    const all = load("cl_issues", []);
    const id = i.id || `i${Date.now()}`;
    const idx = all.findIndex(x => x.id === id);
    const row = { progress: 1, status: "new", foundWeek: 0, clearedWeek: null, note: "", ...i, id, createdAt: all[idx]?.createdAt || new Date().toISOString() };
    if (idx >= 0) all[idx] = row; else all.push(row);
    save("cl_issues", all);
    return { id };
  },
  async patchIssue(p) {
    const all = load("cl_issues", []);
    const idx = all.findIndex(x => x.id === p.id);
    if (idx >= 0) all[idx] = { ...all[idx], ...p };
    save("cl_issues", all);
    return { ok: true };
  },
  async deleteIssue(id) {
    save("cl_issues", load("cl_issues", []).filter(i => i.id !== id));
    return { ok: true };
  },
  // 以下はクラウド接続（Neon＋Blob）が必要な機能
  async listVideos() { return []; },
  async addVideo() { throw new Error("cloud_required"); },
  async patchVideo() { throw new Error("cloud_required"); },
  async deleteVideo() { throw new Error("cloud_required"); },
  async listReports() { return []; },
  async publishReport() { throw new Error("cloud_required"); },
};

export const CATEGORY_LABELS = { batting: "打", pitching: "投", fielding: "守" };
export const CATEGORY_FULL = { batting: "バッティング", pitching: "ピッチング", fielding: "守備" };
