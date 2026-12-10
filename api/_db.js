// Neon Postgres 接続とスキーマ（Vercelサーバーレス関数用の共通ヘルパー）
// 先頭が _ のファイルはAPIルートとして公開されない
import { neon } from "@neondatabase/serverless";

let schemaReady = false;

export function getSql() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL_UNPOOLED;
  if (!url) return null;
  return neon(url);
}

export async function ensureSchema(sql) {
  if (schemaReady) return;
  await sql`CREATE TABLE IF NOT EXISTS students (
    id         text PRIMARY KEY,
    name       text NOT NULL,
    grade      text NOT NULL DEFAULT '',
    uniform_no text NOT NULL DEFAULT '',
    tags       jsonb NOT NULL DEFAULT '[]',
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS records (
    id         text PRIMARY KEY,
    student_id text NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    kind       text NOT NULL,                 -- 'video_in'（受信動画）| 'reply'（返信）
    category   text NOT NULL DEFAULT '',     -- batting / pitching / fielding
    status     text NOT NULL DEFAULT 'open', -- video_in: open / draft / done
    note       text NOT NULL DEFAULT '',     -- 保護者メモなど
    body       text NOT NULL DEFAULT '',     -- 返信本文
    tags       jsonb NOT NULL DEFAULT '[]',
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS records_student_idx ON records(student_id, created_at DESC)`;
  schemaReady = true;
}

// 共有PIN（環境変数 APP_PIN を設定した場合のみ有効）
export function checkPin(req, res) {
  const pin = process.env.APP_PIN;
  if (!pin) return true;
  if ((req.headers["x-app-pin"] || "") === pin) return true;
  res.status(401).json({ error: "pin_required" });
  return false;
}

export function noDb(res) {
  res.status(503).json({ error: "db_not_configured" });
}
