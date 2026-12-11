// 動画・画像のアップロード（Vercel Blobクライアントアップロード用トークン発行）
// サーバーレス関数の4.5MB制限を回避するため、ブラウザから直接Blobへ送る方式
import { handleUpload } from "@vercel/blob/client";

// ストア名によっては BLOB_READ_WRITE_TOKEN 以外の名前（<ストア名>_READ_WRITE_TOKEN）になるため両対応
export function findBlobToken() {
  if (process.env.BLOB_READ_WRITE_TOKEN) return process.env.BLOB_READ_WRITE_TOKEN;
  const key = Object.keys(process.env).find(k => k.endsWith("_READ_WRITE_TOKEN"));
  return key ? process.env[key] : null;
}

export default async function handler(req, res) {
  const token = findBlobToken();
  if (!token) {
    return res.status(503).json({ error: "blob_not_configured" });
  }
  try {
    const jsonResponse = await handleUpload({
      token,
      body: req.body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const pin = process.env.APP_PIN;
        if (pin) {
          let payload = {};
          try { payload = JSON.parse(clientPayload || "{}"); } catch {}
          if (payload.pin !== pin) throw new Error("pin_required");
        }
        return {
          allowedContentTypes: ["video/*", "image/*"],
          maximumSizeInBytes: 300 * 1024 * 1024, // 300MB
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {
        // メタ情報の登録はクライアント側が /api/videos へPOSTする
      },
    });
    return res.status(200).json(jsonResponse);
  } catch (e) {
    console.error("[upload]", e);
    return res.status(400).json({ error: String(e?.message || e) });
  }
}
