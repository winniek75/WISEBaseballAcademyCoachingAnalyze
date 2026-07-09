import { useState, useRef } from "react";
import { getVideo } from "../lib/videoStore";

const SPEEDS = [
  { label: "1/10", value: 0.1 }, { label: "1/4", value: 0.25 },
  { label: "1/2", value: 0.5 }, { label: "3/4", value: 0.75 }, { label: "等速", value: 1 },
];

// 2画面同期比較：お手本 vs 生徒、先週 vs 今週（Before/After）、元動画 vs 解説録画
export default function CompareView({ drills = [], mainSrc = null, recBlob = null }) {
  const [srcA, setSrcA] = useState(null);
  const [srcB, setSrcB] = useState(null);
  const [mirrorA, setMirrorA] = useState(false);
  const [mirrorB, setMirrorB] = useState(false);
  const [speed, setSpeedState] = useState(0.5);
  const [playing, setPlaying] = useState(false);
  const vA = useRef(null);
  const vB = useRef(null);
  const fA = useRef(null);
  const fB = useRef(null);

  const each = (fn) => [vA.current, vB.current].forEach(v => v && fn(v));

  const setSpeed = (s) => { setSpeedState(s); each(v => { v.playbackRate = s; }); };

  const togglePlay = async () => {
    if (playing) { each(v => v.pause()); setPlaying(false); }
    else {
      each(v => { v.playbackRate = speed; });
      try { await Promise.all([vA.current?.play(), vB.current?.play()]); } catch { /* noop */ }
      setPlaying(true);
    }
  };

  const stepBoth = (fwd) => {
    each(v => {
      v.pause();
      v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + (fwd ? 1 / 30 : -1 / 30)));
    });
    setPlaying(false);
  };

  const restart = () => { each(v => { v.pause(); v.currentTime = 0; }); setPlaying(false); };

  const nudge = (ref, fwd) => {
    const v = ref.current; if (!v) return;
    v.pause();
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + (fwd ? 1 / 30 : -1 / 30)));
  };

  const drillsWithVideo = drills.filter(d => d.videoKey);

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <div style={{ flex: 1, display: "flex", gap: 2, background: "#000", overflow: "hidden" }}>
        <Pane src={srcA} setSrc={setSrcA} videoRef={vA} fileRef={fA}
          mirror={mirrorA} setMirror={setMirrorA} title="A：お手本 / 先週 / 元動画"
          onNudge={fwd => nudge(vA, fwd)} onEnded={() => setPlaying(false)}
          drillsWithVideo={drillsWithVideo} mainSrc={mainSrc} recBlob={recBlob} />
        <Pane src={srcB} setSrc={setSrcB} videoRef={vB} fileRef={fB}
          mirror={mirrorB} setMirror={setMirrorB} title="B：生徒 / 今週 / 解説"
          onNudge={fwd => nudge(vB, fwd)} onEnded={() => setPlaying(false)}
          drillsWithVideo={drillsWithVideo} mainSrc={mainSrc} recBlob={recBlob} />
      </div>
      <div style={C.controls}>
        <button onClick={restart} style={C.ctrlBtn}>⏮ 最初から</button>
        <button onClick={() => stepBoth(false)} style={C.ctrlBtn}>-1f</button>
        <button onClick={togglePlay} disabled={!srcA && !srcB}
          style={{ ...C.ctrlBtn, minWidth: 100, fontWeight: 700, borderColor: playing ? "#ff4444" : "#00e676", color: playing ? "#ff4444" : "#00e676" }}>
          {playing ? "⏸ 同時停止" : "▶ 同時再生"}
        </button>
        <button onClick={() => stepBoth(true)} style={C.ctrlBtn}>+1f</button>
        <div style={{ width: 1, height: 24, background: "#21262d" }} />
        <span style={{ fontSize: 11, color: "#6e7681" }}>速度</span>
        {SPEEDS.map(s => (
          <button key={s.value} onClick={() => setSpeed(s.value)}
            style={{ ...C.ctrlBtn, minWidth: 44, borderColor: speed === s.value ? "#00e676" : "#30363d", color: speed === s.value ? "#00e676" : "#8b949e" }}>
            {s.label}
          </button>
        ))}
        <span style={{ fontSize: 10, color: "#6e7681", marginLeft: "auto" }}>
          💡 各動画の -1f/+1f でスイング開始位置を合わせてから同時再生
        </span>
      </div>
    </div>
  );
}

