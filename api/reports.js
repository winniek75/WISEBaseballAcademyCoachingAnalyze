// 成長カルテページ：発行・一覧・公開取得（?token= は保護者向けでPIN不要）
import { getSql, ensureSchema, checkPin, noDb } from "./_db.js";
import { randomBytes } from "node:crypto";

export default async function handler(req, res) {
  const sql = getSql();
  if (!sql) return noDb(res);
  try {
    await ensureSchema(sql);

    if (req.method === "GET") {
      const { token, studentId } = req.query;
      if (token) {
        // 保護者向け公開ページ用（PIN不要・トークンを知っている人のみ）
        const rows = await sql`
          SELECT r.id, r.week, r.report_date AS "reportDate",
                 r.change_title AS "changeTitle", r.change_body AS "changeBody",
                 r.change_kind AS "changeKind",
                 r.before_url AS "beforeUrl", r.before_label AS "beforeLabel",
                 r.after_url AS "afterUrl", r.after_label AS "afterLabel",
                 r.rx, r.issues_snapshot AS "issues",
                 s.name, s.grade,
                 (SELECT count(*)::int FROM reports r2 WHERE r2.student_id = r.student_id) AS "totalReports"
          FROM reports r JOIN students s ON s.id = r.student_id
          WHERE r.token = ${token} LIMIT 1`;
        if (!rows.length) return res.status(404).json({ error: "not_found" });
        return res.status(200).json(rows[0]);
      }
      if (!checkPin(req, res)) return;
      if (studentId) {
        const rows = await sql`
          SELECT id, token, week, report_date AS "reportDate", change_title AS "changeTitle",
                 created_at AS "createdAt"
          FROM reports WHERE student_id = ${studentId}
          ORDER BY created_at DESC LIMIT 60`;
        return res.status(200).json(rows);
      }
      return res.status(400).json({ error: "token_or_studentId_required" });
    }

    if (!checkPin(req, res)) return;

    if (req.method === "POST") {
      const {
        studentId, week = 0, changeTitle = "", changeBody = "", changeKind = "progress",
        beforeUrl = "", beforeLabel = "", afterUrl = "", afterLabel = "",
        rx = {}, issues = [],
      } = req.body || {};
      if (!studentId) return res.status(400).json({ error: "studentId_required" });
      const id = `rep${Date.now()}`;
      const token = randomBytes(9).toString("base64url"); // 12文字の推測不能トークン
      await sql`INSERT INTO reports
        (id, student_id, token, week, change_title, change_body, change_kind,
         before_url, before_label, after_url, after_label, rx, issues_snapshot)
        VALUES (${id}, ${studentId}, ${token}, ${week}, ${changeTitle}, ${changeBody}, ${changeKind},
          ${beforeUrl}, ${beforeLabel}, ${afterUrl}, ${afterLabel},
          ${JSON.stringify(rx)}, ${JSON.stringify(issues)})`;
      return res.status(200).json({ id, token });
    }

    if (req.method === "DELETE") {
      const { id } = req.query;
      if (!id) return res.status(400).json({ error: "id_required" });
      await sql`DELETE FROM reports WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "method_not_allowed" });
  } catch (e) {
    console.error("[reports]", e);
    return res.status(500).json({ error: String(e?.message || e) });
  }
}
