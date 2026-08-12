import { pathToFileURL } from "node:url";
import { infrai } from "./infrai.js";

// Return a short-lived (default 60s) signed URL for one private object.
// Nothing is public: the URL expires and the browser never sees storage credentials.
export async function signedDownload(bucket: string, key: string, expiresSeconds = 60): Promise<string> {
  const { url } = await infrai.storage.object.presign(bucket, key, {
    op: "get", // sign a read; use op:"put" to sign an upload instead
    expires_seconds: expiresSeconds,
  });
  return url;
}

// When the *server* needs the bytes (e.g. to re-encrypt, scan, or attach them)
// rather than handing a URL to the browser, read the object directly.
export async function readBytes(bucket: string, key: string): Promise<Buffer | null> {
  const obj = await infrai.storage.object.get(bucket, key);
  if (!obj.found) return null; // 404 for this key
  return Buffer.from(obj.data_base64, "base64");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [bucket, key] = process.argv.slice(2);
  if (!bucket || !key) {
    throw new Error("Usage: npm start -- <bucket> <object-key>");
  }

  const url = await signedDownload(bucket, key);
  console.log("browser download (valid 60s):", url);
  const bytes = await readBytes(bucket, key);
  console.log("server-side bytes:", bytes ? bytes.length + " bytes" : "not found");
}
