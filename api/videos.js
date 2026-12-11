// 受信動画：アップロード済み動画のメタ情報・コーチ診断メモ・Claudeレビュー
import { getSql, ensureSchema, checkPin, noDb } from "./_db.js";

export default async function handler(req, res) {
  const sql = getSql();
  if (!sql) return noDb(res);
  if (!checkPin(req, res)) return;
  try {
    await ensureSchema(sql);

    if (req.method === "GET") {
      const { studentId, review } = req.query;
      if (review === "requested") {
        // Claudeレビュー待ちの動画一覧（Claude側が巡回で見る）
        const rows = await sql`
          SELECT v.id, v.student_id AS "studentId", v.week, v.url, v.filename, v.category,
                 v.coach_note AS "coachNote", v.review_status AS "reviewStatus",
                 v.created_at AS "createdAt", s.name, s.grade
          FROM videos v JOIN students s ON s.id = v.student_id
          WHERE v.review_status = 'requested'
          ORDER BY v.created_at ASC`;
        return res.status(200).json(rows);
      }
      if (studentId) {
        const rows = await sql`
          SELECT id, student_id AS "studentId", week, url, filename, category,
                 coach_note AS "coachNote", review_status AS "reviewStatus",
                 claude_review AS "claudeReview", reviewed_at AS "reviewedAt",
                 created_at AS "createdAt"
          FROM videos WHERE student_id = ${studentId}
          ORDER BY created_at DESC LIMIT 50`;
        return res.status(200).json(rows);
      }
      return res.status(400).json({ error: "studentId_or_review_required" });
    }

    if (req.method === "POST") {
      const { id, studentId, week = 0, url = "", filename = "", category = "batting", coachNote = "" } = req.body || {};
      if (!studentId) return res.status(400).json({ error: "studentId_required" });
      const vid = id || `v${Date.now()}`;
      await sql`INSERT INTO videos (id, student_id, week, url, filename, category, coach_note)
        VALUES (${vid}, ${studentId}, ${week}, ${url}, ${filename}, ${category}, ${coachNote})
        ON CONFLICT (id) DO UPDATE SET
          week = EXCLUDED.week, url = EXCLUDED.url, filename = EXCLUDED.filename,
          category = EXCLUDED.category, coach_note = EXCLUDED.coach_note`;
      return res.status(200).json({ id: vid });
    }

    if (req.method === "PATCH") {
      const { id, coachNote, reviewStatus, claudeReview, week, category } = req.body || {};
      if (!id) return res.status(400).json({ error: "id_required" });
      if (coachNote !== undefined) await sql`UPDATE videos SET coach_note = ${coachNote} WHERE id = ${id}`;
      if (reviewStatus !== undefined) await sql`UPDATE videos SET review_status = ${reviewStatus} WHERE id = ${id}`;
      if (week !== undefined) await sql`UPDATE videos SET week = ${week} WHERE id = ${id}`;
      if (category !== undefined) await sql`UPDATE videos SET category = ${category} WHERE id = ${id}`;
      if (claudeReview !== undefined) {
        await sql`UPDATE videos SET claude_review = ${claudeReview}, review_status = 'done', reviewed_at = now() WHERE id = ${id}`;
      }
      return res.status(200).json({ ok: true });
    }

    if (req.method === "DELETE") {
      const { id } = req.query;
      if (!id) return res.status(400).json({ error: "id_required" });
      const rows = await sql`DELETE FROM videos WHERE id = ${id} RETURNING url`;
      // Blob上の実体も削除（トークンがある場合のみ）
      try {
        const { findBlobToken } = await import("./upload.js");
        const token = findBlobToken();
        if (rows[0]?.url && token) {
          const { del } = await import("@vercel/blob");
          await del(rows[0].url, { token });
        }
      } catch (e) { console.error("[videos] blob del", e); }
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "method_not_allowed" });
  } catch (e) {
    console.error("[videos]", e);
    return res.status(500).json({ error: String(e?.message || e) });
  }
}
