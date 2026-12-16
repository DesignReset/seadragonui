/* Shadows page: click-to-copy utilities, the sample-stage switcher and the "On this page" list.
   The shell (header menus, drawer, sidebar search) lives in components-structure.js. */
/* Usage, at the end of <body> or from your own JS:
     import { ShadowsStructure } from 'seadragonui';   // or SeadragonUI.ShadowsStructure from a script tag
     ShadowsStructure();
   Returns { destroy() }. */
import { isBrowser, onReady, cleanups, copyButtons, pageToc } from '../dom.js';

/* A shadow only reads as well as the backdrop behind it, so every tile set
   can be moved between the three surface tokens. */
const STAGES = ['page', 'surface', 'soft'];

function ShadowsStructure() {
  if (!isBrowser) return null;
  var undo = cleanups();

  function init() {
    /* ============================================================
       1. Copy to clipboard + toast
       ============================================================ */
    /* Any [data-copy] element copies its value: the elevation rows, the ring rows, the context cards */
    undo.add(copyButtons('class'));

    /* ============================================================
       2. Sample stage switcher (elevation scale section)
       ============================================================ */

    const switcher = document.getElementById('stageSwitch');
    if (switcher) {
      const stages = [...document.querySelectorAll('[data-stage]')];
      undo.on(switcher, 'click', e => {
        const btn = e.target.closest('.stage-btn');
        if (!btn) return;
        const key = btn.dataset.stageSet;
        if (!STAGES.includes(key)) return;
        switcher.querySelectorAll('.stage-btn').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
        stages.forEach(el => { el.dataset.stage = key; });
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

export { ShadowsStructure };
export default ShadowsStructure;
