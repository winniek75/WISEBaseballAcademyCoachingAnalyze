// 保護者向け 成長カルテページ（/r/トークン で公開・PIN不要）
// 構成：①今週の変化（Before/After＋効いた練習） ②課題ボード（現在地） ③今週の処方箋
import { useEffect, useState } from "react";
import { fetchReportByToken } from "../lib/cloud";

const CSS = `
.pr-page{font-family:'Noto Sans JP',sans-serif;background:#f6f8fb;color:#1c2430;line-height:1.85;font-size:14.5px;min-height:100vh}
.pr-page *{margin:0;padding:0;box-sizing:border-box}
.pr-wrap{max-width:480px;margin:0 auto;background:#fff;min-height:100vh;box-shadow:0 0 40px rgba(0,20,45,.12)}
.pr-head{background:#001f3f;color:#fff;padding:20px 20px 18px}
.pr-brand{display:flex;align-items:center;gap:8px;margin-bottom:12px}
.pr-brand .mk{width:24px;height:24px;background:#ffc107;color:#001f3f;font-family:'Bebas Neue',sans-serif;font-size:16px;display:flex;align-items:center;justify-content:center;padding-top:2px}
.pr-brand span{font-family:'Bebas Neue',sans-serif;font-size:15px;letter-spacing:.08em}
.pr-head h1{font-size:20px;font-weight:900}
.pr-head .meta{font-size:12px;color:#9db5d1;margin-top:4px}
.pr-head .meta b{color:#ffc107;font-family:'Bebas Neue',sans-serif;font-size:14px;font-weight:400}
.pr-sec{padding:20px 18px 4px}
.pr-t{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:900;letter-spacing:.14em;color:#001f3f;margin-bottom:11px}
.pr-t::after{content:'';flex:1;height:2px;background:linear-gradient(90deg,#ffc107,transparent)}
.pr-note{font-size:11px;color:#5a6a7e;margin:-7px 0 11px}
.pr-hero{border:2px solid var(--hc,#1e9e5a);border-radius:14px;overflow:hidden}
.pr-hero .bar{background:var(--hc,#1e9e5a);color:#fff;font-size:12.5px;font-weight:900;padding:7px 14px;letter-spacing:.06em}
.pr-hero .in{padding:14px}
.pr-ba{display:flex;gap:8px;margin:2px 0 6px}
.pr-ba .cell{flex:1;min-width:0}
.pr-ba .ph{aspect-ratio:3/4;background:#00152b;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#7b92ad;font-size:10.5px;text-align:center;line-height:1.5;overflow:hidden}
.pr-ba .ph img{width:100%;height:100%;object-fit:cover}
.pr-ba .cell.after .ph{outline:2px solid #1e9e5a;outline-offset:-2px}
.pr-ba .lb{text-align:center;font-size:10.5px;font-weight:900;margin-top:4px;color:#5a6a7e}
.pr-ba .cell.after .lb{color:#1e9e5a}
.pr-chain{background:#eaf7f0;border-radius:9px;padding:10px 12px;font-size:12px;margin-top:8px;white-space:pre-wrap}
.pr-chain b{color:#1e9e5a}
.pr-board{display:grid;gap:8px}
.pr-issue{border:1px solid #e3e8ef;border-radius:11px;padding:12px 14px}
.pr-issue .top{display:flex;align-items:center;gap:8px}
.pr-issue .nm{font-weight:900;font-size:13.5px;flex:1}
.pr-chip{font-size:10px;font-weight:900;border-radius:20px;padding:2px 10px;letter-spacing:.06em;flex-shrink:0}
.pr-chip.done{background:#eaf7f0;color:#1e9e5a}
.pr-chip.doing{background:#fff6e0;color:#b97800}
.pr-chip.new{background:#e9f2fc;color:#1565c0}
.pr-dots{display:flex;gap:3px;margin-top:7px}
.pr-dots i{height:5px;flex:1;border-radius:3px;background:#e7ecf3}
.pr-dots i.on{background:#1e9e5a}
.pr-dots i.half{background:#ffc107}
.pr-issue .sub{font-size:11px;color:#5a6a7e;margin-top:5px}
.pr-issue.closed{background:#fbfdfc}
.pr-issue.closed .nm{color:#5a6a7e;font-weight:700}
.pr-rx{border:1px solid #e3e8ef;border-left:4px solid #ffc107;border-radius:10px;padding:14px 15px;margin-bottom:10px}
.pr-rx .q{font-size:10.5px;font-weight:900;color:#001f3f;letter-spacing:.1em;margin-bottom:2px}
.pr-rx .q::before{content:'';display:inline-block;width:7px;height:7px;background:#ffc107;margin-right:6px;border-radius:1px}
.pr-rx p{font-size:12.5px;margin-bottom:9px;white-space:pre-wrap}
.pr-drill{display:flex;align-items:center;gap:10px;background:#f6f8fb;border-radius:8px;padding:9px 11px;margin:4px 0 9px}
.pr-drill .nm{font-weight:900;font-size:12.5px}
.pr-drill .rep{font-size:10.5px;color:#5a6a7e}
.pr-drill a{margin-left:auto;background:#001f3f;color:#fff;text-decoration:none;border-radius:16px;padding:6px 12px;font-size:10.5px;font-weight:700;flex-shrink:0}
.pr-drill a::before{content:'▶ ';color:#ffc107;font-size:8px}
.pr-clear{background:#e9f2fc;border-radius:8px;padding:8px 11px;font-size:11.5px;white-space:pre-wrap}
.pr-clear b{color:#1565c0}
.pr-cta{margin:24px 16px 0;background:linear-gradient(135deg,#001f3f,#0a3563);border-radius:14px;padding:20px;color:#fff;text-align:center}
.pr-cta h3{font-size:15.5px;font-weight:900;line-height:1.6}
.pr-cta p{font-size:11.5px;color:#b9cbe2;margin:7px 0 0}
.pr-foot{text-align:center;padding:22px;font-size:10.5px;color:#5a6a7e}
.pr-foot .en{font-family:'Bebas Neue',sans-serif;font-size:13px;letter-spacing:.15em;color:#001f3f}
.pr-video{width:100%;border-radius:8px;background:#00152b;margin:2px 0 6px}
`;

