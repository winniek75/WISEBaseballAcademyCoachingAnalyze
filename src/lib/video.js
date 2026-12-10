// 動画の実フレームレート検出と、フレーム単位の正確なコマ送り
// （従来は一律1/30秒送りだったため、60fps動画では2コマ飛んでいた）

export const COMMON_FPS = [24, 25, 30, 50, 60, 120];

// requestVideoFrameCallback で再生中のフレーム間隔を測り、実fpsを推定する。
// 1つの <video> 要素に1回だけ attach する（src が変わっても有効）。
export function attachFpsDetector(video, onFps) {
  if (!video || video._wiseFpsAttached) return;
  if (!("requestVideoFrameCallback" in HTMLVideoElement.prototype)) return;
  video._wiseFpsAttached = true;
  let samples = [];
  let reported = 0;
  const cb = (_now, meta) => {
    samples.push(meta.mediaTime);
    if (samples.length > 14) {
      const deltas = [];
      for (let i = 1; i < samples.length; i++) {
        const d = samples[i] - samples[i - 1];
        if (d > 0.003 && d < 0.2) deltas.push(d); // シーク等の異常値を除外
      }
      if (deltas.length >= 8) {
        deltas.sort((a, b) => a - b);
        const med = deltas[Math.floor(deltas.length / 2)];
        const est = 1 / med;
        let best = COMMON_FPS[0];
        COMMON_FPS.forEach(f => { if (Math.abs(f - est) < Math.abs(best - est)) best = f; });
        if (best !== reported) { reported = best; onFps?.(best); }
      }
      samples = samples.slice(-6);
    }
    try { video.requestVideoFrameCallback(cb); } catch { /* 要素破棄後 */ }
  };
  video.requestVideoFrameCallback(cb);
}

// フレーム格子に合わせたコマ送り（steps: ±1, ±5 など）
export function stepByFrame(video, fps, steps) {
  if (!video) return;
  video.pause();
  const f = Math.max(1, fps || 30);
  const cur = Math.round(video.currentTime * f);
  const t = (cur + steps) / f + 0.0001; // 境界ちょうどを避ける微小オフセット
  video.currentTime = Math.max(0, Math.min(video.duration || 0, t));
}
