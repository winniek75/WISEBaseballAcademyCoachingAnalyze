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
  // 受信動画（Blob保管）＋コーチ診断メモ＋Claudeセカンドオピニオン
  await sql`CREATE TABLE IF NOT EXISTS videos (
    id            text PRIMARY KEY,
    student_id    text NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    week          int  NOT NULL DEFAULT 0,
    url           text NOT NULL DEFAULT '',      -- Blob動画URL
    filename      text NOT NULL DEFAULT '',
    category      text NOT NULL DEFAULT 'batting',
    coach_note    text NOT NULL DEFAULT '',      -- コーチの診断メモ
    review_status text NOT NULL DEFAULT 'none',  -- none / requested / done
    claude_review text NOT NULL DEFAULT '',      -- Claudeの診断メモ
    reviewed_at   timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS videos_student_idx ON videos(student_id, created_at DESC)`;
  // 課題ボード（選手ごとの課題と進捗）
  await sql`CREATE TABLE IF NOT EXISTS issues (
    id           text PRIMARY KEY,
    student_id   text NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    name         text NOT NULL,
    status       text NOT NULL DEFAULT 'doing', -- new / doing / cleared
    progress     int  NOT NULL DEFAULT 1,       -- 1〜4
    found_week   int  NOT NULL DEFAULT 0,
    cleared_week int,
    note         text NOT NULL DEFAULT '',
    created_at   timestamptz NOT NULL DEFAULT now()
  )`;
  // 保護者向け成長カルテページ（トークンURLで公開）
  await sql`CREATE TABLE IF NOT EXISTS reports (
    id              text PRIMARY KEY,
    student_id      text NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    token           text UNIQUE NOT NULL,
    week            int  NOT NULL DEFAULT 0,
    report_date     date NOT NULL DEFAULT CURRENT_DATE,
    change_title    text NOT NULL DEFAULT '',   -- 今週の変化（見出し）
    change_body     text NOT NULL DEFAULT '',   -- 効いた練習→変化→効果の因果
    change_kind     text NOT NULL DEFAULT 'progress', -- cleared（課題クリア）/ progress
    before_url      text NOT NULL DEFAULT '',
    before_label    text NOT NULL DEFAULT '',
    after_url       text NOT NULL DEFAULT '',
    after_label     text NOT NULL DEFAULT '',
    rx              jsonb NOT NULL DEFAULT '{}', -- {issue,risk,drills:[{name,reps,url}],clear,filming}
    issues_snapshot jsonb NOT NULL DEFAULT '[]', -- 発行時点の課題ボード
    created_at      timestamptz NOT NULL DEFAULT now()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS reports_student_idx ON reports(student_id, created_at DESC)`;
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
