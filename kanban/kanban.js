/*!
 * Kanban: jKanban, wearing the kit's clothes
 *
 * jKanban draws columns of draggable cards, drags the columns themselves,
 * and restricts which columns will accept which cards. It is 1.2k stars of
 * genuinely useful code and it was last published in December 2020.
 *
 * THE NAME IS `Kanban`. The library's own is `jKanban`, and
 * `Kanban.library` returns it.
 *
 * Markup:
 *   <link rel="stylesheet" href="../seadragonui/kanban/kanban.css">
 *
 *   <div class="kanban" data-kanban>
 *     <section class="kanban-column" data-kanban-column="todo"
 *              data-kanban-title="To do">
 *       <article class="kanban-card" data-kanban-card="t1">Audit empty states</article>
 *     </section>
 *   </div>
 *
 *   <script src="seadragonui/vendor/jkanban/jkanban.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Kanban();</script>
 *
 * With a bundler (npm i jkanban):
 *   import { Kanban } from 'seadragonui';   // or 'seadragonui/kanban'
 *   Kanban();
 *
 *   jKanban itself still needs a script tag. It is written for one, and throws
 *   when Vite, Rollup or esbuild puts it in an ES module. Copy
 *   node_modules/jkanban/dist/jkanban.min.js next to your page and load it
 *   before your own code; Kanban() finds it on window.
 *
 * Usage:
 *   Kanban()                      every [data-kanban] on the page
 *   Kanban.create(el, options)    one board
 *   Kanban.get(el)                the instance, or the one around el
 *   Kanban.all()                  every instance on the page
 *   Kanban.defaults               the live defaults
 *   Kanban.library                the jKanban default, or window.jKanban
 *
 * Instance:
 *   .kanban                    the jKanban instance
 *   .el / .container
 *   .addCard(columnId, card)   { id, title, meta, class }
 *   .removeCard(id)
 *   .moveCard(id, columnId, index)
 *   .cards(columnId)           card elements, or all of them
 *   .column(id)                the column element
 *   .counts()                  { columnId: n, ... }
 *   .toJSON()                  the board as data, read from the DOM
 *   .destroy()
 *
 * Events (all bubble from the root):
 *   'kanban:drop'    { board, card, from, to, index, by }   a card landed
 *   'kanban:change'  { board, columns }                     the board changed
 *   'kanban:add'     { board, card, column }
 *   'kanban:remove'  { board, card, column }
 *   'kanban:click'   { board, card, column }
 *   'kanban:button'  { board, column }                      the add button
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS WRAPPER FIXES, AND WHY IT IS NOT JUST A COAT OF PAINT
 *
 * Three things about jKanban would be wrong to ship as they are. None of
 * them is a criticism of the library — it is six years old and was written
 * to a different brief — but all three matter for a kanban specifically,
 * because a kanban's entire content is text that somebody typed.
 *
 * 1. TITLES ARE WRITTEN WITH innerHTML. Four times, raw, on both board and
 *    card titles. A card called `<img src=x onerror=alert(1)>` executes. The
 *    content of a kanban is user data almost by definition, so this wrapper
 *    escapes every title by default and makes you ask for HTML with
 *    `html: true`. See `esc()` and `title()` below.
 *
 * 2. DRAGGING IS SWITCHED OFF BELOW 700px. Not the layout — the whole drag
 *    setup. jkanban.js line 80 reads
 *      `if (window.innerWidth > self.options.responsive) { ...all of it... }`
 *    so on a narrow window neither drake is ever constructed and a board is
 *    simply inert. It is also measured once, at init, so a desktop window
 *    resized narrow keeps working and a narrow one widened does not start.
 *    This wrapper passes `responsive: 0`, which makes the test
 *    `innerWidth > 0` and always true. Touch dragging then works, because
 *    dragula has handled touch since 3.x.
 *
 * 3. THERE IS NO KEYBOARD SUPPORT AND NO ARIA. Not partial: the library
 *    contains no `keydown`, no `tabindex`, no `role` and no `aria-`
 *    anything. A board that can only be operated with a mouse is not usable
 *    by a lot of people, so this file adds the whole keyboard layer itself —
 *    Space to pick up, arrows to move, Space to drop, Escape to cancel —
 *    plus the roles, the labels and a live region. That is the largest part
 *    of this file and it is the reason it is long.
 *
 * It also scopes `enableAllBoards`, which the library runs against the whole
 * document rather than its own element; see the comment where it is
 * replaced.
 *
 * WHAT IT DOES NOT FIX. jKanban's `options.boards` does not stay in step
 * with the DOM once anything has been dragged, so this component never reads
 * it back — `toJSON()` and `counts()` walk the DOM, which is the only thing
 * that is true. `addElement` takes `(boardID, element)` in 1.3.1 and has no
 * position argument, whatever the README on master says, so inserting at an
 * index is done here rather than through the library.
 */
