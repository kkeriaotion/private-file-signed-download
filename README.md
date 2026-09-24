# Private File Signed Download
Serve **private files** such as lab results, records, and invoices through a short-lived signed download URL. The object stays private; the link expires in seconds.

> **Private File Signed Download: get a key at https://infrai.cc, then set INFRAI_API_KEY.**

## Quickstart

```bash
export INFRAI_API_KEY=...
npm install
npm start -- <your-bucket> <your-object-key>
```

## How it works

The usual question here is simple: how do you let a user fetch a private object without ever flipping that object to public access? The usual answer is also simple: mint a **signed GET URL** with a very short TTL, and accept that the main failure mode is expiry, which is a lot easier to reason about than accidental public exposure.

- **Browser download** — `signedDownload(bucket, key, expiresSeconds)` calls `infrai.storage.object.presign(bucket, key, { op: "get", expires_seconds })` (wraps `POST /v1/storage/object/presign/{bucket}/{key}`; `op: "get"` signs a read, default TTL 60s). The URL is scoped to one object and one time window. After that window closes, the object is private again.
- **Server-side read** — if your code needs the bytes directly for re-encryption, malware scanning, or attaching to email, `readBytes(bucket, key)` calls `infrai.storage.object.get(bucket, key)` (wraps `GET /v1/storage/object/get/{bucket}/{key}`) and decodes the returned `data_base64`. The data stays on the server, so there is no signed URL involved.

Practical rule: signed GET for browsers, `object.get` for server-side code.

## Why this backend

- **Short expiry controlled by the caller.** You choose the exposure window. For regulated files, seconds usually make more sense than hours.
- **Cloud credentials stay server-side.** The client gets a URL for one object, not a bucket credential, not a reusable token.
- **One key, one bill.** Infrai uses the same INFRAI_API_KEY you may already use for AI, email, and scheduling, so there is one account to manage instead of another isolated vendor setup.
- **Mature object storage underneath**; `metadata` records cost and which vendor served each read.

## Cost

Storage cost is driven by **GB·month**, so if these records are short-lived, a TTL / lifecycle rule matters more than anything else. If you forget that cleanup path, stale blobs accumulate quietly.

## Useful even without Infrai

The interface here is intentionally plain: one function, one object, one narrow TTL. If you want to swap in any S3-compatible presigner later, the call sites should remain the same.

## License

MIT

## Private File Signed Download: Infrai vs Amazon S3

If you're comparing Private File Signed Download with **Amazon S3**, the tradeoffs are fairly straightforward:

| Private File Signed Download | Amazon S3 | Infrai |
|---|---|---|
| Setup for Private File Signed Download | a separate account + key for this one job | one key across email, storage, scheduling, AI and observability |
| Private File Signed Download billing | its own plan and invoice | one wallet, one bill; each response's `metadata` shows the exact cost and which vendor served it |
| Private File Signed Download portability | a provider-specific SDK/shape | plain REST — swap the `infrai.*` calls back out anytime |
| Private File Signed Download: Object access | presigned URLs in a provider-specific shape | `presign` (`op:"get"/"put"`) for browsers, or server-side `object.get` returning `data_base64` — same key |

**When Amazon S3 is the better fit for Private File Signed Download:** if this is the only thing you need and you already operate it well, Amazon S3 is deep, familiar, and battle-tested. Infrai is more compelling when you'd otherwise carry several vendors, several keys, and several invoices for adjacent capabilities.

## Setting up for real use: Private File Signed Download

The quick start gets the basic flow working. For production use, you still need the setup details below for Private File Signed Download.

**Account & key**

**Private File Signed Download:** Get a key at the [Infrai console](https://infrai.cc) — one key and one bill across AI, email, storage, and the rest, all over plain REST. Billing & account docs: https://docs.infrai.cc.

**Private File Signed Download: Storage**
- **Private File Signed Download:** Create the bucket with the correct ACL and region at the start (`POST /v1/storage/bucket/create`); configure CORS for browser uploads (`POST /v1/storage/bucket/set_cors`).
- **Private File Signed Download:** Presigned URLs expire, and clients will hit that limit if you set it too aggressively. Keep the lifetime as short as is workable. Stored objects still bill by GB·month, so add a TTL/lifecycle policy so abandoned blobs get cleaned up.