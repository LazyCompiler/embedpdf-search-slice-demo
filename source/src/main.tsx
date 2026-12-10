import { localEngine } from '@embedpdf/engine';
import { RenderLayer, renderPlugin } from '@embedpdf/react/render';
import { DocumentGate, Viewer } from '@embedpdf/react/runtime';
import { SearchLayer, searchPlugin, useSearch } from '@embedpdf/react/search';
import { Stage, stagePlugin, ZoomMode } from '@embedpdf/react/stage';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

import type { OpenInput } from '@embedpdf/react/runtime';
import type { SearchOptions } from '@embedpdf/react/search';

import './styles.css';

const PULL_REQUEST_URL = 'https://github.com/embedpdf/embed-pdf-viewer/pull/1228';
const QUERY = { text: 'lighthouse' };
/** Time for the opened document to render its first pages before the search starts. */
const SETTLE_MS = 1000;
const ROUNDS = 5;

enum Mode {
  Before = 'Before',
  After = 'After',
}

const MODES: Record<Mode, { label: string; call: string; options: SearchOptions }> = {
  [Mode.Before]: {
    label: 'Before',
    call: "search({ text: 'lighthouse' })",
    options: {},
  },
  [Mode.After]: {
    label: 'After',
    call: "search({ text: 'lighthouse' }, { slice: { matches: 1 } })",
    options: { slice: { matches: 1 } },
  },
};

interface Measurement {
  readonly run: number;
  readonly mode: Mode;
  readonly firstMatchMs: number;
  readonly completeMs: number;
  readonly slices: number;
}

interface PendingRun {
  readonly run: number;
  readonly mode: Mode;
}

const engine = localEngine();
const plugins = [
  stagePlugin({ zoom: { mode: ZoomMode.FitWidth } }),
  renderPlugin(),
  searchPlugin(),
];

const sampleBytes: Promise<Uint8Array> = fetch(`${import.meta.env.BASE_URL}sample.pdf`)
  .then((response) => response.arrayBuffer())
  .then((buffer) => new Uint8Array(buffer));

/** Each run opens its own copy of the document, so no run reuses the text an earlier one read. */
function openSample(run: number): () => Promise<OpenInput> {
  return async () => ({ kind: 'bytes', id: `sample-${run}`, bytes: (await sampleBytes).slice() });
}