import {
  isBrowser, mergeDefined, toArrayOrEmpty, emit, onReady,
  flag, warner, vendorLib
} from '../_base/dom.js';

var DEFAULTS = {
  /* ---- content ---------------------------------------------------------- */
  boards: null,            /* array; default is to read the markup           */
  html: false,             /* treat titles as HTML instead of escaping them  */

  /* ---- behaviour --------------------------------------------------------- */
  dragCards: true,
  dragColumns: false,      /* off by default: rearranging columns by accident
                              while reaching for a card is a bad surprise    */
  addButton: false,
  addLabel: '+',
  counts: true,            /* a card count beside each column title          */
  keyboard: true,
  announce: true,          /* a live region describing keyboard moves        */

  /* ---- layout ------------------------------------------------------------ */
  columnWidth: null,       /* null leaves it to CSS; see kanban.css          */
  gutter: null,

  /* ---- the rest ----------------------------------------------------------- */
  options: null,           /* raw jKanban options, merged over ours          */
  jKanban: null,           /* the library; window.jKanban when not given     */
  onDrop: null,
  onChange: null
};

var instances = [];
var warn = warner('kanban');

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();
var seq = 0;

/* ======================================================================= *
   Helpers
   ======================================================================= */

/* The whole of this component's XSS story. jKanban writes titles with
   innerHTML, so a title that has been through here arrives as text: the
   entities render as the characters they stand for and nothing executes.
   Escaping on the way in rather than patching innerHTML on the way out
   means the library keeps its own code path and there is one place to
   look. */
function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

/* jKanban builds selectors by concatenation — `'[data-id="' + id + '"]'` —
   so an id with a quote or a bracket in it does not fail loudly, it makes
   findBoard and findElement throw a SyntaxError from somewhere else
   entirely. Catch it at the door instead. */
