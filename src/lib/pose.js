// MediaPipe Pose による姿勢推定（すべてブラウザ内処理・動画は外部送信されない）
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

// ランドマーク番号（MediaPipe Pose 33点）
export const LM = {
  NOSE: 0,
  L_SHOULDER: 11, R_SHOULDER: 12,
  L_ELBOW: 13, R_ELBOW: 14,
  L_WRIST: 15, R_WRIST: 16,
  L_HIP: 23, R_HIP: 24,
  L_KNEE: 25, R_KNEE: 26,
  L_ANKLE: 27, R_ANKLE: 28,
};

const CONNECTIONS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
];

let landmarkerPromise = null;

const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

export function getLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      // wasm は public/ から同一オリジン配信（COEP: require-corp 対応）
      const fileset = await FilesetResolver.forVisionTasks("/mediapipe-wasm");
      // モデルは自前で fetch して buffer 渡し（COEP環境でのURL直読み失敗を回避）
      const resp = await fetch(MODEL_URL, { mode: "cors" });
      if (!resp.ok) throw new Error(`モデル取得に失敗 (HTTP ${resp.status})`);
      const modelAssetBuffer = new Uint8Array(await resp.arrayBuffer());
      const make = (delegate) => PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer, delegate },
        runningMode: "IMAGE", // シーク自由のため IMAGE モード
        numPoses: 1,
      });
      try {
        return await make("GPU");
      } catch (e) {
        console.warn("[pose] GPU初期化に失敗、CPUで再試行:", e);
        return await make("CPU");
      }
    })().catch((e) => {
      landmarkerPromise = null; // 失敗したら次回リトライ可能に
      throw e;
    });
  }
  return landmarkerPromise;
}

export async function detectFrame(video) {
  const lm = await getLandmarker();
  const result = lm.detect(video);
  return result?.landmarks?.[0] ?? null;
}

// ── 幾何ヘルパー ──────────────────────────────
function angleDeg(a, b, c) {
  // b を頂点とした ∠abc（度）
  const v1 = Math.atan2(a.y - b.y, a.x - b.x);
  const v2 = Math.atan2(c.y - b.y, c.x - b.x);
  let d = Math.abs((v2 - v1) * 180 / Math.PI);
  return Math.round(d > 180 ? 360 - d : d);
}

