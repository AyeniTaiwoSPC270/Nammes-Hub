# 0005 — Video renders and large intermediates stay out of the default workflow

**Status:** accepted · **Date:** 2026-11-09

## Context

The Remotion project under `video/` carries a `node_modules` of roughly 1GB and re-encodable intermediates
(segments, review stills, scratch audio, imported voice). `.gitignore` keeps `video/node_modules/` and the
large generated subtrees — `video/out/short-build/`, `video/out/review/`, `video/out/stills/`,
`video/out/audio-gen/`, `video/out/voice-import/` — out of the tree. The Remotion sources, flyers, short
deliverable renders and small audio inputs are tracked; the editor and the deliverable are what a maintainer
needs, not every frame that produced them.

## Decision

Treat renders and intermediates as build artifacts. Source stays in git; gigabytes of regenerable output do
not. A file that must survive a rebuild (a final render, a voice take, a poster) may be committed deliberately,
but a generated directory is added to `.gitignore` rather than committed wholesale.

## Consequences

- Cloning and CI stay fast; the repository does not grow by a render every time a cut changes.
- A deliverable that lives only as a render must be committed on purpose, or it is lost when the working tree
  is cleaned.
- Reproducing a cut requires the Remotion source and its inputs, not the ignored intermediates.
- History is not rewritten to remove past renders here; that is a separate, owner-approved operation.