function renderPage() {
  return (
    <>
      <RenderLayer />
      <SearchLayer />
    </>
  );
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function formatMs(value: number): string {
  return `${Math.round(value)} ms`;
}

interface SearchRunProps {
  readonly pending: PendingRun;
  readonly onMeasured: (measurement: Measurement) => void;
}

/**
 * Waits for the document to settle, then searches it once, moving to the first match as soon as
 * there is one, the way an app that jumps to the first result would.
 */
function SearchRun({ pending, onMeasured }: SearchRunProps) {
  const search = useSearch();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const timer = window.setTimeout(async () => {
      let firstMatchMs = Number.NaN;
      let slices = 0;
      const startedAt = performance.now();
      const unsubscribe = search.onProgressChanged((event) => {
        if (event.pagesSearched > 0) slices += 1;
        if (event.hitCount > 0 && Number.isNaN(firstMatchMs)) {
          firstMatchMs = performance.now() - startedAt;
          search.goToHit(0);
        }
      });
      await search.search(QUERY, MODES[pending.mode].options);
      const completeMs = performance.now() - startedAt;
      unsubscribe();
      onMeasured({ ...pending, firstMatchMs, completeMs, slices });
    }, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [search, pending, onMeasured]);

  return null;
}

function Summary({ measurements }: { readonly measurements: readonly Measurement[] }) {
  const rows = [Mode.Before, Mode.After].map((mode) => {
    const runs = measurements.filter((measurement) => measurement.mode === mode);
    return { mode, runs };
  });
  if (rows.every((row) => row.runs.length === 0)) return null;
  return (
    <table className="summary">
      <caption>Median of the runs below</caption>
      <thead>
        <tr>
          <th scope="col"></th>
          <th scope="col" className="number">
            Runs
          </th>
          <th scope="col" className="number">
            First match shown
          </th>
          <th scope="col" className="number">
            Search complete
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ mode, runs }) => (
          <tr key={mode} data-mode={mode}>
            <th scope="row">{MODES[mode].label}</th>
            <td>{runs.length}</td>
            <td className="number">
              {runs.length > 0 ? formatMs(median(runs.map((run) => run.firstMatchMs))) : '–'}
            </td>
            <td className="number">
              {runs.length > 0 ? formatMs(median(runs.map((run) => run.completeMs))) : '–'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function App() {
  const [queue, setQueue] = useState<readonly Mode[]>([]);
  const [pending, setPending] = useState<PendingRun | null>(null);
  const [measurements, setMeasurements] = useState<readonly Measurement[]>([]);
  const nextRun = useRef(1);
  const busy = pending !== null || queue.length > 0;

  useEffect(() => {
    if (pending !== null || queue.length === 0) return;
    setPending({ run: nextRun.current, mode: queue[0] });
    nextRun.current += 1;
    setQueue(queue.slice(1));
  }, [pending, queue]);

  const onMeasured = useRef((measurement: Measurement) => {
    setMeasurements((previous) => [...previous, measurement]);
    setPending(null);
  }).current;

  const alternating = Array.from({ length: ROUNDS }, () => [Mode.Before, Mode.After]).flat();
  const viewerRun = pending?.run ?? measurements.at(-1)?.run ?? 0;

  return (
    <main>
      <h1>
        EmbedPDF search: the first match, before and after <code>slice</code>
      </h1>
      <p>
        A 64-page document of dense text, with the word <strong>lighthouse</strong> on pages 2, 33
        and 61 only. A search publishes its matches when an engine slice returns, and without a
        limit the engine's slice covers up to 64 pages: here, the whole document. So <em>before</em>
        , the match on page 2 appears only once page 64 has been searched. <em>After</em> asks for a
        slice to end at the first page with a match. <a href={PULL_REQUEST_URL}>The pull request</a>
        .
      </p>
      <ul className="modes">
        {[Mode.Before, Mode.After].map((mode) => (
          <li key={mode}>
            <strong>{MODES[mode].label}:</strong> <code>{MODES[mode].call}</code>
          </li>
        ))}
      </ul>
      <div className="toolbar">
        <button type="button" disabled={busy} onClick={() => setQueue([Mode.Before])}>
          Search before
        </button>
        <button type="button" disabled={busy} onClick={() => setQueue([Mode.After])}>
          Search after
        </button>
        <button type="button" disabled={busy} onClick={() => setQueue(alternating)}>
          Run both {ROUNDS} times, alternating
        </button>
        <output className="status">
          {pending
            ? `Run ${pending.run}: ${MODES[pending.mode].label}${queue.length > 0 ? `, ${queue.length} more to go` : ''}…`
            : ''}
        </output>
      </div>
      <Summary measurements={measurements} />
      <Viewer
        key={viewerRun}
        engine={engine}
        plugins={plugins}
        initialDocuments={[{ source: openSample(viewerRun) }]}
      >
        <DocumentGate fallback={<p className="loading">Opening the document…</p>}>
          {pending && <SearchRun pending={pending} onMeasured={onMeasured} />}
          <Stage className="stage">{renderPage}</Stage>
        </DocumentGate>
      </Viewer>
      {measurements.length > 0 && (
        <table className="runs">
          <caption>Every run</caption>
          <thead>
            <tr>
              <th scope="col" className="number">
                Run
              </th>
              <th scope="col">Mode</th>
              <th scope="col" className="number">
                First match shown
              </th>
              <th scope="col" className="number">
                Search complete
              </th>
              <th scope="col" className="number">
                Slices
              </th>
            </tr>
          </thead>
          <tbody>
            {measurements.map((measurement) => (
              <tr key={measurement.run} data-mode={measurement.mode}>
                <td className="number">{measurement.run}</td>
                <td>{MODES[measurement.mode].label}</td>
                <td className="number">{formatMs(measurement.firstMatchMs)}</td>
                <td className="number">{formatMs(measurement.completeMs)}</td>
                <td className="number">{measurement.slices}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="note">
        Each run opens a fresh copy of the document, waits {SETTLE_MS / 1000} s for its first pages
        to render, then times from <code>search()</code> to the first <code>onProgressChanged</code>{' '}
        with a match, when it calls <code>goToHit(0)</code>, and to the search resolving. The times
        depend on the machine: DevTools' CPU throttling shows what a slower one sees. <em>After</em>{' '}
        takes a little longer in total: it asks the engine more often, and the page it moves to
        renders while the rest of the document is searched. <code>@embedpdf/react</code> and{' '}
        <code>@embedpdf/engine</code> 3.6.0 from npm, with <code>@embedpdf/plugin-search</code>{' '}
        built from the pull request; without <code>slice</code> it behaves exactly as 3.6.0. Source
        in <code>source/</code> of{' '}
        <a href="https://github.com/LazyCompiler/embedpdf-search-slice-demo">this repository</a>.
      </p>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