// トップレベル定義（CompareView内で定義すると再レンダリングごとに動画が再マウントされるため）
function Pane({ src, setSrc, videoRef, fileRef, mirror, setMirror, title, onNudge, onEnded, drillsWithVideo, mainSrc, recBlob }) {
  const pickSource = async (v) => {
    if (v === "file") { fileRef.current?.click(); return; }
    if (v === "main" && mainSrc) { setSrc(mainSrc); return; }
    if (v === "rec" && recBlob) { setSrc(URL.createObjectURL(recBlob)); return; }
    if (v.startsWith("drill:")) {
      const blob = await getVideo(v.slice(6));
      if (blob) setSrc(URL.createObjectURL(blob));
      else alert("動画が見つかりません。ドリルの編集から再アップロードしてください。");
    }
  };
  return (
    <div style={C.pane}>
      <div style={C.paneHead}>
        <span style={{ fontSize: 11, fontWeight: 700, color: "#00e676", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title}</span>
        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
          {src && (
            <>
              <button onClick={() => onNudge(false)} style={C.miniBtn} title="この動画だけ1コマ戻す（頭出し調整）">-1f</button>
              <button onClick={() => onNudge(true)} style={C.miniBtn} title="この動画だけ1コマ進める（頭出し調整）">+1f</button>
              <button onClick={() => setMirror(!mirror)}
                style={{ ...C.miniBtn, color: mirror ? "#00e676" : "#8b949e", borderColor: mirror ? "#00e676" : "#30363d" }}>⇋ 反転</button>
            </>
          )}
          <select value="" onChange={e => { pickSource(e.target.value); e.target.value = ""; }} style={C.select}>
            <option value="" disabled>📂 動画を選ぶ…</option>
            <option value="file">💻 ファイルから</option>
            {mainSrc && <option value="main">🎬 分析中の動画</option>}
            {recBlob && <option value="rec">🎙 解説録画（直近）</option>}
            {drillsWithVideo.length > 0 && (
              <optgroup label="📚 ドリルのお手本">
                {drillsWithVideo.map(d => <option key={d.id} value={`drill:${d.videoKey}`}>{d.name}</option>)}
              </optgroup>
            )}
          </select>
        </div>
      </div>
      <div style={C.paneBody}>
        {src ? (
          <video ref={videoRef} src={src} playsInline preload="auto" onEnded={onEnded}
            style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", transform: mirror ? "scaleX(-1)" : "none" }} />
        ) : (
          <div onClick={() => fileRef.current?.click()} style={C.empty}>
            <div style={{ fontSize: 32, marginBottom: 8 }}>🎬</div>
            <div style={{ fontSize: 12, color: "#8b949e" }}>クリックして動画を選択</div>
          </div>
        )}
      </div>
      <input ref={fileRef} type="file" accept="video/*" style={{ display: "none" }}
        onChange={e => { const f = e.target.files[0]; if (f) setSrc(URL.createObjectURL(f)); e.target.value = ""; }} />
    </div>
  );
}

const C = {
  pane: { flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 },
  paneHead: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 10px", background: "#0d1117", borderBottom: "1px solid #21262d" },
  paneBody: { flex: 1, display: "flex", alignItems: "center", justifyContent: "center", background: "#000", overflow: "hidden" },
  empty: { border: "2px dashed #30363d", borderRadius: 12, padding: "36px 44px", textAlign: "center", cursor: "pointer" },
  miniBtn: { background: "transparent", border: "1px solid #30363d", borderRadius: 5, padding: "3px 8px", color: "#8b949e", cursor: "pointer", fontSize: 10, fontFamily: "inherit", fontWeight: 600 },
  select: { background: "#161b22", border: "1px solid #30363d", borderRadius: 5, padding: "3px 6px", color: "#c9d1d9", fontSize: 10, fontFamily: "inherit", fontWeight: 600, cursor: "pointer", maxWidth: 150 },
  controls: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", background: "#0d1117", borderTop: "1px solid #21262d", padding: "10px 14px", flexShrink: 0 },
  ctrlBtn: { background: "transparent", border: "1px solid #30363d", borderRadius: 6, padding: "5px 10px", color: "#8b949e", cursor: "pointer", fontSize: 12, fontFamily: "inherit", fontWeight: 600, whiteSpace: "nowrap" },
};
