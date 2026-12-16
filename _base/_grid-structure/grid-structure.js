/* Grid page: click-to-copy utilities, the column ruler, the gap switcher, the live
   breakpoint readout and the "On this page" list.
   The shell (header menus, drawer, sidebar search) lives in components-structure.js. */
/* Usage, at the end of <body> or from your own JS:
     import { GridStructure } from 'seadragonui';   // or SeadragonUI.GridStructure from a script tag
     GridStructure();
   Returns { destroy() }. */
import { isBrowser, onReady, cleanups, copyButtons, pageToc } from '../dom.js';

/* Gutters are the easiest thing to get wrong by eye, so the sample grid can be
   stepped through the spacing scale in place. */
const GAPS = ['0', '2', '4', '6', '10'];

/* Tailwind's own breakpoints, in rem so they track the root font size like the utilities do */
const BREAKPOINTS = [
  { name: 'base', rem: 0 },
  { name: 'sm', rem: 40 },
  { name: 'md', rem: 48 },
  { name: 'lg', rem: 64 },
  { name: 'xl', rem: 80 },
  { name: '2xl', rem: 96 }
];

/* Asked of the browser with the same query Tailwind compiles, so the readout can never
   disagree with the utilities on screen */
function isActive(bp) {
  return bp.rem === 0 || window.matchMedia('(width >= ' + bp.rem + 'rem)').matches;
}

function GridStructure() {
  if (!isBrowser) return null;
  var undo = cleanups();

  function init() {
    /* ============================================================
       1. Copy to clipboard + toast
       ============================================================ */
    /* Any [data-copy] element copies its value: the utility rows, the pattern cards */
    undo.add(copyButtons('class'));

    /* ============================================================
       2. Column ruler
       ============================================================ */
    /* Twelve numbered tracks, built rather than hand-written so the markup in the
       page stays about the layout being shown, not about the yardstick. */
    document.querySelectorAll('[data-ruler]').forEach(mount => {
      const count = Number(mount.dataset.ruler) || 12;
      const cells = Array.from({ length: count }, (_, i) => {
        const el = document.createElement('div');
        el.className = 'cell is-plain';
        el.textContent = String(i + 1);
        el.setAttribute('aria-hidden', 'true');
        return el;
      });
      mount.replaceChildren(...cells);
    });

    /* ============================================================
       3. Gap switcher
       ============================================================ */

    const gapSwitch = document.getElementById('gapSwitch');
    if (gapSwitch) {
      const targets = [...document.querySelectorAll('[data-gap]')];
      const readout = document.getElementById('gapReadout');

      undo.on(gapSwitch, 'click', e => {
        const btn = e.target.closest('.gap-btn');
        if (!btn) return;
        const key = btn.dataset.gapSet;
        if (!GAPS.includes(key)) return;
        gapSwitch.querySelectorAll('.gap-btn').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
        targets.forEach(el => { el.dataset.gap = key; });
        if (readout) readout.textContent = 'gap-' + key + '  ·  ' + (Number(key) * 4) + 'px';
      });
    }

    /* ============================================================
       4. Live breakpoint readout
       ============================================================ */

    const vwNum = document.getElementById('vwNum');
    const bpNow = document.getElementById('bpNow');
    const bpPills = document.getElementById('bpPills');

    if (bpPills) {
      bpPills.replaceChildren(...BREAKPOINTS.map(bp => {
        const el = document.createElement('span');
        el.className = 'bp-pill';
        el.dataset.bp = bp.name;
        el.textContent = bp.name === 'base' ? 'base' : bp.name + ':';
        return el;
      }));
    }

    function activeBreakpoint() {
      return BREAKPOINTS.reduce((acc, bp) => (isActive(bp) ? bp : acc), BREAKPOINTS[0]);
    }

    function readViewport() {
      const bp = activeBreakpoint();
      if (vwNum) vwNum.textContent = window.innerWidth + 'px';
      if (bpNow) bpNow.textContent = bp.name === 'base' ? 'base (no prefix)' : bp.name + ':';
      if (bpPills) {
        bpPills.querySelectorAll('.bp-pill').forEach(p => {
          p.classList.toggle('is-on', isActive(BREAKPOINTS.find(b => b.name === p.dataset.bp)));
        });
      }
    }

    if (vwNum || bpNow || bpPills) {
      readViewport();
      undo.on(window, 'resize', readViewport);
    }

    /* ============================================================
       5. "On this page" + scroll spy
       ============================================================ */
    undo.add(pageToc());
  }

  onReady(init);

  return {
    destroy: function () {
      document.removeEventListener('DOMContentLoaded', init);
      undo.run();
    }
  };
}

export { GridStructure };
export default GridStructure;
