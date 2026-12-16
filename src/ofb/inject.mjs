import { escapeHtml } from './escape.js';
import * as render from './render.mjs';

const BASE = '/openforbussiness/';

const DEFAULT_COMPARE = render.DEFAULT_COMPARE;

const NAV_ITEMS = [
  ['overview', 'Overview', '#top'],
  ['argument', 'The argument', '#argument'],
  ['questions', 'Four questions', '#questions'],
  ['results', 'Results', '#results'],
  ['findings', 'Findings', '#findings'],
  ['case-studies', 'Case studies', '#case-studies'],
  ['timeline', 'Timeline', '#timeline'],
  ['compare', 'Compare', '#compare'],
  ['method', 'Method', '#method'],
  ['reproduce', 'Reproduce', '#reproduce'],
  ['interview', 'Interview', '#interview'],
];

function nav(current) {
  return `
    <nav class="menu-bar-wrapper ofb-menubar" aria-label="Open for Business">
      <ul role="menu-bar">
        <li role="menu-item" tabindex="0" aria-haspopup="true" class="apple-menu">
          <span role="img" class="apple" aria-label="Apple"></span>
          <ul role="menu">
            <li role="menu-item"><a href="/">About Me</a></li>
            <li role="menu-item"><a href="#top">Open for Business</a></li>
            <li role="menu-item" class="divider"><a href="/#contact">Contact</a></li>
          </ul>
        </li>
        <li role="menu-item" tabindex="0" aria-haspopup="true">
          File
          <ul role="menu">
            <li role="menu-item"><a href="#argument">The argument</a></li>
            <li role="menu-item"><a href="#questions">Four questions</a></li>
            <li role="menu-item"><a href="#results">Results</a></li>
          </ul>
        </li>
        <li role="menu-item" tabindex="0" aria-haspopup="true">
          Edit
          <ul role="menu">
            <li role="menu-item"><a href="#findings">Findings</a></li>
            <li role="menu-item"><a href="#case-studies">Case studies</a></li>
            <li role="menu-item"><a href="#timeline">Timeline</a></li>
          </ul>
        </li>
        <li role="menu-item" tabindex="0" aria-haspopup="true">
          View
          <ul role="menu">
            <li role="menu-item"><a href="#compare">Compare</a></li>
            <li role="menu-item"><a href="#evidence">Evidence register</a></li>
            <li role="menu-item"><a href="#reproduce">Prompt suite</a></li>
          </ul>
        </li>
        <li role="menu-item" tabindex="0" aria-haspopup="true">
          Special
          <ul role="menu">
            <li role="menu-item"><a href="#method">Method and limits</a></li>
            <li role="menu-item"><a href="#reproduce">Reproduce</a></li>
            <li role="menu-item"><a href="#interview">Interview</a></li>
            <li role="menu-item"><a href="#conclusion">Conclusion</a></li>
            <li role="menu-item" class="divider"><a href="/">alexj.io</a></li>
          </ul>
        </li>
      </ul>
      <div class="menu-bar-right">
        <span class="menu-bar-clock" id="menuClock"></span>
      </div>
    </nav>`;
}

function footer() {
  return `
    <footer class="ofb-footer">
      <p>
        This is not a scientific study. It is a documented comparison of public release materials
        and one round of prompts. The openness "flip" is a hypothesis, not a conclusion.
      </p>
      <p>
        <a href="#evidence">Evidence register</a> ·
        <a href="#reproduce">Reproduce this site</a> ·
        <a href="https://codeberg.org/rockenman1234/pages/src/branch/main/openforbussiness/README.md" rel="noopener noreferrer">README and licenses</a>
      </p>
    </footer>`;
}

function commands(db) {
  return {
    nav: () => '',
    footer,
    timeline: () => render.renderTimeline(db),
    roster: () => render.renderRoster(db),
    prompts: () => render.renderPrompts(db),
    sources: () => render.renderSources(db),
    'release-details': () => render.renderReleaseDetails(db),
    'compare-picker': () => render.renderComparePicker(db),
    'compare-note': () => render.renderCompareFallbackNote(),
    compare: () => render.renderCompare(db, DEFAULT_COMPARE),
    serving: () => render.renderServing(db),
    'results-controls': () => render.renderFilterControls(db),
    'hero-stats': () => render.renderHeroStats(db),
    'bloc-chart': () => render.renderBlocChart(db),
    'results-status': () => render.renderResultsStatus(db),
    'results-matrix': () => render.renderResultsMatrix(db),
    'run-count': () => render.renderRunCount(db),
    'results-summary': () => render.renderOutcomeSummary(db.runs),
    'results-table': () =>
      render.renderRunsTable(db, db.runs, { caption: 'Reviewed runs from the published snapshot.' }),
    'fixtures-summary': () => render.renderOutcomeSummary(db.fixtures),
    'fixtures-table': () =>
      render.renderRunsTable(db, db.fixtures, {
        caption: 'FIXTURE DATA: example records for interface testing. Not evidence, excluded from published totals.',
        fixture: true,
      }),
    data: () => render.renderDataPayload(db),
  };
}

const MARKER = /<!--ofb:([a-z-]+)(?::([a-z0-9-]+))?-->/g;

/**
 * Replace build markers in a page. Runs in dev and in the production build, so
 * what you see locally is the same markup that is published.
 */
export function inject(html, db) {
  const page = /data-page="([a-z-]+)"/.exec(html)?.[1] ?? '';
  const table = commands(db);
  return html.replace(MARKER, (match, command, arg) => {
    if (command === 'nav') return nav(page);
    if (command === 'rights' || command === 'missing') {
      if (!arg) throw new Error(`Open for Business: <!--ofb:${command}--> needs a release id`);
      return command === 'rights' ? render.renderRights(db, arg) : render.renderMissing(db, arg);
    }
    const handler = table[command];
    if (!handler) {
      throw new Error(`Open for Business: unknown marker ${match} in page "${page}"`);
    }
    return handler();
  });
}
