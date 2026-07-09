// 初期データ：ドリルライブラリ / 自動評価ルール / 定型文
// すべてアプリ内で編集可能（localStorageに保存され、この初期値は初回のみ使用）

export const ALL_TAGS = [
  "トップ", "体重移動", "軸", "体幹", "下半身", "肘",
  "ミート", "フォロースルー", "スローイング", "守備", "室内OK",
];

export const DEFAULT_DRILLS = [
  { id: "d1", name: "トップ作りドリル（壁立ち）", reps: "×20", tags: ["トップ", "室内OK"], note: "壁に背をつけてトップの形を作る。手の位置は肩より上。", videoUrl: "" },
  { id: "d2", name: "ティー打撃（高め）", reps: "×30", tags: ["ミート"], note: "高めのコースを意識してレベルスイング。", videoUrl: "" },
  { id: "d3", name: "体幹プランク", reps: "30秒×3", tags: ["体幹", "室内OK"], note: "お尻が上がったり落ちたりしないように一直線をキープ。", videoUrl: "" },
  { id: "d4", name: "シャドースイング（鏡チェック）", reps: "×20", tags: ["軸", "トップ", "室内OK"], note: "鏡の前で頭の位置が動かないことを確認しながら。", videoUrl: "" },
  { id: "d5", name: "片足ステップ打ち", reps: "×15", tags: ["体重移動", "下半身"], note: "軸足に体重を乗せてからステップ。突っ込み防止。", videoUrl: "" },
  { id: "d6", name: "タオルシャドーピッチング", reps: "×20", tags: ["肘", "スローイング", "室内OK"], note: "肘の高さを意識。タオルの先が最後に走る感覚。", videoUrl: "" },
  { id: "d7", name: "スクワットジャンプ", reps: "10回×2", tags: ["下半身", "体幹", "室内OK"], note: "着地はつま先→かかとの順で静かに。", videoUrl: "" },
  { id: "d8", name: "ネットスロー（近距離フォーム確認）", reps: "×20", tags: ["スローイング", "肘"], note: "距離より形を優先。肘が下がらないこと。", videoUrl: "" },
  { id: "d9", name: "素振り（フォロースルー意識）", reps: "×30", tags: ["フォロースルー", "軸"], note: "振り切った後に3秒静止できるバランスで。", videoUrl: "" },
  { id: "d10", name: "股関節ストレッチ", reps: "各30秒", tags: ["下半身", "室内OK"], note: "毎日の練習前後に。可動域が広がると体重移動が楽になる。", videoUrl: "" },
];

// 自動評価ルール：計測値(metric)がしきい値(threshold)を op 方向に超えたら課題として提案
// コーチが画面上で しきい値・コメント文・提案ドリルタグ を編集できる
export const METRIC_DEFS = [
  { key: "headSwayPct", label: "頭の横ブレ", unit: "%（身長比）", scope: "scan" },
  { key: "hipSwayPct", label: "腰の横ブレ", unit: "%（身長比）", scope: "scan" },
  { key: "spineTiltMaxDeg", label: "上体の傾き(最大)", unit: "°", scope: "scan" },
  { key: "shoulderTiltMaxDeg", label: "肩ラインの傾き(最大)", unit: "°", scope: "scan" },
  { key: "elbowMinDeg", label: "肘の最小角度", unit: "°", scope: "scan" },
  { key: "kneeMinDeg", label: "膝の最小角度", unit: "°", scope: "scan" },
];

export const DEFAULT_RULES = [
  { id: "r1", enabled: true, metric: "headSwayPct", op: ">", threshold: 12, label: "頭のブレ", comment: "スイング中に頭が左右に動いています。軸を一本イメージして、頭の位置をキープしましょう。", drillTags: ["軸", "体幹"] },
  { id: "r2", enabled: true, metric: "hipSwayPct", op: ">", threshold: 18, label: "突っ込み", comment: "体重移動のときに前へ突っ込み気味です。軸足にしっかり体重を乗せてからステップしましょう。", drillTags: ["体重移動", "下半身"] },
  { id: "r3", enabled: true, metric: "spineTiltMaxDeg", op: ">", threshold: 28, label: "上体の傾き", comment: "上体が大きく傾く瞬間があります。背筋を伸ばして回転する意識を持ちましょう。", drillTags: ["体幹", "軸"] },
  { id: "r4", enabled: true, metric: "shoulderTiltMaxDeg", op: ">", threshold: 25, label: "肩の傾き", comment: "肩のラインが大きく崩れています。トップの位置と肩の水平を確認しましょう。", drillTags: ["トップ", "軸"] },
  { id: "r5", enabled: true, metric: "elbowMinDeg", op: "<", threshold: 55, label: "肘の窮屈さ", comment: "肘のたたみが強く窮屈になっています。腕をもう少し楽に使いましょう。", drillTags: ["肘"] },
  { id: "r6", enabled: true, metric: "kneeMinDeg", op: "<", threshold: 95, label: "重心の沈み", comment: "膝が深く曲がって重心が沈みすぎています。下半身の強さと姿勢を両立させましょう。", drillTags: ["下半身", "体幹"] },
];

export const GOOD_POINT_PRESETS = [
  "体重移動のタイミングが前回より良くなっています",
  "トップの位置が安定してきました",
  "振り切った後のバランスが良いです",
  "頭の位置がブレずにスイングできています",
  "肘の高さがキープできています",
  "下半身を使ってスイングできています",
];

export const OPENING_PRESETS = [
  "動画ありがとうございます！確認しました👍",
  "今週も動画ありがとうございます！しっかり見ました👍",
  "練習おつかれさまです！動画確認しました👍",
];

export const CLOSING_PRESETS = [
  "また来週の動画、楽しみにしています💪",
  "無理せずコツコツ続けていきましょう！",
  "分からないことがあればいつでもLINEしてくださいね。",
];
