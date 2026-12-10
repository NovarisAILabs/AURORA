# AURORA Intelligent Visual Composition

AURORA composes answers as editorial experiences rather than attaching decorative media to plain text.

## Composition pipeline

1. Provider output supplies prose and optional structured visual blocks.
2. The protocol validator sanitizes supported blocks, URLs, text and numeric values.
3. The deterministic output planner classifies the answer and derives a presentation profile.
4. The chat renderer places visual blocks at their declared paragraph positions and uses responsive layouts.
5. Missing, invalid or unsupported visuals degrade gracefully to readable text.

## Profiles

- `conversation`: compact prose-first responses.
- `research-brief`: sectioned explanations with restrained, contextual visuals.
- `comparison`: side-by-side comparisons and factual tables.
- `teaching`: explanatory prose, diagrams and progressive steps.
- `step-by-step`: ordered procedures and checklists.
- `workspace`: code and artifact-oriented presentation.

## Provider composition contract

- Use only verified image and source URLs returned by tools or supplied by the user.
- Use zero-based `afterParagraph` to place a block after the paragraph that introduces it.
- Prefer one purposeful gallery over repeated unrelated images.
- Use charts only with grounded numeric data; never fabricate values.
- Keep simple answers text-first.
- Do not emit model-authored HTML, scripts or arbitrary executable UI.

## Validation

Run `npm run test:aurora-visual-response`, `node scripts/test-aurora-output-composition.mjs`, `npm run test:aurora-progressive-ui`, and `npm run build`.
