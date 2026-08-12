// infrai.ts — minimal Infrai REST helper. No SDK; a single Bearer key; nothing cached.
const BASE = "https://api.infrai.cc";
// Get a key at https://infrai.cc, then: export INFRAI_API_KEY=...
const KEY = process.env.INFRAI_API_KEY!;

// Every request is one authenticated call. For storage, bucket and key are part
// of the URL path (not the body), and the HTTP method is explicit.
async function call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(BASE + path, {
    method,
    headers: { Authorization: "Bearer " + KEY, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const env = await r.json(); // { ok, data, error, metadata }
  if (!env.ok) throw new Error(env.error?.code + ": " + (env.error?.hint ?? env.error?.message));
  return env.data as T;
}

// Two reads, nothing else exposed: sign a URL for the browser, or fetch the
// bytes server-side. Both take bucket + key on the path.
export const infrai = {
  storage: {
    object: {
      presign: (bucket: string, key: string, body: Record<string, unknown>) =>
        call("POST", `/v1/storage/object/presign/${bucket}/${key}`, body),
      // Server-side read: returns { found, status, size_bytes, data_base64 }.
      get: (bucket: string, key: string) =>
        call("GET", `/v1/storage/object/get/${bucket}/${key}`),
    },
  },
};
