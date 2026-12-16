/* Typography page: click-to-copy utilities, the sample-text switcher and the "On this page" list.
   The shell (header menus, drawer, sidebar search) lives in components-structure.js. */
/* Usage, at the end of <body> or from your own JS:
     import { TypographyStructure } from 'seadragonui';   // or SeadragonUI.TypographyStructure from a script tag
     TypographyStructure();
   Returns { destroy() }. */
import { isBrowser, onReady, cleanups, copyButtons, pageToc } from '../dom.js';

const SAMPLES = {
  pangram: 'The quick brown fox jumps over a lazy dog',
  headline: 'Ship a polished dashboard this week',
  numerals: '0123456789 $1,284.50 +12.4% — 24/7',
  mixed: 'Revenue grew 18% across 4 regions in Q3',
};

function TypographyStructure() {
  if (!isBrowser) return null;
  var undo = cleanups();

  function init() {
    /* ============================================================
       1. Copy to clipboard + toast
       ============================================================ */
    /* Any [data-copy] element copies its value: the utility rows, the spec names, the token buttons */
    undo.add(copyButtons('class'));

    /* ============================================================
       2. Sample text switcher (type scale section)
       ============================================================ */

    const switcher = document.getElementById('sampleSwitch');
    if (switcher) {
      const targets = [...document.querySelectorAll('[data-sample]')];
      undo.on(switcher, 'click', e => {
        const btn = e.target.closest('.sample-btn');
        if (!btn) return;
        const key = btn.dataset.sampleSet;
        if (!SAMPLES[key]) return;
        switcher.querySelectorAll('.sample-btn').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
        targets.forEach(el => { el.textContent = SAMPLES[key]; });
      });
    }

    /* ============================================================
       3. "On this page" + scroll spy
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

export { TypographyStructure };
export default TypographyStructure;
