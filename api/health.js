// 接続確認：DBが設定済みか・PINが必要かを返す
import { getSql, ensureSchema } from "./_db.js";

export default async function handler(req, res) {
  const sql = getSql();
  if (!sql) return res.status(200).json({ db: false, pin: !!process.env.APP_PIN });
  try {
    await ensureSchema(sql);
    return res.status(200).json({ db: true, pin: !!process.env.APP_PIN });
  } catch (e) {
    console.error("[health]", e);
    return res.status(200).json({ db: false, pin: !!process.env.APP_PIN, error: String(e?.message || e) });
  }
}
