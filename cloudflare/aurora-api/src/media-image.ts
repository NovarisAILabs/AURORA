const ALLOWED_IMAGE_HOSTS = [
  "upload.wikimedia.org",
  "images.unsplash.com",
  "images.pexels.com",
  "live.staticflickr.com",
  "tile.loc.gov",
  "cdn.loc.gov",
  "images-assets.nasa.gov",
  "archive.org",
  "staticflickr.com",
  "flickr.com",
  "pexels.com",
  "unsplash.com",
  "wikimedia.org",
  "nasa.gov",
  "loc.gov",
  "openverse.org"
];

function isAllowedImageUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return null;
    const host = url.hostname.toLowerCase();
    const allowed = ALLOWED_IMAGE_HOSTS.some(entry => host === entry || host.endsWith("." + entry));
    return allowed ? url : null;
  } catch {
    return null;
  }
}

function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

export async function handleMediaImage(request: Request): Promise<Response> {
  if (!["GET", "HEAD"].includes(request.method)) {
    return jsonError("Use GET to retrieve an image preview.", 405);
  }
  const requested = new URL(request.url).searchParams.get("url") || "";
  if (!requested || requested.length > 2048) return jsonError("A valid image URL is required.", 400);

  let target = isAllowedImageUrl(requested);
  if (!target) return jsonError("This image source is not supported by the preview service.", 403);

  try {
    let upstream: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      upstream = await fetch(target.toString(), {
        method: request.method,
        headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif;q=0.9,*/*;q=0.1", "User-Agent": "AURORA/1.0 (image preview)" },
        redirect: "manual",
        signal: AbortSignal.timeout(12000)
      });
      if (![301, 302, 303, 307, 308].includes(upstream.status)) break;
      const location = upstream.headers.get("Location");
      if (!location || hop === 3) return jsonError("The image source redirected too many times.", 502);
      target = isAllowedImageUrl(new URL(location, target).toString());
      if (!target) return jsonError("The image source redirected to an unsupported host.", 403);
    }

    if (!upstream || !upstream.ok) return jsonError("The image source could not provide a preview.", 502);
    const contentType = (upstream.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
    if (!["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"].includes(contentType)) {
      return jsonError("The source did not return a supported image format.", 415);
    }
    const length = Number(upstream.headers.get("Content-Length") || 0);
    if (length > 8 * 1024 * 1024) return jsonError("The image preview is larger than the supported limit.", 413);
    const body = request.method === "HEAD" ? null : await upstream.arrayBuffer();
    if (body && body.byteLength > 8 * 1024 * 1024) return jsonError("The image preview is larger than the supported limit.", 413);

    const headers = new Headers({
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400, s-maxage=604800",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Access-Control-Allow-Origin": "*",
      "Cross-Origin-Resource-Policy": "cross-origin"
    });
    if (body) headers.set("Content-Length", String(body.byteLength));
    else if (upstream.headers.has("Content-Length")) headers.set("Content-Length", upstream.headers.get("Content-Length")!);
    return new Response(body, { status: 200, headers });
  } catch {
    return jsonError("The image preview service is temporarily unavailable.", 502);
  }
}
