# Claudeセカンドオピニオン運用メモ

コーチがアプリで「🤖 Claudeにセカンドオピニオンを依頼」すると videos.review_status = 'requested' になる。
Claude（このチャット）は次の手順でレビューする：

1. 依頼一覧: `GET /api/videos?review=requested`（ヘッダ `x-app-pin` はAPP_PIN設定時のみ）
2. 各行の `url`（Vercel Blob）から動画をダウンロード → ffmpegでコマ抜き → 映像確認
3. `coachNote`（コーチの診断）と突き合わせ、以下を日本語で作成：
   - ✅ 同意できる点（映像上の根拠つき・秒数つき）
   - 🔄 別の解釈の可能性
   - ⚠ 見落とし候補
   - ✍ 保護者向け文案（そのまま使える形）
4. 書き戻し: `PATCH /api/videos` body `{ "id": "...", "claudeReview": "..." }`
   → review_status は自動で 'done' になり、アプリの「カルテ作成」画面に表示される

公開ページ: `GET /api/reports?token=xxx`（PIN不要）/ アプリ発行URL: `https://<host>/r/<token>`
