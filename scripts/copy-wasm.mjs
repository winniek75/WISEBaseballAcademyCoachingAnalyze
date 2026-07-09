// MediaPipe の wasm を public/ にコピーして同一オリジンで配信する。
// vercel.json の COEP: require-corp（ffmpeg.wasm 用）と共存させるための措置。
import { cpSync, mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const src = join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const dest = join(root, "public", "mediapipe-wasm");

if (!existsSync(src)) {
  console.warn("[copy-wasm] @mediapipe/tasks-vision が見つかりません。npm install を先に実行してください。");
  process.exit(0);
}
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log("[copy-wasm] MediaPipe wasm -> public/mediapipe-wasm コピー完了");
