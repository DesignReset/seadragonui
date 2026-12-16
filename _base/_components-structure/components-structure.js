/* Components page: mobile nav, sidebar drawer and sidebar search
   (the Pages menu is handled by the Dropdown plugin: seadragonui/dropdown/dropdown.js) */
/* Usage, at the end of <body> or from your own JS:
     import { ComponentsStructure } from 'seadragonui';   // or SeadragonUI.ComponentsStructure from a script tag
     ComponentsStructure();
   Returns { destroy() }. */
import { isBrowser, onReady, cleanups } from '../dom.js';

function ComponentsStructure() {
  if (!isBrowser) return null;
  var undo = cleanups();

  function init() {
    /* Mobile nav and "Browse components" drawer */
    const menuBtn = document.getElementById('menuBtn');
    const mobileNav = document.getElementById('mobileNav');
    const drawerBtn = document.getElementById('drawerBtn');
    const sidebar = document.getElementById('sidebar');
    const scrim = document.getElementById('scrim');

    function setMobileNav(open) {
      mobileNav.hidden = !open;
      menuBtn.setAttribute('aria-expanded', open);
      menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }
    undo.on(menuBtn, 'click', () => setMobileNav(mobileNav.hidden));

    function setDrawer(open) {
      sidebar.classList.toggle('is-open', open);
      scrim.hidden = !open;
      drawerBtn.setAttribute('aria-expanded', open);
    }
    undo.on(drawerBtn, 'click', () => setDrawer(true));
    undo.on(document.getElementById('drawerClose'), 'click', () => setDrawer(false));
    undo.on(scrim, 'click', () => setDrawer(false));
    sidebar.querySelectorAll('.side-link').forEach(a => undo.on(a, 'click', () => setDrawer(false)));

    undo.on(document, 'keydown', e => {
      if (e.key !== 'Escape') return;
      setMobileNav(false);
      setDrawer(false);
    });

    /* Sidebar search: filters sidebar links and cards, hides empty groups/sections */
    const search = document.getElementById('search');
    // only sections that actually hold cards take part in content filtering
    const sections = [...document.querySelectorAll('#content > section')].filter(s => s.querySelector('.card'));
    const groups = [...sidebar.querySelectorAll('nav > div')];
    const noResults = document.getElementById('noResults');
    const divider = ['mb-16', 'border-b', 'pb-16'];

    if (!search) return;

    undo.on(search, 'input', () => {
      const q = search.value.trim().toLowerCase();
      const matches = el => !q || el.textContent.trim().toLowerCase().includes(q);

      groups.forEach(g => {
        const items = [...g.querySelectorAll('li')];
        items.forEach(li => { li.hidden = !matches(li); });
        g.hidden = items.every(li => li.hidden);
      });
      if (!sections.length) return;   // e.g. the colors page: sidebar-only filtering

      sections.forEach(s => {
        const cards = [...s.querySelectorAll('.card')];
        cards.forEach(c => { c.hidden = !matches(c); });
        s.hidden = cards.every(c => c.hidden);
      });

      // Divider under every visible section except the last one
      const visible = sections.filter(s => !s.hidden);
      visible.forEach((s, i) => divider.forEach(cls => s.classList.toggle(cls, i < visible.length - 1)));
      if (noResults) noResults.hidden = visible.length > 0;
    });
  }

  onReady(init);

  return {
    destroy: function () {
      document.removeEventListener('DOMContentLoaded', init);
      undo.run();
    }
  };
}

export { ComponentsStructure };
export default ComponentsStructure;
