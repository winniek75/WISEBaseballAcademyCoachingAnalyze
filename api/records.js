// 記録：対応キュー／選手カルテの取得・登録・状態変更・削除
import { getSql, ensureSchema, checkPin, noDb } from "./_db.js";

export default async function handler(req, res) {
  const sql = getSql();
  if (!sql) return noDb(res);
  if (!checkPin(req, res)) return;
  try {
    await ensureSchema(sql);

    if (req.method === "GET") {
      const { queue, studentId } = req.query;
      if (queue) {
        // 対応キュー：未対応・下書きの受信動画（新しい順）＋今週の返信数
        const rows = await sql`
          SELECT r.id, r.student_id AS "studentId", r.kind, r.category, r.status, r.note, r.tags,
                 r.created_at AS "createdAt", s.name, s.grade, s.uniform_no AS "uniformNo",
                 (SELECT max(r2.created_at) FROM records r2
                   WHERE r2.student_id = r.student_id AND r2.kind = 'reply') AS "lastReplyAt"
          FROM records r JOIN students s ON s.id = r.student_id
          WHERE r.kind = 'video_in' AND r.status <> 'done'
          ORDER BY r.created_at ASC`;
        const stats = await sql`
          SELECT
            (SELECT count(*)::int FROM records WHERE kind = 'reply'
              AND created_at > now() - interval '7 days') AS "weekReplies",
            (SELECT count(*)::int FROM records WHERE kind = 'video_in'
              AND created_at > date_trunc('month', now())) AS "monthVideos"`;
        return res.status(200).json({ queue: rows, stats: stats[0] });
      }
      if (studentId) {
        const rows = await sql`
          SELECT id, student_id AS "studentId", kind, category, status, note, body, tags,
                 created_at AS "createdAt"
          FROM records WHERE student_id = ${studentId}
          ORDER BY created_at DESC LIMIT 100`;
        return res.status(200).json(rows);
      }
      return res.status(400).json({ error: "queue_or_studentId_required" });
    }

    if (req.method === "POST") {
      const { id, studentId, kind, category = "", status = "open", note = "", body = "", tags = [] } = req.body || {};
      if (!studentId || !kind) return res.status(400).json({ error: "studentId_and_kind_required" });
      const rid = id || `r${Date.now()}`;
      await sql`INSERT INTO records (id, student_id, kind, category, status, note, body, tags)
        VALUES (${rid}, ${studentId}, ${kind}, ${category}, ${status}, ${note}, ${body}, ${JSON.stringify(tags)})`;
      return res.status(200).json({ id: rid });
    }

    if (req.method === "PATCH") {
      const { id, status, note, category } = req.body || {};
      if (!id) return res.status(400).json({ error: "id_required" });
      if (status !== undefined) await sql`UPDATE records SET status = ${status} WHERE id = ${id}`;
      if (note !== undefined) await sql`UPDATE records SET note = ${note} WHERE id = ${id}`;
      if (category !== undefined) await sql`UPDATE records SET category = ${category} WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    if (req.method === "DELETE") {
      const { id } = req.query;
      if (!id) return res.status(400).json({ error: "id_required" });
      await sql`DELETE FROM records WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "method_not_allowed" });
  } catch (e) {
    console.error("[records]", e);
    return res.status(500).json({ error: String(e?.message || e) });
  }
}
