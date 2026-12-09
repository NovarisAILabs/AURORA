# AURORA Intelligent Visual Response Protocol

Version: 1

AURORA's visual response protocol is a provider-independent data contract. Providers may return ordinary text, or an optional `ui` array alongside the response. The frontend validates each block and renders it using trusted React components. Provider output is never treated as executable HTML or JavaScript.

## Response envelope

```json
{
  "reply": "A concise explanation...",
  "ui": [
    {
      "type": "gallery",
      "title": "Leaf structures",
      "description": "A small set of related references.",
      "layout": "grid",
      "afterParagraph": 1,
      "images": [
        {
          "url": "https://images.example.org/leaf.jpg",
          "thumbnailUrl": "https://images.example.org/leaf-thumb.jpg",
          "title": "Leaf close-up",
          "alt": "A close-up view of a leaf",
          "caption": "Visible veins across the leaf blade.",
          "creator": "Photographer name",
          "publisher": "Image provider",
          "license": "CC BY 4.0",
          "sourceUrl": "https://example.org/original-page",
          "width": 1200,
          "height": 800
        }
      ]
    }
  ]
}
```

The example URLs and attribution values above are placeholders. AURORA must only populate attribution and source metadata when verified by the retrieval provider.

## Supported visual blocks

- `image`: one image with title, alt text, caption and optional provenance.
- `gallery`: de-duplicated images using `grid`, `pair` or `carousel`.
- `comparison`: two to four comparable items.
- `table`: headers and rows.
- `chart`: numeric label/value data and optional unit; supports bar, line, area, pie, donut, scatter and histogram presentations.
- `timeline`, `diagram`, `flow`: ordered steps.
- `expandable`: titled sections with supporting content.
- `source`: verified HTTPS source links.
- Existing AURORA types remain supported through the legacy structured-card renderer.

## Image provenance

- `url` is the display image URL.
- `thumbnailUrl` is an optional optimized preview URL.
- `sourceUrl` is the original webpage, not the direct image URL.\n- `originalUrl` preserves the direct original image URL separately from the optimized preview.\n- `mimeType` and `retrievedAt` preserve the source format and retrieval timestamp when supplied by the media provider.
- `creator`, `publisher` and `license` are optional and must not be guessed.
- `generated: true` identifies AI-generated imagery.
- `width` and `height` preserve natural image proportions.

Chat image search reuses AURORA’s existing `/api/media-search` provider router and `/api/media-image` preview proxy. Search results retain their original `pageUrl`, provider, attribution and license metadata in the chat image card. The configured media-search adapters include public/free-first sources and optional keyed providers; unavailable providers are reported by the existing media service.\n\nOnly HTTPS URLs are accepted for structured image and source blocks. URLs with credentials or unsupported protocols are rejected. Duplicate image URLs are removed within a gallery. Missing or invalid blocks are dropped without discarding the text answer.

## Placement

`afterParagraph` is a zero-based insertion point after a rendered text paragraph. Omit it to place the block after the textual response. Inline Markdown images remain at their authored location in the response.

## Security and interaction

- No arbitrary HTML, scripts, event handlers or model-generated component code is executed.
- All strings are bounded and rendered as React text.
- Image previews open in an accessible lightbox and preserve the source link when supplied.
- External links use `noopener noreferrer`.
- Unsupported or invalid visual blocks fall back to the normal text response.
- Plain conversational answers remain plain text; visuals are optional.
