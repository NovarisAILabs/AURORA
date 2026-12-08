import assert from "node:assert/strict";
import fs from "node:fs";

const proxy = fs.readFileSync("src/media-image.ts", "utf8");
const search = fs.readFileSync("src/media-search.ts", "utf8");
const worker = fs.readFileSync("src/index.ts", "utf8");

assert.match(proxy, /ALLOWED_IMAGE_HOSTS/, "image proxy must use an explicit host allowlist");
assert.match(proxy, /url\.protocol !== "https:"/, "image proxy must require HTTPS");
assert.match(proxy, /url\.username \|\| url\.password/, "image proxy must reject credential-bearing URLs");
assert.match(proxy, /redirect: "manual"/, "redirects must be checked instead of followed blindly");
assert.match(proxy, /isAllowedImageUrl\(new URL\(location, target\)\.toString\(\)\)/, "every redirect target must pass the host allowlist");
assert.match(proxy, /image\/jpeg.*image\/png.*image\/webp/, "only supported raster image types should be returned");
assert.match(proxy, /8 \* 1024 \* 1024/, "image responses must have a size limit");
assert.match(proxy, /max-age=86400/, "successful previews should be cacheable");
assert.match(search, /new URL\("\/api\/media-image", request\.url\)/, "search results should use the same-origin image proxy");
assert.match(worker, /url\.pathname === "\/api\/media-image"/, "Worker must expose the image preview route");

console.log("AURORA image preview proxy security and routing contracts passed.");
