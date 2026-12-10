// 選手：一覧（最新記録・未対応数つき）／登録／更新／削除
import { getSql, ensureSchema, checkPin, noDb } from "./_db.js";

export default async function handler(req, res) {
  const sql = getSql();
  if (!sql) return noDb(res);
  if (!checkPin(req, res)) return;
  try {
    await ensureSchema(sql);

    if (req.method === "GET") {
      const rows = await sql`
        SELECT s.id, s.name, s.grade, s.uniform_no AS "uniformNo", s.tags, s.created_at AS "createdAt",
          (SELECT count(*)::int FROM records r WHERE r.student_id = s.id AND r.kind = 'video_in' AND r.status <> 'done') AS "openCount",
          (SELECT max(r.created_at) FROM records r WHERE r.student_id = s.id) AS "lastAt"
        FROM students s ORDER BY s.name`;
      return res.status(200).json(rows);
    }

    if (req.method === "POST") {
      const { id, name, grade = "", uniformNo = "", tags = [] } = req.body || {};
      if (!name?.trim()) return res.status(400).json({ error: "name_required" });
      const sid = id || `s${Date.now()}`;
      await sql`INSERT INTO students (id, name, grade, uniform_no, tags)
        VALUES (${sid}, ${name.trim()}, ${grade}, ${String(uniformNo)}, ${JSON.stringify(tags)})
        ON CONFLICT (id) DO UPDATE SET name = ${name.trim()}, grade = ${grade},
          uniform_no = ${String(uniformNo)}, tags = ${JSON.stringify(tags)}`;
      return res.status(200).json({ id: sid });
    }

    if (req.method === "DELETE") {
      const { id } = req.query;
      if (!id) return res.status(400).json({ error: "id_required" });
      await sql`DELETE FROM students WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "method_not_allowed" });
  } catch (e) {
    console.error("[students]", e);
    return res.status(500).json({ error: String(e?.message || e) });
  }
}