function badId(id) {
  return /["'\\\[\]]/.test(String(id));
}

/* An absent attribute and an empty one mean opposite things here, so this
   must not treat them alike. `data-kanban-drag-to` missing is "no
   restriction"; `data-kanban-drag-to=""` is "this column lets nothing
   leave it", which is how a terminal column is written. Testing the string
   for truthiness would collapse the second into the first and quietly give
   a locked column free movement. */
function csv(value) {
  if (value === null || value === undefined) return null;
  return String(value).split(',').map(function (s) { return s.trim(); })
    .filter(function (s) { return s.length; });
}

/* ======================================================================= *
   Reading a board out of the page
   ======================================================================= */

/* The kit is markup-first everywhere else and there is no reason for this
   to be the exception: a board written as sections and articles is still a
   board with the script switched off, and it is what a server-rendered
   page already has. jKanban takes a `boards` array, so this reads one out
   of the DOM and hands it over. The original markup is then replaced by
   jKanban's own, which is why destroy() keeps a copy of it. */
function readMarkup(el, opts) {
  var columns = toArrayOrEmpty(el.querySelectorAll('[data-kanban-column]'));
  if (!columns.length) return null;

  return columns.map(function (col) {
    var id = col.getAttribute('data-kanban-column');
    var cards = toArrayOrEmpty(col.querySelectorAll('[data-kanban-card]'));
    var dragTo = csv(col.getAttribute('data-kanban-drag-to'));

    var out = {
      id: id,
      title: col.getAttribute('data-kanban-title') ||
             (col.querySelector('[data-kanban-column-title]') || {}).textContent ||
             id,
      item: cards.map(function (card) {
        return {
          id: card.getAttribute('data-kanban-card') || '',
          /* textContent when escaping, innerHTML when the page has said
             its card bodies are markup it wrote. */
          title: opts.html ? card.innerHTML.trim() : card.textContent.trim(),
          'class': csv(card.getAttribute('data-kanban-card-class')) || []
        };
      })
    };

    /* dragTo is SET ONLY WHEN THERE IS ONE, never set to null.
       jkanban.js guards it with `if (boardJSON.dragTo !== undefined)` and
       then calls `.indexOf` on it, so a null sails through the guard and
       throws out of dragula's drag handler — on every pointer drag from
       any column without a restriction, which is most of them. The key
       has to be absent, not empty. */
    if (dragTo) out.dragTo = dragTo;
    return out;
  });
}

/* ======================================================================= *
   One board
   ======================================================================= */

function read(el, opts) {
  function attr(name) { return el.getAttribute('data-kanban-' + name); }

  if (attr('add-label') !== null) opts.addLabel = attr('add-label');
  if (attr('column-width') !== null) opts.columnWidth = attr('column-width');
  if (attr('gutter') !== null) opts.gutter = attr('gutter');

  if (el.hasAttribute('data-kanban-html')) opts.html = flag(el, 'data-kanban-html', false);
  if (el.hasAttribute('data-kanban-drag-cards')) opts.dragCards = flag(el, 'data-kanban-drag-cards', true);
  if (el.hasAttribute('data-kanban-drag-columns')) opts.dragColumns = flag(el, 'data-kanban-drag-columns', false);
  if (el.hasAttribute('data-kanban-add-button')) opts.addButton = flag(el, 'data-kanban-add-button', false);
  if (el.hasAttribute('data-kanban-counts')) opts.counts = flag(el, 'data-kanban-counts', true);
  if (el.hasAttribute('data-kanban-keyboard')) opts.keyboard = flag(el, 'data-kanban-keyboard', true);

  return opts;
}

function build(el, options) {
  if (byElement.has(el)) return byElement.get(el);

  /* Declared here, not at module scope: the callbacks in `config` below
     close over it, and a module-level `api` would mean the second board on
     a page silently rebound the first one's callbacks to itself. */
  var api = null;

  var opts = read(el, mergeDefined(DEFAULTS, options || {}));

  /* Looked up here, not on import: it is an optional install, and on a
     script-tag page its file may load after this one. */
  var Library = vendorLib('jKanban', opts.jKanban);
  if (!Library) {
    throw new Error('seadragonui/kanban needs jKanban: npm i jkanban, then load its ' +
      'dist/jkanban.min.js with a script tag first, or pass it as the jKanban option.');
  }

  /* Copied, not used in place. The titles are escaped below, and escaping
     a caller's own array would rewrite their data underneath them — and
     twice over if they built two boards from the same one. */
  var boards = opts.boards
    ? opts.boards.map(function (b) {
        var out = mergeDefined({}, b);
        out.item = (b.item || []).map(function (c) { return mergeDefined({}, c); });
        return out;
      })
    : readMarkup(el, opts);

  if (!boards || !boards.length) {
    warn('empty', 'a [data-kanban] has no [data-kanban-column] children and no ' +
                  'boards option, so there is nothing to build.');
    return null;
  }

  var seen = {};
  for (var i = 0; i < boards.length; i++) {
    var bid = boards[i].id;
    if (!bid) { warn('noid', 'every column needs a data-kanban-column id.'); return null; }
    if (badId(bid)) {
      warn('badid', 'column id "' + bid + '" contains a quote, backslash or bracket. ' +
                    'jKanban builds selectors by string concatenation, so that id ' +
                    'will throw from findBoard() rather than here.');
      return null;
    }
    if (seen[bid]) {
      warn('dupid', 'two columns share the id "' + bid + '"; findBoard() returns the first.');
    }
    seen[bid] = true;

    /* Same null-vs-absent trap as in readMarkup, for a caller who built
       the array themselves and wrote `dragTo: null` for "no restriction".
       jKanban tests the key against undefined and then indexes it. */
    if (boards[i].dragTo === null) delete boards[i].dragTo;

    /* Escape on the way in. See esc(). */
    if (!opts.html) {
      boards[i].title = esc(boards[i].title);
      (boards[i].item || []).forEach(function (card) { card.title = esc(card.title); });
    }
  }

  /* jKanban takes a SELECTOR, not an element, and calls
     document.querySelector on it — so the root needs an id that is
     certainly unique and certainly selectable. */
  if (!el.id) el.id = 'kanban-' + (++seq);
  var original = el.innerHTML;
  el.innerHTML = '';

  var config = {
    element: '#' + (window.CSS && CSS.escape ? CSS.escape(el.id) : el.id),
    boards: boards,
    dragItems: !!opts.dragCards,
    dragBoards: !!opts.dragColumns,

    /* THE 700px GATE. jkanban.js line 80 wraps every line of drag setup in
       `if (window.innerWidth > self.options.responsive)`, so the default
       '700' means a narrow window gets no drag at all — not a simplified
       drag, none, with self.drake left undefined. Zero makes the test
       always true. Touch works from there because dragula handles it. */
    responsive: 0,

    itemAddOptions: {
      enabled: !!opts.addButton,
      content: opts.addLabel,
      'class': 'kanban-title-button',
      footer: false
    },

    dragEl: function (card, source) {
      emit(el, 'kanban:dragstart', { board: api, card: card, from: source });
    },
    dropEl: function (card, target, source, sibling) {
      /* Runs before the DOM has settled, so the index is read on the next
         frame in afterDrop(). Returning false here cancels the drop, which
         is how a listener vetoes one. */
      var ev = emit(el, 'kanban:beforedrop', {
        board: api, card: card, from: columnOf(source), to: columnOf(target)
      });
      if (ev.defaultPrevented) return false;
      afterDrop(card, source, target, 'pointer');
    },
    buttonClick: function (node, boardId) {
      emit(el, 'kanban:button', { board: api, column: boardId });
    },
    click: function (card) {
      emit(el, 'kanban:click', {
        board: api, card: card, column: columnOf(card.parentNode)
      });
    }
  };

  if (opts.columnWidth) config.widthBoard = opts.columnWidth;
  if (opts.gutter) config.gutter = opts.gutter;

  /* The escape hatch, last so it beats everything above. */
  if (opts.options) config = mergeDefined(config, opts.options);

  var kanban;
  try {
    kanban = new Library(config);
  } catch (e) {
    warn('construct', 'jKanban refused the configuration: ' + e.message);
    el.innerHTML = original;
    return null;
  }

  var container = el.querySelector('.kanban-container');

  /* ---------------------------------------------------------------------
     enableAllBoards, scoped.

     The library's version is
       document.querySelectorAll('.kanban-board')
     with no reference to its own element, so on a page with two boards,
     dragging a card in one of them clears the disabled-board class on the
     other's columns too — the second board's dragTo restrictions stop
     being visible halfway through an unrelated drag.

     The drag handlers call `self.enableAllBoards()`, and `self` is the
     instance, so replacing the property replaces what they call.
     --------------------------------------------------------------------- */
  kanban.enableAllBoards = function () {
    toArrayOrEmpty(el.querySelectorAll('.kanban-board')).forEach(function (b) {
      b.classList.remove('disabled-board');
    });
  };

  /* ---------------------------------------------------------------------
     Live region
     --------------------------------------------------------------------- */
  var live = null;
  if (opts.announce) {
    live = document.createElement('div');
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('aria-atomic', 'true');
    /* Off-screen rather than display:none, which is not announced. */
    live.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;' +
                         'padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0';
    el.appendChild(live);
  }
  function say(message) { if (live) live.textContent = message; }

  /* ---------------------------------------------------------------------
     Reading the board back out of the DOM.

     Never out of kanban.options.boards: that array is the configuration it
     was built from and it is not updated when a card is dragged, which is
     jkanban issue #163. The DOM is the only thing that is true.
     --------------------------------------------------------------------- */
  function columns() { return toArrayOrEmpty(el.querySelectorAll('.kanban-board')); }
  function listOf(col) { return col.querySelector('.kanban-drag'); }
  function cardsIn(col) { return toArrayOrEmpty(col.querySelectorAll('.kanban-item')); }
  function columnOf(node) {
    var col = node && node.closest ? node.closest('.kanban-board') : null;
    return col ? col.dataset.id : null;
  }
  function titleOf(col) {
    var t = col.querySelector('.kanban-title-board');
    return t ? t.textContent.trim() : col.dataset.id;
  }

  /* ---------------------------------------------------------------------
     Counts and labels
     --------------------------------------------------------------------- */
  function paint() {
    columns().forEach(function (col, ci) {
      var list = cardsIn(col);
      var head = col.querySelector('.kanban-board-header');
      var titleEl = head ? head.querySelector('.kanban-title-board') : null;

      /* jKanban builds the column head as a bare <header> inside a <div>.
         A <header> that is not inside an article, aside, nav or section is
         a `banner` landmark — the page-level one, of which there is meant
         to be exactly one per document. A four-column board therefore
         announces four banners, and two boards on a page announce eight,
         which turns the landmark list into noise and buries the real
         banner. role="none" drops the element's own semantics while its
         children keep theirs, so the title still reads.

         The column itself becomes the labelled group instead, which is
         what the header was standing in for. */
      if (head && head.getAttribute('role') !== 'none') {
        head.setAttribute('role', 'none');
        if (titleEl) {
          if (!titleEl.id) titleEl.id = el.id + '-col-' + ci;
          col.setAttribute('role', 'group');
          col.setAttribute('aria-labelledby', titleEl.id);
        }
      }

      if (opts.counts) {
        var badge = col.querySelector('.kanban-count');
        if (head && !badge) {
          badge = document.createElement('span');
          badge.className = 'kanban-count';
          badge.setAttribute('aria-hidden', 'true');
          if (titleEl && titleEl.nextSibling) head.insertBefore(badge, titleEl.nextSibling);
          else if (head) head.appendChild(badge);
        }
        if (badge) badge.textContent = String(list.length);
      }

      /* The count is aria-hidden and said in the column's own label
         instead, so a screen reader hears "To do, 3 cards" once rather
         than a title and a loose number. */
      var l = listOf(col);
      if (l) {
        l.setAttribute('role', 'list');
        l.setAttribute('aria-label', titleOf(col) + ', ' + list.length +
                       (list.length === 1 ? ' card' : ' cards'));
      }

      list.forEach(function (card, i) { label(card, col, i, list.length); });
    });
  }

  function label(card, col, index, total) {
    card.setAttribute('role', 'listitem');
    card.setAttribute('aria-roledescription', 'card');
    if (opts.keyboard && opts.dragCards) {
      if (!card.hasAttribute('tabindex')) card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label',
        card.textContent.trim() + '. ' + titleOf(col) + ', ' +
        (index + 1) + ' of ' + total + '. Space to pick up.');
    }
  }

  /* ---------------------------------------------------------------------
     What happens after any move, however it was made
     --------------------------------------------------------------------- */
  var frames = [];
  function afterDrop(card, source, target, by) {
    /* dropEl runs before dragula has finished reparenting, so the index is
       wrong if it is read now. One frame is enough and avoids a timer. */
    var frame = window.requestAnimationFrame(function () {
      frames.splice(frames.indexOf(frame), 1);
      paint();
      var col = card.closest('.kanban-board');
      var index = col ? cardsIn(col).indexOf(card) : -1;
      var detail = {
        board: api,
        card: card,
        from: columnOf(source),
        to: columnOf(target),
        index: index,
        by: by
      };
      if (typeof opts.onDrop === 'function') opts.onDrop(api, detail);
      emit(el, 'kanban:drop', detail);
      changed();
    });
    frames.push(frame);
  }

  function changed() {
    var detail = { board: api, columns: api.toJSON() };
    if (typeof opts.onChange === 'function') opts.onChange(api, detail.columns);
    emit(el, 'kanban:change', detail);
  }

  /* =====================================================================
     The keyboard layer

     None of this comes from jKanban, which has no key handling of any
     kind. The model is the one the kit's drag-and-drop component already
     uses, so a board built either way behaves the same:

       Space / Enter   pick the card up, or put it down
       Arrow Left/Right  move a held card to the next column
       Arrow Up/Down     move a held card within its column
       Escape            put it back where it came from
       Tab               leaves the board, held or not

     A held card is moved in the DOM as it goes, rather than at the end, so
     what is announced is always what is on screen. `home` remembers where
     it started so Escape can undo.
     ===================================================================== */
  var held = null;
  var home = null;

  function pickUp(card) {
    held = card;
    home = { list: card.parentNode, next: card.nextElementSibling };
    card.classList.add('kanban-item--held');
    card.setAttribute('aria-grabbed', 'true');
    markTargets(true);
    var col = card.closest('.kanban-board');
    say('Picked up ' + card.textContent.trim() + '. ' + titleOf(col) + ', ' +
        (cardsIn(col).indexOf(card) + 1) + ' of ' + cardsIn(col).length +
        '. Use the arrow keys to move it, space to drop, escape to cancel.');
  }

  function release(cancelled) {
    if (!held) return;
    var card = held;
    /* Where it was picked up from, read before home is cleared: the drop
       event has to report a `from` and by this point the card is already
       sitting in its new column. */
    var from = home ? home.list : card.parentNode;

    card.classList.remove('kanban-item--held');
    card.removeAttribute('aria-grabbed');
    markTargets(false);

    if (cancelled && home) {
      home.list.insertBefore(card, home.next);
    }

    held = null;
    home = null;

    var col = card.closest('.kanban-board');
    var list = cardsIn(col);
    paint();
    card.focus();

    if (cancelled) {
      say('Cancelled. ' + card.textContent.trim() + ' is back in ' + titleOf(col) + '.');
      return;
    }

    say('Dropped ' + card.textContent.trim() + ' in ' + titleOf(col) + ', ' +
        (list.indexOf(card) + 1) + ' of ' + list.length + '.');
    afterDrop(card, from, card.parentNode, 'keyboard');
  }

  /* While a card is held, show which columns will take it. dragTo is the
     library's restriction and it is only applied during a pointer drag, so
     the keyboard path has to read it off the configuration itself. */
  function allowed(columnId) {
    var from = home && home.list ? columnOf(home.list) : null;
    if (!from) return true;
    var def = null;
    for (var i = 0; i < boards.length; i++) if (boards[i].id === from) def = boards[i];
    if (!def || !def.dragTo) return true;
    return columnId === from || def.dragTo.indexOf(columnId) > -1;
  }

  function markTargets(on) {
    columns().forEach(function (col) {
      col.classList.toggle('kanban-board--target', !!on && allowed(col.dataset.id));
      col.classList.toggle('disabled-board', !!on && !allowed(col.dataset.id));
    });
  }

  function moveWithin(card, delta) {
    var list = card.parentNode;
    var siblings = toArrayOrEmpty(list.children).filter(function (n) {
      return n.classList && n.classList.contains('kanban-item');
    });
    var at = siblings.indexOf(card);
    var to = at + delta;
    if (to < 0 || to >= siblings.length) return false;
    if (delta > 0) list.insertBefore(card, siblings[to].nextSibling);
    else list.insertBefore(card, siblings[to]);
    return true;
  }

  function moveAcross(card, delta) {
    var cols = columns();
    var col = card.closest('.kanban-board');
    var at = cols.indexOf(col);
    /* Step over columns the source is not allowed to reach rather than
       stopping dead at the first one. */
    for (var to = at + delta; to >= 0 && to < cols.length; to += delta) {
      if (!allowed(cols[to].dataset.id)) continue;
      listOf(cols[to]).appendChild(card);
      return cols[to];
    }
    return null;
  }

  function onKeyDown(e) {
    if (!opts.keyboard || !opts.dragCards) return;
    var card = e.target.closest ? e.target.closest('.kanban-item') : null;
    if (!card || !el.contains(card)) return;

    var key = e.key;

    if (key === ' ' || key === 'Spacebar' || key === 'Enter') {
      e.preventDefault();
      if (held === card) release(false);
      else if (!held) pickUp(card);
      return;
    }

    if (key === 'Escape' && held === card) { e.preventDefault(); release(true); return; }
    if (held !== card) return;

    var moved = null;
    if (key === 'ArrowUp')    { e.preventDefault(); moved = moveWithin(card, -1); }
    else if (key === 'ArrowDown')  { e.preventDefault(); moved = moveWithin(card, 1); }
    else if (key === 'ArrowLeft')  { e.preventDefault(); moved = moveAcross(card, -1); }
    else if (key === 'ArrowRight') { e.preventDefault(); moved = moveAcross(card, 1); }
    else return;

    paint();
    card.focus();
    var col = card.closest('.kanban-board');
    var list = cardsIn(col);
    if (moved) {
      say(titleOf(col) + ', ' + (list.indexOf(card) + 1) + ' of ' + list.length + '.');
    } else {
      say('Edge of ' + titleOf(col) + '.');
    }
  }

  el.addEventListener('keydown', onKeyDown);

  /* ---------------------------------------------------------------------
     The api
     --------------------------------------------------------------------- */
  api = {
    el: el,
    container: container,
    kanban: kanban,

    column: function (id) {
      return badId(id) ? null : el.querySelector('.kanban-board[data-id="' + id + '"]');
    },

    cards: function (columnId) {
      if (columnId === undefined) return toArrayOrEmpty(el.querySelectorAll('.kanban-item'));
      var col = api.column(columnId);
      return col ? cardsIn(col) : [];
    },

    addCard: function (columnId, card) {
      var col = api.column(columnId);
      if (!col) { warn('addcol', 'addCard: no column "' + columnId + '".'); return api; }
      var item = mergeDefined({}, card || {});
      if (!opts.html) item.title = esc(item.title || '');
      if (!Array.isArray(item['class'])) item['class'] = item['class'] ? [item['class']] : [];
      kanban.addElement(columnId, item);
      var added = cardsIn(col)[cardsIn(col).length - 1];
      paint();
      emit(el, 'kanban:add', { board: api, card: added, column: columnId });
      changed();
      return api;
    },

    removeCard: function (id) {
      var card = typeof id === 'string' ? el.querySelector('.kanban-item[data-eid="' + id + '"]') : id;
      if (!card) return api;
      var column = columnOf(card);
      if (held === card) { held = null; home = null; markTargets(false); }
      card.parentNode.removeChild(card);
      paint();
      emit(el, 'kanban:remove', { board: api, card: card, column: column });
      changed();
      return api;
    },

    /* The library's moveElement goes through removeElement + addElement,
       which always appends and loses the card's own DOM node along with
       anything bound to it. Moving the node is simpler and keeps it. */
    moveCard: function (id, columnId, index) {
      var card = typeof id === 'string' ? el.querySelector('.kanban-item[data-eid="' + id + '"]') : id;
      var col = api.column(columnId);
      if (!card || !col) return api;
      var from = card.parentNode;
      var list = listOf(col);
      var at = cardsIn(col);
      if (index === undefined || index < 0 || index >= at.length) list.appendChild(card);
      else list.insertBefore(card, at[index]);
      paint();
      afterDrop(card, from, list, 'api');
      return api;
    },

    counts: function () {
      var out = {};
      columns().forEach(function (col) { out[col.dataset.id] = cardsIn(col).length; });
      return out;
    },

    /* Read from the DOM, never from kanban.options.boards. */
    toJSON: function () {
      return columns().map(function (col) {
        return {
          id: col.dataset.id,
          title: titleOf(col),
          item: cardsIn(col).map(function (card) {
            return { id: card.getAttribute('data-eid') || '', title: card.textContent.trim() };
          })
        };
      });
    },

    destroy: function () {
      el.removeEventListener('keydown', onKeyDown);
      frames.forEach(function (frame) { window.cancelAnimationFrame(frame); });
      frames.length = 0;
      /* jKanban has no destroy of its own, and both of its dragula
         instances listen on the document until they are told to stop. */
      if (kanban.drake && kanban.drake.destroy) kanban.drake.destroy();
      if (kanban.drakeBoard && kanban.drakeBoard.destroy) kanban.drakeBoard.destroy();
      if (live && live.parentNode) live.parentNode.removeChild(live);
      el.innerHTML = original;
      var at = instances.indexOf(api);
      if (at >= 0) instances.splice(at, 1);
      byElement.delete(el);
      return null;
    }
  };

  el.setAttribute('role', 'group');
  if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', 'Board');
  paint();

  byElement.set(el, api);
  instances.push(api);
  return api;
}

