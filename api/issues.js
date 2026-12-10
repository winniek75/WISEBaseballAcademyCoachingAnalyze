// 課題ボード：選手ごとの課題（新規／とりくみ中／クリア済み）と進捗
import { getSql, ensureSchema, checkPin, noDb } from "./_db.js";

export default async function handler(req, res) {
  const sql = getSql();
  if (!sql) return noDb(res);
  if (!checkPin(req, res)) return;
  try {
    await ensureSchema(sql);

    if (req.method === "GET") {
      const { studentId } = req.query;
      if (!studentId) return res.status(400).json({ error: "studentId_required" });
      const rows = await sql`
        SELECT id, student_id AS "studentId", name, status, progress,
               found_week AS "foundWeek", cleared_week AS "clearedWeek", note,
               created_at AS "createdAt"
        FROM issues WHERE student_id = ${studentId}
        ORDER BY (status = 'cleared') ASC, created_at DESC`;
      return res.status(200).json(rows);
    }

    if (req.method === "POST") {
      const { id, studentId, name, status = "new", progress = 1, foundWeek = 0, clearedWeek = null, note = "" } = req.body || {};
      if (!studentId || !name) return res.status(400).json({ error: "studentId_and_name_required" });
      const iid = id || `i${Date.now()}`;
      await sql`INSERT INTO issues (id, student_id, name, status, progress, found_week, cleared_week, note)
        VALUES (${iid}, ${studentId}, ${name}, ${status}, ${progress}, ${foundWeek}, ${clearedWeek}, ${note})
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name, status = EXCLUDED.status, progress = EXCLUDED.progress,
          found_week = EXCLUDED.found_week, cleared_week = EXCLUDED.cleared_week, note = EXCLUDED.note`;
      return res.status(200).json({ id: iid });
    }

    if (req.method === "PATCH") {
      const { id, name, status, progress, foundWeek, clearedWeek, note } = req.body || {};
      if (!id) return res.status(400).json({ error: "id_required" });
      if (name !== undefined) await sql`UPDATE issues SET name = ${name} WHERE id = ${id}`;
      if (status !== undefined) await sql`UPDATE issues SET status = ${status} WHERE id = ${id}`;
      if (progress !== undefined) await sql`UPDATE issues SET progress = ${progress} WHERE id = ${id}`;
      if (foundWeek !== undefined) await sql`UPDATE issues SET found_week = ${foundWeek} WHERE id = ${id}`;
      if (clearedWeek !== undefined) await sql`UPDATE issues SET cleared_week = ${clearedWeek} WHERE id = ${id}`;
      if (note !== undefined) await sql`UPDATE issues SET note = ${note} WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    if (req.method === "DELETE") {
      const { id } = req.query;
      if (!id) return res.status(400).json({ error: "id_required" });
      await sql`DELETE FROM issues WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "method_not_allowed" });
  } catch (e) {
    console.error("[issues]", e);
    return res.status(500).json({ error: String(e?.message || e) });
  }
}
