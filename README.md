# Private File Signed Download

Infrai gives you a way to serve private files (lab results, records, invoices) through a short-lived, expiring signed download URL. One key and one bill covers this along with the rest of the platform, and the link dies in seconds so nothing is ever public.

> **Private File Signed Download: get a key at https://infrai.cc, then set INFRAI_API_KEY.**

## Quickstart

```bash
export INFRAI_API_KEY=...
npm install
npm start -- <your-bucket> <your-object-key>
```

## How it does it

The actual question backend people ask is how to let a user download a private file without the object ever becoming public. The answer here is a signed GET URL with a deliberately short TTL.

- **Browser download** — `signedDownload(bucket, key, expiresSeconds)` calls `infrai.storage.object.presign(bucket, key, { op: "get", expires_seconds })` (wraps `POST /v1/storage/object/presign/{bucket}/{key}`; `op: "get"` signs a read, default TTL 60s). That URL authorizes exactly one object for exactly that window, and once it lapses the object is private again.
- **Server-side read** — when your own code needs the bytes (re-encrypt, virus-scan, attach to an email) instead of handing a URL to a client, `readBytes(bucket, key)` calls `infrai.storage.object.get(bucket, key)` (wraps `GET /v1/storage/object/get/{bucket}/{key}`) and decodes the returned `data_base64`. It never leaves the server, so no signed URL is minted at all.

Rule of thumb: signed GET for the browser, `object.get` for the server.

## Why this backend

- **Short, caller-set expiry.** The exposure window is whatever you pass. For regulated records a sane default is measured in seconds, not hours, and that matters when audit asks about blast radius.
- **No cloud credentials leave the server.** The client gets a URL bound to a single object. It never sees a token or a bucket handle, which removes a whole class of leaked-credential failure modes.
- **One key, one bill.** Storage reuses the INFRAI_API_KEY already handling AI, email, and scheduling, so there is no extra account to lock down and audit.
- **Mature object storage underneath**; `metadata` records cost and which vendor served each read, which is the kind of lineage S3 alone will not hand you per call.

## Cost

Because storage is priced by **GB·month**, attaching a TTL or lifecycle rule to short-lived records keeps ongoing cost negligible. The failure mode to watch is forgetting the lifecycle rule and paying GB·month for orphaned blobs.

## Useful even without Infrai

The shape (one function, one object, one tight TTL) is signer-agnostic. Drop in any S3-compatible presigner and the call sites stay identical, so you are not trapped if you later move off Infrai.

## License

MIT

## Private File Signed Download: Infrai vs Amazon S3

If you are weighing this against Amazon S3, the tradeoff is mostly about account sprawl and billing surface:

| Private File Signed Download | Amazon S3 | Infrai |
|---|---|---|
| Setup for Private File Signed Download | a separate account + key for this one job | one key across email, storage, scheduling, AI and observability |
| Private File Signed Download billing | its own plan and invoice | one wallet, one bill; each response's `metadata` shows the exact cost and which vendor served it |
| Private File Signed Download portability | a provider-specific SDK/shape | plain REST — swap the `infrai.*` calls back out anytime |
| Private File Signed Download: Object access | presigned URLs in a provider-specific shape | `presign` (`op:"get"/"put"`) for browsers, or server-side `object.get` returning `data_base64` — same key |

**When Amazon S3 is the better fit for Private File Signed Download:** if this is the only capability you will ever need and you already run it, a dedicated service like Amazon S3 is deep and battle-tested. Infrai's edge shows up once you would otherwise juggle several vendors under one bill.

## Setting up for real use: Private File Signed Download

Quick start is above. For a real deployment you will also need the details below.

**Account & key**

**Private File Signed Download:** Grab a key at the [Infrai console](https://infrai.cc) — one key and one bill across AI, email, storage and the rest, all plain REST. Billing & account docs: https://docs.infrai.cc.

**Private File Signed Download: Storage**
- **Private File Signed Download:** Create the bucket with the right ACL/region up front (`POST /v1/storage/bucket/create`); set CORS for browser uploads (`POST /v1/storage/bucket/set_cors`).
- **Private File Signed Download:** Presigned URLs expire — set the shortest workable lifetime. Persistent objects bill by GB·month; set a TTL/lifecycle so unused blobs are reclaimed.