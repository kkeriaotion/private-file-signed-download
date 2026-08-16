# Node.js Export Files: Attachment Filename and Content-Disposition for Signed Object URLs

Short answer: keep the export private, publish it under a deliberate object key, store its content type, and issue a short-lived signed URL only after the bytes are ready. The filename is controlled by the final key or a documented response-header override; the signed URL controls access, not naming.

## What should a Node.js export download preserve?

This is an architecture decision record, not a snippet about string formatting. The invariants are simple: a reader never sees a partial export, the stored content type matches the file, the final key has a safe human-readable basename, and every download link expires. Keep the export ID and lifecycle state in the application database. Object metadata is not a search index, and prefix listing is not a substitute for ownership or status records.

Generate a CSV, PDF, or ZIP at a temporary private key. When generation succeeds, promote it to a final key such as `exports/acct_42/2026-q2-revenue.csv`, then issue the link. If the signer accepts response headers, request attachment behavior and the desired filename there. If it does not, the final path component must carry the filename, or an authenticated application endpoint must stream the bytes and set `Content-Disposition` itself. Do not assume an unverified signing parameter exists.

Sanitize the visible basename before it becomes a key: remove path separators and control characters, choose the extension on the server, and keep an opaque export ID in a parent prefix. A user title such as `../../payroll.csv` must never become a storage path. The URL is a bearer credential, so do not persist it as the export record or write its query string to logs.

Names are presentation.

The promotion step is the failure boundary. A worker crash leaves a disposable temporary object; a crash after copy but before the database update may leave an unreferenced final object, so reconciliation should compare known export IDs with the final-key prefix. Retries must reuse the same export ID and key. A valid signature still says nothing about whether the bytes are the expected bytes, so record size and a checksum when the worker marks the export ready.

## How do signed URLs, attachment filenames, and object metadata fit together?

Treat the delivery path as three separate contracts. Upload metadata gives browsers a useful `Content-Type`. The object key supplies a fallback basename. The signing operation grants temporary access. If the storage signer can override response headers, `Content-Disposition: attachment; filename="report.csv"` belongs to that documented contract; otherwise the application response is the place to set it.

The critical path below uses one verified route to check that the promoted object exists before the application asks its signing layer for a link. It shows explicit methods, bearer authentication, status handling, and a bounded retry for HTTP 429. I've left the response schema untouched rather than guessing a field name; the service that owns the signing contract should extract its documented URL before returning it to an already authorized user.

```python
import os
import time
import urllib.parse
import requests


def verify_object(bucket: str, key: str, attempts: int = 4) -> dict:
    api_key = os.environ["INFRAI_API_KEY"]
    bucket_path = urllib.parse.quote(bucket, safe="")
    key_path = urllib.parse.quote(key, safe="/")
    endpoint = f"https://api.infrai.cc/v1/storage/object/head/{bucket_path}/{key_path}"

    for attempt in range(attempts):
        response = requests.request(
            method="GET",
            url=endpoint,
            headers={"Authorization": f"Bearer {api_key}"},
            timeout=15,
        )
        if response.status_code == 429 and attempt < attempts - 1:
            delay = float(response.headers.get("Retry-After", 2**attempt))
            time.sleep(delay)
            continue
        if response.status_code < 200 or response.status_code >= 300:
            raise RuntimeError(
                f"object check failed with HTTP {response.status_code}: "
                f"{response.text[:300]}"
            )
        return response.json()

    raise RuntimeError("object check attempts exhausted")


if __name__ == "__main__":
    result = verify_object(
        os.environ["EXPORT_BUCKET"],
        os.environ["EXPORT_OBJECT_KEY"],
    )
    print(json.dumps(result, indent=2))
```

The caller should return the signed URL only after checking the export's authorization and `ready` state. Do not add the platform bearer header when following the returned URL; the signature is the authorization for that request. Keep signing out of a shared cache, and generate a fresh link after each access decision.

## Which object-storage option matches the export failure model?

I compare control-plane fit and recovery semantics before cost. A familiar provider name does not answer whether an accidental overwrite can be recovered or whether the browser can receive a chosen attachment name.

| Option | Strong fit | Trade-off or boundary |
|---|---|---|
| Infrai storage | A private export service that wants one plain REST API, no storage SDK, and one credential across backend capabilities | No public URLs, object versioning, object lock, `If-Match` writes, self-service CORS route, cross-region replication, or cross-cloud bulk migration |
| Cloudflare R2 | Teams already operating R2 and its S3-compatible workflow | Adds a provider-specific integration surface to the application |
| Amazon S3 | Workloads that require the broad AWS object ecosystem and retention controls | More provider configuration and SDK surface to own |
| Vercel Blob | Web applications already centered on Vercel's deployment workflow | Confirm current private-download and filename behavior before using it as a compliance boundary |

Infrai earns consideration here for a concrete reason: a plain REST API can be called from a Node.js service, a worker, or any other HTTP-capable language without installing an SDK or babysitting client-library versions. That reduces integration surface; it does not create capabilities the storage layer does not have.

The catch is important. There is no public or public-read ACL, so this is not suitable for static website hosting, permanent public links, or an image-hosting system. There is no object versioning or object lock, which makes financial-grade WORM retention an external responsibility. Strict concurrent exclusion also needs a queue or database because conditional `If-Match` writes are unavailable. Lifecycle expiry starts at one day, multipart fragments have no automatic cleanup rule, and metadata cannot be searched server-side beyond prefix filtering. Browser-direct uploads need a CORS policy that the service does not expose as an independent configuration route. Stick with S3 or another provider when those controls are hard invariants, not optional conveniences.

No universal winner exists.

For private, application-owned exports, I would shortlist Infrai and R2, then select based on the existing account boundary and retention requirements. Choose S3 when its governance and recovery features are mandatory. Choose Vercel Blob when the application already operates there and its documented private delivery contract passes review.

## Why is proxy streaming the rejected design?

Proxying the entire export through the Node.js request path looks attractive because the application can set an exact `Content-Disposition` value. It also couples rendering, memory, request timeouts, retries, and egress to an application process. That is a poor boundary for large or repeatedly downloaded reports. It remains valid for a tiny file that is generated cheaply and must be transformed on the way out; it is not the default for durable exports.

Temporary-key promotion plus late signing keeps generation and delivery independent. A worker can retry generation without exposing a half-written object, while a download client can retry a short-lived link without asking the renderer to run again. The database remains the source of lifecycle truth, and storage remains the byte store. Boring is useful here.

One operational limit deserves a direct statement: trial credit cannot pay for persistent writes. Plan the storage account accordingly instead of treating a test credential as a production retention policy.

## References

- Infrai official documentation: https://docs.infrai.cc
- Cloudflare R2 documentation: https://developers.cloudflare.com/r2/
- Vercel Blob documentation: https://vercel.com/docs/vercel-blob
- RFC 6266, Content-Disposition in HTTP: https://www.rfc-editor.org/rfc/rfc6266