function mid(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function tiltFromHorizontalDeg(a, b) {
  return Math.round(Math.abs(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI));
}

function tiltFromVerticalDeg(a, b) {
  const h = Math.abs(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI);
  return Math.round(Math.abs(90 - h));
}

// 1フレーム分の計測値（現在フレーム表示用）
export function frameMetrics(lms) {
  if (!lms) return null;
  const g = (i) => lms[i];
  const shoulderTilt = tiltFromHorizontalDeg(g(LM.L_SHOULDER), g(LM.R_SHOULDER));
  const spineTilt = tiltFromVerticalDeg(mid(g(LM.L_HIP), g(LM.R_HIP)), mid(g(LM.L_SHOULDER), g(LM.R_SHOULDER)));
  return {
    elbowL: angleDeg(g(LM.L_SHOULDER), g(LM.L_ELBOW), g(LM.L_WRIST)),
    elbowR: angleDeg(g(LM.R_SHOULDER), g(LM.R_ELBOW), g(LM.R_WRIST)),
    kneeL: angleDeg(g(LM.L_HIP), g(LM.L_KNEE), g(LM.L_ANKLE)),
    kneeR: angleDeg(g(LM.R_HIP), g(LM.R_KNEE), g(LM.R_ANKLE)),
    shoulderTiltDeg: shoulderTilt,
    spineTiltDeg: spineTilt,
  };
}

// ── 動画全体スキャン ──────────────────────────
function seekTo(video, t) {
  return new Promise((resolve) => {
    const onSeek = () => { video.removeEventListener("seeked", onSeek); resolve(); };
    video.addEventListener("seeked", onSeek);
    video.currentTime = t;
  });
}

// 動画をサンプリングして全体指標を計測（頭・腰のブレ、角度の最大/最小）
export async function analyzeVideo(video, { samples = 24, onProgress } = {}) {
  const wasPaused = video.paused;
  const t0 = video.currentTime;
  video.pause();

  const dur = video.duration || 0;
  const frames = [];
  for (let i = 0; i < samples; i++) {
    const t = dur * (i + 0.5) / samples; // 端を避けて均等サンプリング
    await seekTo(video, t);
    let lms = null;
    try { lms = await detectFrame(video); } catch { /* 個別フレーム失敗は無視 */ }
    if (lms) frames.push({ t, lms });
    onProgress?.(Math.round(((i + 1) / samples) * 100));
  }

  await seekTo(video, t0);
  if (!wasPaused) { try { await video.play(); } catch { /* noop */ } }

  if (frames.length < Math.max(4, samples * 0.3)) {
    return { ok: false, reason: "人物を十分に検出できませんでした。全身が映る・明るい・真横または正面からの動画でお試しください。", detectRate: Math.round((frames.length / samples) * 100) };
  }

  // 身長スケール（鼻〜足首中点の距離の中央値）でブレ量を正規化
  const heights = frames.map(({ lms }) => {
    const ankleMid = mid(lms[LM.L_ANKLE], lms[LM.R_ANKLE]);
    return Math.hypot(lms[LM.NOSE].x - ankleMid.x, lms[LM.NOSE].y - ankleMid.y);
  }).sort((a, b) => a - b);
  const bodyH = heights[Math.floor(heights.length / 2)] || 0.7;

  const noseXs = frames.map(f => f.lms[LM.NOSE].x);
  const hipXs = frames.map(f => mid(f.lms[LM.L_HIP], f.lms[LM.R_HIP]).x);
  const perFrame = frames.map(f => frameMetrics(f.lms));

  // 各指標が「最も悪かった瞬間」を記録 → 自動マーカー（該当時刻へジャンプ＋部位に丸）に使う
  const median = (arr) => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)];
  const worstBy = (score) => {
    let best = 0;
    for (let i = 1; i < frames.length; i++) if (score(i) > score(best)) best = i;
    return best;
  };
  const mark = (i, p) => ({ t: frames[i].t, x: p.x, y: p.y });

  const medNose = median(noseXs);
  const iHead = worstBy(i => Math.abs(noseXs[i] - medNose));
  const medHip = median(hipXs);
  const iHip = worstBy(i => Math.abs(hipXs[i] - medHip));
  const iSpine = worstBy(i => perFrame[i].spineTiltDeg);
  const iShoulder = worstBy(i => perFrame[i].shoulderTiltDeg);
  const iElbow = worstBy(i => -Math.min(perFrame[i].elbowL, perFrame[i].elbowR));
  const iKneeMin = worstBy(i => -Math.min(perFrame[i].kneeL, perFrame[i].kneeR));
  const iKneeMax = worstBy(i => Math.min(perFrame[i].kneeL, perFrame[i].kneeR)); // 腰高（膝角度が大きい）用

  const elbowSide = perFrame[iElbow].elbowL <= perFrame[iElbow].elbowR ? LM.L_ELBOW : LM.R_ELBOW;
  const kneeMinSide = perFrame[iKneeMin].kneeL <= perFrame[iKneeMin].kneeR ? LM.L_KNEE : LM.R_KNEE;
  const kneeMaxSide = perFrame[iKneeMax].kneeL >= perFrame[iKneeMax].kneeR ? LM.L_KNEE : LM.R_KNEE;

  const shoulderMid = (i) => mid(frames[i].lms[LM.L_SHOULDER], frames[i].lms[LM.R_SHOULDER]);

  const kneeMinVal = Math.min(...perFrame.flatMap(m => [m.kneeL, m.kneeR]));

  const metrics = {
    headSwayPct: Math.round(((Math.max(...noseXs) - Math.min(...noseXs)) / bodyH) * 100),
    hipSwayPct: Math.round(((Math.max(...hipXs) - Math.min(...hipXs)) / bodyH) * 100),
    spineTiltMaxDeg: Math.max(...perFrame.map(m => m.spineTiltDeg)),
    shoulderTiltMaxDeg: Math.max(...perFrame.map(m => m.shoulderTiltDeg)),
    elbowMinDeg: Math.min(...perFrame.flatMap(m => [m.elbowL, m.elbowR])),
    kneeMinDeg: kneeMinVal,
  };

  // metric名 → {t（秒）, x, y（正規化座標）}
  // kneeMinDeg は「< しきい値（膝抜け）」と「> しきい値（腰高）」の両方のルールで使われるため、
  // 悪い方向が逆になる。マーカーは膝角度が最小の瞬間を基本とし、腰高用は kneeHighMarker を併記。
  const markers = {
    headSwayPct: mark(iHead, frames[iHead].lms[LM.NOSE]),
    hipSwayPct: mark(iHip, mid(frames[iHip].lms[LM.L_HIP], frames[iHip].lms[LM.R_HIP])),
    spineTiltMaxDeg: mark(iSpine, shoulderMid(iSpine)),
    shoulderTiltMaxDeg: mark(iShoulder, shoulderMid(iShoulder)),
    elbowMinDeg: mark(iElbow, frames[iElbow].lms[elbowSide]),
    kneeMinDeg: mark(iKneeMin, frames[iKneeMin].lms[kneeMinSide]),
    kneeMinDeg_high: mark(iKneeMax, frames[iKneeMax].lms[kneeMaxSide]),
  };

  return { ok: true, metrics, markers, detectRate: Math.round((frames.length / samples) * 100), sampled: frames.length };
}

// ── 骨格オーバーレイ描画 ──────────────────────
export function drawSkeleton(ctx, lms, w, h, { mirror = false } = {}) {
  if (!lms) return;
  const px = (p) => ({ x: (mirror ? 1 - p.x : p.x) * w, y: p.y * h });
  ctx.save();
  ctx.strokeStyle = "rgba(0,230,118,0.9)";
  ctx.lineWidth = Math.max(2, w / 400);
  CONNECTIONS.forEach(([a, b]) => {
    const p1 = px(lms[a]), p2 = px(lms[b]);
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
  });
  ctx.fillStyle = "#ffea00";
  Object.values(LM).forEach((i) => {
    const p = px(lms[i]);
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(3, w / 300), 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
}
