# EmbedPDF search: the first match, before and after `slice`

**Live page:** https://lazycompiler.github.io/embedpdf-search-slice-demo/

A demonstration for [embedpdf/embed-pdf-viewer#1228](https://github.com/embedpdf/embed-pdf-viewer/pull/1228), which lets `search()` bound the engine slices a search is made of.

## What it shows

A search publishes its matches, and fires `onProgressChanged`, when an engine slice returns. Without a limit the engine's slice covers up to 64 pages, so on a document of 64 pages or fewer the whole search is one slice, and a match on page 2 appears only once the last page has been searched.

The page opens a 64-page document of dense text in which `lighthouse` appears on pages 2, 33 and 61 only, and searches it in two ways:

| | Call |
| --- | --- |
| Before | `search({ text: 'lighthouse' })` |
| After | `search({ text: 'lighthouse' }, { slice: { matches: 1 } })` |

For each run it times, from the `search()` call, the first `onProgressChanged` with a match (where it calls `goToHit(0)`, as an app that jumps to the first result would) and the search resolving. **Run both 5 times, alternating** gives the medians.

Each run opens a fresh copy of the document, so no run reuses page text an earlier one read, and waits a second for the first pages to render before it searches.

## The build

`@embedpdf/react` and `@embedpdf/engine` 3.6.0 from npm. `@embedpdf/plugin-search` is built from the pull request's branch at `a08c98941` (`pnpm --filter @embedpdf/plugin-search build`, then `pnpm pack`), kept in `source/packages/`, and replaces the published one through a pnpm override. That branch is 3.6.0 plus the pull request, and a search without `slice` takes the same path as in 3.6.0, so "Before" is what 3.6.0 does. The packed package is Apache-2.0, as in the upstream repository.

## Run it locally

```sh
cd source
pnpm install
pnpm dev
```

`pnpm sample` regenerates `public/sample.pdf` (deterministic filler text, no real document). `pnpm publish-site` builds the page and copies it to the repository root, which GitHub Pages serves.