/* ======================================================================= *
   The global
   ======================================================================= */

function Kanban(options) {
  var started = [];
  function run() {
    var root = (options && options.root) || document;
    toArrayOrEmpty(root.querySelectorAll('[data-kanban]')).forEach(function (el) {
      if (byElement.has(el)) return;
      var made = build(el, options);
      if (made) started.push(made);
    });
  }
  onReady(run);
  return started;
}

function create(what, options) {
  if (!isBrowser) return null;
  var el = typeof what === 'string' ? document.querySelector(what) : what;
  if (!el || el.nodeType !== 1) {
    warn('create', 'create() was given nothing to work with.');
    return null;
  }
  return build(el, options);
}

function get(what) {
  if (!isBrowser) return null;
  var el = typeof what === 'string' ? document.querySelector(what) : what;
  if (!el || el.nodeType !== 1) return null;
  if (byElement.has(el)) return byElement.get(el);
  var near = el.closest ? el.closest('[data-kanban]') : null;
  return (near && byElement.get(near)) || null;
}

Kanban.create = create;
Kanban.get = get;

Kanban.all = function () { return instances.slice(); };
Kanban.defaults = DEFAULTS;
Kanban.escape = esc;

Object.defineProperty(Kanban, 'library', {
  get: function () { return vendorLib('jKanban', DEFAULTS.jKanban) || undefined; }
});

export { Kanban, create, get };
export default Kanban;