const STATUS_CHIP = {
  doing: { cls: "doing", label: "とりくみ中" },
  new: { cls: "new", label: "今週みつかった課題" },
  cleared: { cls: "done", label: "クリア" },
};

export default function ParentReport({ token }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetchReportByToken(token).then(setData).catch(e => setErr(e.message));
  }, [token]);

  if (err) {
    return (
      <div className="pr-page"><style>{CSS}</style>
        <div className="pr-wrap" style={{ padding: 40, textAlign: "center" }}>
          <p style={{ fontWeight: 900 }}>ページが見つかりません</p>
          <p style={{ fontSize: 12, color: "#5a6a7e", marginTop: 8 }}>リンクをもう一度ご確認ください。</p>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="pr-page"><style>{CSS}</style>
        <div className="pr-wrap" style={{ padding: 40, textAlign: "center", color: "#5a6a7e" }}>読み込み中…</div>
      </div>
    );
  }

  const issues = Array.isArray(data.issues) ? data.issues : [];
  const open = issues.filter(i => i.status !== "cleared");
  const closed = issues.filter(i => i.status === "cleared");
  const rx = data.rx || {};
  const drills = Array.isArray(rx.drills) ? rx.drills : [];
  const cleared = data.changeKind === "cleared";
  const d = data.reportDate ? new Date(data.reportDate) : new Date();
  const dateStr = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  const firstName = (data.name || "").split(/[ 　]/).pop() || data.name;

  return (
    <div className="pr-page"><style>{CSS}</style>
      <div className="pr-wrap">
        <div className="pr-head">
          <div className="pr-brand"><div className="mk">W</div><span>WISE BASEBALL ACADEMY</span></div>
          <h1>{firstName}くんの成長カルテ</h1>
          <div className="meta"><b>WEEK {data.week}</b>　{dateStr}</div>
        </div>

        {(data.changeTitle || data.changeBody) && (
          <div className="pr-sec">
            <div className="pr-t">今週の変化</div>
            <div className="pr-hero" style={{ "--hc": cleared ? "#1e9e5a" : "#b97800" }}>
              <div className="bar">{cleared ? "🎉 課題クリア！" : "📈 今週の成長"} {data.changeTitle}</div>
              <div className="in">
                {(data.beforeUrl || data.afterUrl) && (
                  <div className="pr-ba">
                    <div className="cell">
                      <div className="ph">{data.beforeUrl ? <img src={data.beforeUrl} alt="before" /> : "BEFORE"}</div>
                      <div className="lb">BEFORE{data.beforeLabel ? `（${data.beforeLabel}）` : ""}</div>
                    </div>
                    <div className="cell after">
                      <div className="ph">{data.afterUrl ? <img src={data.afterUrl} alt="after" /> : "AFTER"}</div>
                      <div className="lb">AFTER{data.afterLabel ? `（${data.afterLabel}）` : ""}</div>
                    </div>
                  </div>
                )}
                {data.changeBody && <div className="pr-chain"><b>効いた練習：</b>{data.changeBody}</div>}
              </div>
            </div>
          </div>
        )}

        {issues.length > 0 && (
          <div className="pr-sec">
            <div className="pr-t">課題ボード（現在地）</div>
            <div className="pr-note">これまでに取り組んだ課題と、いまの状態です</div>
            <div className="pr-board">
              {open.map(i => {
                const chip = STATUS_CHIP[i.status] || STATUS_CHIP.doing;
                return (
                  <div className="pr-issue" key={i.id || i.name}>
                    <div className="top"><span className="nm">{i.name}</span><span className={`pr-chip ${chip.cls}`}>{chip.label}</span></div>
                    <div className="pr-dots">
                      {[1, 2, 3, 4].map(n => (
                        <i key={n} className={n < (i.progress || 1) ? "on" : n === (i.progress || 1) ? "half" : ""} />
                      ))}
                    </div>
                    {i.note && <div className="sub">{i.note}</div>}
                  </div>
                );
              })}
              {closed.map(i => (
                <div className="pr-issue closed" key={i.id || i.name}>
                  <div className="top">
                    <span className="nm">{i.name}</span>
                    <span className="pr-chip done">✓ {i.clearedWeek ? `${i.clearedWeek}週でクリア` : "クリア済み"}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {(rx.issue || drills.length > 0) && (
          <div className="pr-sec">
            <div className="pr-t">今週の処方箋</div>
            <div className="pr-rx">
              {rx.issue && (<><div className="q">なにが課題？</div><p>{rx.issue}</p></>)}
              {rx.risk && (<><div className="q">ほうっておくと？</div><p>{rx.risk}</p></>)}
              {drills.length > 0 && (
                <>
                  <div className="q">今週やること</div>
                  {drills.map((dr, i) => (
                    <div className="pr-drill" key={i}>
                      <div><div className="nm">{dr.name}</div>{dr.reps && <div className="rep">{dr.reps}</div>}</div>
                      {dr.url && <a href={dr.url} target="_blank" rel="noreferrer">お手本</a>}
                    </div>
                  ))}
                </>
              )}
              {rx.clear && (
                <>
                  <div className="q">クリアの目安</div>
                  <div className="pr-clear">{rx.clear}{rx.filming ? `\n📷 撮影：${rx.filming}` : ""}</div>
                </>
              )}
            </div>
          </div>
        )}

        <div className="pr-cta">
          <h3>課題が見つかる。直る。次が見える。</h3>
          <p>この成長カルテが、毎週LINEに届きます。</p>
        </div>

        <div className="pr-foot">
          <div className="en">WISE BASEBALL ACADEMY</div>
          オンラインコーチング・LINEで動画を送るだけ
        </div>
      </div>
    </div>
  );
}
