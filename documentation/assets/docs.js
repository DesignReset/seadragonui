/*!
 * Cork Admin — documentation behaviour
 * ---------------------------------------------------------------------------
 * Renders the sidebar nav and the prev/next cards from assets/docs-nav.js
 * (the only place the nav is defined), then wires up:
 *
 *   1. Sidebar nav + active item + scroll into view
 *   2. Prev / next cards from the nav order
 *   3. "Edit on GitHub" + the sidebar GitHub link, from DOCS_REPO
 *   4. "On this page" list + scroll spy
 *   5. Nav search (filters items, hides empty groups) + Cmd/Ctrl K
 *   6. Tabbed code blocks, remembered in localStorage and synced everywhere
 *   7. Preview / Code tabs
 *   8. Copy buttons with a brief "Copied" state
 *   9. The mobile drawer: backdrop, Esc, focus trap
 *  10. The two-icon theme control (reuses ModeToggle, adds no second mechanism)
 *  11. The LTR / RTL control (reuses Direction, adds no second mechanism)
 *
 * Every page loads this file after docs-nav.js. Markup contracts are described
 * above each section, and components/_template.html shows all of them in use.
 * ------------------------------------------------------------------------- */
(function () {
  'use strict';

  var body = document.body;
  if (!body || !body.classList.contains('docs')) return;

  var BASE = body.getAttribute('data-docs-base') || '';
  var PAGE = body.getAttribute('data-docs-page') || '';
  var NAV = window.DOCS_NAV || [];
  var REPO = window.DOCS_REPO || { url: '#', editBase: '' };

  var PKG_STORE_KEY = 'cork-docs-pkg';

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function readStore(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* private mode */ }
  }

  /* Inline SVG helpers — the project has no icon library, icons are hand-written */
  var ICON = {
    arrowLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5m6-7-7 7 7 7"/></svg>',
    arrowRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-6-7 7 7-7 7"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>'
  };

  /* =========================================================================
     1. Sidebar nav — rendered from DOCS_NAV
     Markup contract: <nav id="docsNav"></nav> (empty; filled here)
     ====================================================================== */
  var navRoot = document.getElementById('docsNav');

  function renderNav() {
    if (!navRoot) return;
    navRoot.replaceChildren();

    NAV.forEach(function (group) {
      var wrap = el('div', 'docs-nav__group');
      var heading = el('p', 'docs-nav__title', group.title);
      var list = el('ul', 'docs-nav__list');

      (group.items || []).forEach(function (item) {
        var li = el('li');
        var a = el('a', 'docs-nav__link', item.title);
        a.href = BASE + item.href;
        if (item.href === PAGE) a.setAttribute('aria-current', 'page');
        li.appendChild(a);
        list.appendChild(li);
      });

      if (!(group.items || []).length) {
        list.appendChild(el('li', 'docs-nav__empty', 'Nothing here yet.'));
      }

      wrap.appendChild(heading);
      wrap.appendChild(list);
      navRoot.appendChild(wrap);
    });

    // Bring the current page into view inside the sidebar's own scroller
    var current = navRoot.querySelector('[aria-current="page"]');
    if (current && current.scrollIntoView) {
      current.scrollIntoView({ block: 'nearest' });
    }
  }
  renderNav();

  /* =========================================================================
     2. Prev / next — built from the flattened nav order
     Markup contract: <nav id="docsPrevNext"></nav>
     ====================================================================== */
  function flatNav() {
    var out = [];
    NAV.forEach(function (group) {
      (group.items || []).forEach(function (item) { out.push(item); });
    });
    return out;
  }

  function renderPrevNext() {
    var mount = document.getElementById('docsPrevNext');
    if (!mount) return;

    var flat = flatNav();
    var index = -1;
    for (var i = 0; i < flat.length; i++) {
      if (flat[i].href === PAGE) { index = i; break; }
    }
    // Pages outside the nav (the template) get no prev/next at all
    if (index === -1) { mount.remove(); return; }

    var prev = index > 0 ? flat[index - 1] : null;
    var next = index < flat.length - 1 ? flat[index + 1] : null;
    if (!prev && !next) { mount.remove(); return; }

    function card(item, kind) {
      if (!item) return el('div', 'docs-prevnext__slot');
      var a = el('a', 'docs-prevnext__card docs-prevnext__card--' + kind);
      a.href = BASE + item.href;
      a.appendChild(el('span', 'docs-prevnext__label', kind === 'prev' ? 'Previous' : 'Next'));

      var title = el('span', 'docs-prevnext__title');
      if (kind === 'prev') {
        title.insertAdjacentHTML('afterbegin', ICON.arrowLeft);
        title.appendChild(document.createTextNode(item.title));
      } else {
        title.appendChild(document.createTextNode(item.title));
        title.insertAdjacentHTML('beforeend', ICON.arrowRight);
      }
      a.appendChild(title);
      return a;
    }

    mount.replaceChildren(card(prev, 'prev'), card(next, 'next'));
  }
  renderPrevNext();

  /* =========================================================================
     3. GitHub links — one place to configure them (DOCS_REPO in docs-nav.js)
     ====================================================================== */
  (function wireRepoLinks() {
    var repoLinks = document.querySelectorAll('[data-docs-repo]');
    Array.prototype.forEach.call(repoLinks, function (a) {
      a.href = REPO.url || '#';
    });

    var edit = document.querySelector('[data-docs-edit]');
    if (!edit) return;
    if (REPO.editBase && PAGE) {
      edit.href = REPO.editBase.replace(/\/?$/, '/') + PAGE;
    } else {
      edit.href = '#';
      edit.title = 'Placeholder — set DOCS_REPO.editBase in assets/docs-nav.js';
    }
  })();

  /* =========================================================================
     4. "On this page" + scroll spy
     Built from every h2[id] / h3[id] inside .docs-prose.
     Markup contract: <aside class="docs-toc" id="docsToc"></aside>
     ====================================================================== */
  (function buildToc() {
    var mount = document.getElementById('docsToc');
    var prose = document.querySelector('.docs-prose');
    if (!mount || !prose) return;

    var headings = prose.querySelectorAll('h2[id], h3[id]');
    if (!headings.length) { mount.replaceChildren(); return; }

    var title = el('p', 'docs-toc__title');
    title.insertAdjacentHTML('afterbegin', ICON.list);
    title.appendChild(document.createTextNode('On this page'));

    var list = el('ul', 'docs-toc__list');
    var links = [];

    Array.prototype.forEach.call(headings, function (h) {
      var li = el('li', 'docs-toc__item' + (h.tagName === 'H3' ? ' docs-toc__item--sub' : ''));
      var a = el('a', 'docs-toc__link', (h.textContent || '').trim());
      a.href = '#' + h.id;
      li.appendChild(a);
      list.appendChild(li);
      links.push({ link: a, target: h });
    });

    mount.replaceChildren(title, list);

    if (!('IntersectionObserver' in window)) return;

    var seen = new Map();
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { seen.set(entry.target, entry.isIntersecting); });
      var active = null;
      for (var i = 0; i < links.length; i++) {
        if (seen.get(links[i].target)) { active = links[i]; break; }
      }
      links.forEach(function (pair) {
        pair.link.classList.toggle('is-active', pair === active);
      });
    }, { rootMargin: '-80px 0px -70% 0px' });

    links.forEach(function (pair) { io.observe(pair.target); });
  })();

  /* =========================================================================
     5. Nav search + Cmd/Ctrl K
     ====================================================================== */
  (function wireSearch() {
    var search = document.getElementById('docsSearch');
    if (!search || !navRoot) return;

    // Show the shortcut the way this platform writes it
    var isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || '');
    var hint = document.querySelector('[data-docs-kbd]');
    if (hint && isMac) hint.textContent = '⌘K';

    // The top bar's search icon opens the drawer and lands in the field
    var searchBtn = document.getElementById('docsSearchBtn');
    if (searchBtn) {
      searchBtn.addEventListener('click', function () {
        setDrawer(true);
        search.focus();
      });
    }

    var empty = el('p', 'docs-nav__empty', 'No pages match that search.');
    empty.hidden = true;
    navRoot.appendChild(empty);

    search.addEventListener('input', function () {
      var q = search.value.trim().toLowerCase();
      var groups = navRoot.querySelectorAll('.docs-nav__group');
      var anyVisible = false;

      Array.prototype.forEach.call(groups, function (group) {
        var items = group.querySelectorAll('.docs-nav__list > li');
        var visible = 0;

        Array.prototype.forEach.call(items, function (li) {
          var link = li.querySelector('.docs-nav__link');
          if (!link) return;                     // the "Nothing here yet." row
          var hit = !q || link.textContent.toLowerCase().indexOf(q) !== -1;
          li.hidden = !hit;
          if (hit) visible++;
        });

        // A group with no matching item is hidden entirely, heading included
        group.hidden = q ? visible === 0 : false;
        if (!group.hidden) anyVisible = true;
      });

      empty.hidden = !q || anyVisible;
    });

    document.addEventListener('keydown', function (e) {
      var isK = e.key === 'k' || e.key === 'K';
      if (isK && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (window.matchMedia('(max-width: 63.99rem)').matches) setDrawer(true);
        search.focus();
        search.select();
      }
      if (e.key === 'Escape' && document.activeElement === search && search.value) {
        search.value = '';
        search.dispatchEvent(new Event('input'));
      }
    });
  })();

  /* =========================================================================
     6. Tabbed code blocks
     Markup contract:
       <div class="docs-code" data-code-tabs="pkg">
         <div class="docs-code__bar">
           <div class="docs-code__tabs" role="tablist" aria-label="…">
             <button class="docs-tab" type="button" role="tab" data-tab="npm" aria-selected="true">npm</button>
           </div>
           <button class="docs-copy" type="button" data-copy>…</button>
         </div>
         <div class="docs-code__body">
           <pre data-panel="npm"><code>…</code></pre>
           <pre data-panel="pnpm" hidden><code>…</code></pre>
         </div>
       </div>
     Blocks sharing a data-code-tabs value stay in sync, and the choice is
     remembered across pages.
     ====================================================================== */
  (function wireCodeTabs() {
    var blocks = Array.prototype.slice.call(document.querySelectorAll('[data-code-tabs]'));
    if (!blocks.length) return;

    function applyToBlock(block, value) {
      var tabs = block.querySelectorAll('.docs-tab[data-tab]');
      var panels = block.querySelectorAll('[data-panel]');
      var known = false;

      Array.prototype.forEach.call(tabs, function (t) {
        if (t.getAttribute('data-tab') === value) known = true;
      });
      if (!known) return;                        // this block has no such tab

      Array.prototype.forEach.call(tabs, function (t) {
        var on = t.getAttribute('data-tab') === value;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      });
      Array.prototype.forEach.call(panels, function (p) {
        p.hidden = p.getAttribute('data-panel') !== value;
      });
    }

    function applyAll(group, value) {
      blocks.forEach(function (block) {
        if (block.getAttribute('data-code-tabs') === group) applyToBlock(block, value);
      });
    }

    blocks.forEach(function (block) {
      var group = block.getAttribute('data-code-tabs');
      var tabs = block.querySelectorAll('.docs-tab[data-tab]');

      Array.prototype.forEach.call(tabs, function (tab, i) {
        tab.addEventListener('click', function () {
          var value = tab.getAttribute('data-tab');
          applyAll(group, value);
          if (group === 'pkg') writeStore(PKG_STORE_KEY, value);
        });

        // Arrow-key movement inside the tab row
        tab.addEventListener('keydown', function (e) {
          var step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          var nextTab = tabs[(i + step + tabs.length) % tabs.length];
          nextTab.focus();
          nextTab.click();
        });
      });
    });

    // Restore the remembered package manager
    var saved = readStore(PKG_STORE_KEY);
    if (saved) applyAll('pkg', saved);

    // Keep other open docs tabs in sync
    window.addEventListener('storage', function (e) {
      if (e.key === PKG_STORE_KEY && e.newValue) applyAll('pkg', e.newValue);
    });
  })();

  /* =========================================================================
     7. Preview / Code tabs
     Markup contract:
       <div class="docs-example">
         <div class="docs-example__bar">
           <div class="docs-code__tabs" role="tablist" aria-label="Example view">
             <button class="docs-tab" type="button" role="tab" data-example-tab="preview" aria-selected="true">Preview</button>
             <button class="docs-tab" type="button" role="tab" data-example-tab="code" aria-selected="false">Code</button>
           </div>
           <button class="docs-copy" type="button" data-copy>…</button>
         </div>
         <div class="docs-example__panel docs-example__preview" data-example-panel="preview">…</div>
         <div class="docs-example__panel" data-example-panel="code" hidden><pre><code>…</code></pre></div>
       </div>
     ====================================================================== */
  (function wireExamples() {
    var examples = document.querySelectorAll('.docs-example');
    Array.prototype.forEach.call(examples, function (box) {
      var tabs = box.querySelectorAll('.docs-tab[data-example-tab]');
      var panels = box.querySelectorAll('[data-example-panel]');
      if (!tabs.length) return;

      function select(value) {
        Array.prototype.forEach.call(tabs, function (t) {
          var on = t.getAttribute('data-example-tab') === value;
          t.setAttribute('aria-selected', String(on));
          t.tabIndex = on ? 0 : -1;
        });
        Array.prototype.forEach.call(panels, function (p) {
          p.hidden = p.getAttribute('data-example-panel') !== value;
        });
      }

      Array.prototype.forEach.call(tabs, function (tab, i) {
        tab.addEventListener('click', function () {
          select(tab.getAttribute('data-example-tab'));
        });
        tab.addEventListener('keydown', function (e) {
          var step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          var nextTab = tabs[(i + step + tabs.length) % tabs.length];
          nextTab.focus();
          nextTab.click();
        });
      });
    });
  })();

  /* =========================================================================
     8. Copy buttons
     Any [data-copy] copies the code of the block it sits in. For a
     Preview/Code example it always copies the Code panel, whichever tab is on.
     ====================================================================== */
  (function wireCopy() {
    function textFor(btn) {
      var box = btn.closest('.docs-code, .docs-example');
      if (!box) return '';
      var codePanel = box.querySelector('[data-example-panel="code"] pre');
      if (codePanel) return codePanel.innerText;

      var pres = Array.prototype.slice.call(box.querySelectorAll('pre'));
      var visible = pres.filter(function (p) { return !p.hidden; })[0] || pres[0];
      return visible ? visible.innerText : '';
    }

    function copy(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).then(function () { return true; },
          function () { return fallback(text); });
      }
      return Promise.resolve(fallback(text));
    }

    // The Clipboard API needs a secure context — file:// pages fall back here
    function fallback(text) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      return ok;
    }

    document.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-copy]') : null;
      if (!btn) return;
      var text = textFor(btn);
      if (!text) return;

      copy(text).then(function (ok) {
        if (!ok) return;
        btn.classList.add('is-done');
        clearTimeout(btn._copyTimer);
        btn._copyTimer = setTimeout(function () { btn.classList.remove('is-done'); }, 1600);
      });
    });
  })();

  /* =========================================================================
     9. Mobile drawer — backdrop, Esc, focus trap
     ====================================================================== */
  var sidebar = document.getElementById('docsSidebar');
  var scrim = document.getElementById('docsScrim');
  var openBtn = document.getElementById('docsMenuBtn');
  var closeBtn = document.getElementById('docsDrawerClose');
  var lastFocused = null;

  function focusables() {
    if (!sidebar) return [];
    return Array.prototype.slice
      .call(sidebar.querySelectorAll('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])'))
      .filter(function (node) {
        return node.offsetParent !== null && !node.closest('[hidden]');
      });
  }

  function setDrawer(open) {
    if (!sidebar) return;
    sidebar.classList.toggle('is-open', open);
    if (scrim) scrim.hidden = !open;
    if (openBtn) openBtn.setAttribute('aria-expanded', String(open));
    document.documentElement.style.overflow = open ? 'hidden' : '';

    if (open) {
      lastFocused = document.activeElement;
      var first = closeBtn || focusables()[0];
      if (first) first.focus();
    } else if (lastFocused && lastFocused.focus) {
      lastFocused.focus();
      lastFocused = null;
    }
  }

  if (openBtn) openBtn.addEventListener('click', function () { setDrawer(true); });
  if (closeBtn) closeBtn.addEventListener('click', function () { setDrawer(false); });
  if (scrim) scrim.addEventListener('click', function () { setDrawer(false); });

  if (sidebar) {
    // Tapping a nav link in the drawer closes it
    sidebar.addEventListener('click', function (e) {
      var link = e.target.closest ? e.target.closest('.docs-nav__link') : null;
      if (link && sidebar.classList.contains('is-open')) setDrawer(false);
    });
  }

  document.addEventListener('keydown', function (e) {
    if (!sidebar || !sidebar.classList.contains('is-open')) return;

    if (e.key === 'Escape') { setDrawer(false); return; }
    if (e.key !== 'Tab') return;

    var nodes = focusables();
    if (!nodes.length) return;
    var first = nodes[0];
    var last = nodes[nodes.length - 1];

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    } else if (!sidebar.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  });

  // Leaving the drawer range reopens the page scroll and resets the panel
  var wide = window.matchMedia('(min-width: 64rem)');
  function onWide(e) { if (e.matches) setDrawer(false); }
  if (wide.addEventListener) wide.addEventListener('change', onWide);

  /* =========================================================================
     10. Theme control — three buttons driving the existing ModeToggle API
     window.docsMode is the instance created in each page's <head>. The buttons
     track the reader's preference (light / dark / system), not the appearance
     in force, so System stays lit while the OS is the one choosing.
     ====================================================================== */
  (function wireTheme() {
    var buttons = document.querySelectorAll('[data-docs-theme]');
    if (!buttons.length) return;
    var api = window.docsMode;

    function current() {
      // Fall back to the appearance if the page is running an older plugin
      if (api && api.preference) return api.preference();
      return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    }

    function sync() {
      var pref = current();
      Array.prototype.forEach.call(buttons, function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-docs-theme') === pref));
      });
    }

    Array.prototype.forEach.call(buttons, function (b) {
      b.addEventListener('click', function () {
        var mode = b.getAttribute('data-docs-theme');
        if (api && api.set) api.set(mode);
        else document.documentElement.classList.toggle('dark', mode === 'dark');
        sync();
      });
    });

    sync();
    // The OS can flip the theme while no choice is stored. Nothing about the
    // buttons changes then — System is already the lit one — but the class on
    // <html> does, so re-sync in case this page is running without the plugin.
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', function () { setTimeout(sync, 0); });
    }
  })();

  /* =========================================================================
     11. Direction control — drives the shared Direction plugin
     The plugin (_base/_direction/direction.js) owns the state and the stored
     value, and each page calls it from <head> so the saved direction is applied
     before the body paints. This only wires the buttons and keeps them in step,
     the same way section 10 does for ModeToggle.
     ====================================================================== */
  (function wireDirection() {
    var buttons = document.querySelectorAll('[data-docs-dir]');
    if (!buttons.length) return;
    var root = document.documentElement;
    var api = window.docsDir;

    function current() {
      return root.getAttribute('dir') === 'rtl' ? 'rtl' : 'ltr';
    }

    function sync() {
      var dir = current();
      Array.prototype.forEach.call(buttons, function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-docs-dir') === dir));
      });
    }

    Array.prototype.forEach.call(buttons, function (b) {
      b.addEventListener('click', function () {
        var dir = b.getAttribute('data-docs-dir');
        if (api && api.set) api.set(dir);
        else root.setAttribute('dir', dir);   // plugin missing: still usable
        sync();
      });
    });

    sync();

    // The direction can also change from another tab, which the plugin applies
    // to <html> on its own. Watching the attribute catches every source.
    if (window.MutationObserver) {
      new MutationObserver(sync).observe(root, {
        attributes: true,
        attributeFilter: ['dir']
      });
    }
  })();
})();
