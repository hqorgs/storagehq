# StorageHQ Domain Context

## Purpose
StorageHQ is a media-first, multi-cloud object storage console and zero-ffmpeg on-the-fly media transformation platform. It unifies buckets across AWS S3, Google Cloud Storage, Hetzner Object Storage, Cloudflare R2, Backblaze B2, DigitalOcean Spaces, Wasabi, and custom S3 endpoints, while serving clean delivery URLs on `https://<alias>.cdnhq.org/<path>` (plus path fallback `https://cdnhq.org/<alias>/<path>` and BYO CDN domains).

## Ubiquitous Language
- **StorageConnection**: Encrypted credentials binding to one object storage provider.
- **Bucket**: A remote bucket indexed into StorageHQ with a globally unique `alias` for `<alias>.cdnhq.org`, visibility (`public`, `signed`, `private`), CDN mode (`cdnhq`, `custom_domain`, `byo_cdn`, `direct`), and transform guardrails.
- **MediaAsset**: Cached metadata record for an object (MIME, dimensions, duration, codec, ThumbHash/SplatHash, dominant color, EXIF, waveform peaks, malware scan status).
- **AssetDerivative**: Cached output of an on-the-fly query transform keyed by `sha256(bucket + key + etag + canonicalParams)`.
- **TransformPreset**: Named reusable transform query profile (for example `?preset=avatar` or `?preset=hero`).
- **CdnDomain**: Custom CNAME or BYO CDN (Cloudflare, CloudFront, Fastly, Bunny) attached to a bucket for edge caching and purge.
