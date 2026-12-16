/*!
 * Tree: an ARIA tree view with the keyboard behaviour the pattern asks for
 *
 * Markup — see tree.css for the full shape:
 *   <ul class="tree" data-tree aria-label="Project files">
 *     <li class="tree-node" data-tree-open>
 *       <span class="tree-row">
 *         <span class="tree-twisty" aria-hidden="true"></span>
 *         <span class="tree-label">src</span>
 *       </span>
 *       <ul class="tree-group"> ...nodes... </ul>
 *     </li>
 *   </ul>
 *
 * Usage:
 *   import { Tree } from 'seadragonui';   // or 'seadragonui/tree'
 *   Tree();   // initialises every [data-tree] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Tree();</script>
 *
 *   Tree.create(element, options);
 *   Tree.get(elementOrDescendant);
 *
 * Options (all optional, also settable per tree with data attributes):
 *   Tree({
 *     root:      document,  // where to look for [data-tree]
 *     select:    'single',  // 'single' | 'multi' | 'none'   (data-tree-select)
 *     checkboxes: false,    // a checkbox per node           (data-tree-checkboxes)
 *     expandAll: false,     // open every branch on init     (data-tree-expand-all)
 *     typeahead: true,      // letters jump to a node        (data-tree-typeahead)
 *     onSelect:  null,      // function (nodes, instance)
 *     onToggle:  null       // function (node, open, instance)
 *   });
 *
 * Each instance:
 *   { el, expand(n), collapse(n), toggle(n), expandAll(), collapseAll(),
 *     select(n), selected(), focusNode(n), destroy() }
 * Events on the [data-tree] element: 'tree:select', 'tree:toggle'
 *
 * WHY A TREE REALLY DOES NEED THE SCRIPT, when most of this kit does not.
 * Nested <details> gets open and closed for free and is a perfectly good
 * disclosure list — but it is not a tree, and the difference is the
 * keyboard. In a tree there is ONE tab stop for the whole control and the
 * arrows move between items: Down and Up walk what is visible, across branch
 * boundaries; Right opens a closed branch and steps into an open one; Left
 * closes an open branch and steps out of a closed one. None of that is
 * expressible in markup. With <details> every summary is a tab stop, so a
 * forty-node file tree puts forty stops between the thing above it and the
 * thing below.
 *
 * THE NAME OF A NODE IS ITS LABEL, NOT ITS SUBTREE. A treeitem takes its
 * accessible name from its content, and its content includes every
 * descendant — so a folder called "src" with nine files in it announces as
 * "src index.js app.js ..." and the nine files announce again underneath.
 * Pointing aria-labelledby at .tree-label is the fix, and this file does it
 * for every node rather than leaving it to be remembered.
 *
 * A COLLAPSED BRANCH IS `hidden`, not merely unpainted. Hiding it with CSS
 * alone leaves its items in the accessibility tree and in the tab order of
 * anything focusable inside them, so a screen reader walks rows that are not
 * on screen.
 */
import { isBrowser, merge, toArray, attr, emitAllowed, isRtl, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  select: 'single',
  checkboxes: false,
  expandAll: false,
  typeahead: true,
  onSelect: null,
  onToggle: null
};

var uid = 0;

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var mode = attr(el, 'data-tree-select', opts.select);
  var cbAttr = el.getAttribute('data-tree-checkboxes');
  var checkboxes = cbAttr === null ? !!opts.checkboxes : cbAttr !== 'false';
  /* select: 'none' turns off choosing rows. Boxes that were asked for still
     have to work, so with checkboxes a node can be checked either way. */
  var selectable = mode !== 'none' || checkboxes;
  var taAttr = el.getAttribute('data-tree-typeahead');
  var typeahead = taAttr === null ? !!opts.typeahead : taAttr !== 'false';
  var openAll = el.getAttribute('data-tree-expand-all') !== null || !!opts.expandAll;

  var id = 'tree-' + (++uid);

  if (!el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) {
    console.warn('Tree: this tree has no aria-label or aria-labelledby, so it announces ' +
                 'as an unnamed tree. Name it after what it contains, e.g. ' +
                 'aria-label="Project files".', el);
  }

  el.setAttribute('role', 'tree');
  if (mode === 'multi' || checkboxes) el.setAttribute('aria-multiselectable', 'true');

  function nodes() {
    return toArray(el.querySelectorAll('.tree-node'));
  }

  function groupOf(node) {
    /* The node's own group, not a grandchild's. */
    for (var c = node.firstElementChild; c; c = c.nextElementSibling) {
      if (c.classList.contains('tree-group')) return c;
    }
    return null;
  }

  function rowOf(node) {
    for (var c = node.firstElementChild; c; c = c.nextElementSibling) {
      if (c.classList.contains('tree-row')) return c;
    }
    return null;
  }

  function isBranch(node) { return !!groupOf(node); }
  function isOpen(node) { return node.getAttribute('aria-expanded') === 'true'; }
  function isDisabled(node) { return node.getAttribute('aria-disabled') === 'true'; }

  function parentNode_(node) {
    var p = node.parentElement;
    while (p && p !== el) {
      if (p.classList.contains('tree-node')) return p;
      p = p.parentElement;
    }
    return null;
  }

  function childNodes_(node) {
    var g = groupOf(node);
    if (!g) return [];
    return toArray(g.children).filter(function (c) { return c.classList.contains('tree-node'); });
  }

  /* Every node that is currently on screen, in the order the eye reads
     them. This is what Up and Down walk — not the DOM order of all nodes,
     which includes everything inside a closed branch. */
  function visible() {
    var out = [];
    (function walk(container) {
      toArray(container.children).forEach(function (c) {
        if (!c.classList.contains('tree-node')) return;
        out.push(c);
        var g = groupOf(c);
        if (g && isOpen(c)) walk(g);
      });
    })(el);
    return out;
  }

  /* ---- Prepare every node, once ---- */
  var prepared = [];
  nodes().forEach(function (node, i) {
    var row = rowOf(node);
    if (!row) return;

    node.setAttribute('role', 'treeitem');

    /* The name: the label alone, never the subtree. */
    var label = row.querySelector('.tree-label');
    if (label) {
      if (!label.id) label.id = id + '-l' + i;
      if (!node.getAttribute('aria-labelledby') && !node.getAttribute('aria-label')) {
        node.setAttribute('aria-labelledby', label.id);
      }
    }

    var group = groupOf(node);
    if (group) {
      group.setAttribute('role', 'group');
      var open = openAll || node.hasAttribute('data-tree-open');
      node.setAttribute('aria-expanded', open ? 'true' : 'false');
      group.hidden = !open;
    }

    if (selectable && !node.getAttribute('aria-selected')) {
      node.setAttribute('aria-selected', node.hasAttribute('data-tree-selected') ? 'true' : 'false');
    }

    if (checkboxes && !row.querySelector('.tree-check')) {
      var box = document.createElement('input');
      box.type = 'checkbox';
      box.className = 'tree-check';
      /* Out of the tab order and out of the accessibility tree: the node
         already carries aria-selected, and a focusable checkbox inside a
         roving-tabindex tree gives the arrows two things to land on. */
      box.tabIndex = -1;
      box.setAttribute('aria-hidden', 'true');
      box.checked = node.getAttribute('aria-selected') === 'true';
      var twisty = row.querySelector('.tree-twisty');
      row.insertBefore(box, twisty ? twisty.nextSibling : row.firstChild);
    }

    node.tabIndex = -1;
    prepared.push(node);
  });

  /* ---- The single tab stop ---- */
  var current = null;

  function setCurrent(node) {
    if (!node) return;
    if (current && current !== node) current.tabIndex = -1;
    current = node;
    node.tabIndex = 0;
  }

  function focusNode(node) {
    if (!node) return;
    setCurrent(node);
    node.focus();
  }

  setCurrent(visible()[0] || prepared[0]);

  /* ---- Open and close ---- */
  function setOpen(node, open) {
    if (!node || !isBranch(node) || isDisabled(node)) return;
    if (isOpen(node) === open) return;
    /* The tab stop cannot stay on a row that is about to be hidden, or Tab
       has nowhere to land in the tree. It moves up to the row being closed,
       and takes focus with it if focus was inside. */
    if (!open && current && current !== node && node.contains(current)) {
      if (current.contains(document.activeElement)) focusNode(node);
      else setCurrent(node);
    }
    node.setAttribute('aria-expanded', open ? 'true' : 'false');
    groupOf(node).hidden = !open;
    if (typeof opts.onToggle === 'function') opts.onToggle(node, open, api);
    emitAllowed(el, 'tree:toggle', { tree: api, node: node, open: open });
  }

  function expandAll() { prepared.forEach(function (n) { setOpen(n, true); }); }
  function collapseAll() { prepared.forEach(function (n) { setOpen(n, false); }); }

  /* ---- Selection ---- */
  function selected() {
    return prepared.filter(function (n) { return n.getAttribute('aria-selected') === 'true'; });
  }

  /* A parent's box reflects its children: every one checked is checked,
     some of them is indeterminate, none is clear. indeterminate is a
     property, not an attribute, so it has to be set in script whatever the
     markup says. */
  function refreshChecks(node) {
    if (!checkboxes) return;
    var kids = childNodes_(node);
    var row = rowOf(node);
    var box = row && row.querySelector('.tree-check');
    if (!box) return;
    if (!kids.length) {
      box.checked = node.getAttribute('aria-selected') === 'true';
      box.indeterminate = false;
      return;
    }
    var on = 0;
    kids.forEach(function (k) {
      refreshChecks(k);
      var kb = rowOf(k) && rowOf(k).querySelector('.tree-check');
      if (kb && kb.checked) on++;
      else if (kb && kb.indeterminate) on += 0.5;
    });
    box.checked = on === kids.length;
    box.indeterminate = on > 0 && on < kids.length;
    node.setAttribute('aria-selected', box.checked ? 'true' : 'false');
  }

  function applyDown(node, on) {
    node.setAttribute('aria-selected', on ? 'true' : 'false');
    childNodes_(node).forEach(function (k) { applyDown(k, on); });
  }

  function select(node, additive) {
    if (!node || !selectable || isDisabled(node)) return;

    if (checkboxes) {
      var on = node.getAttribute('aria-selected') !== 'true';
      applyDown(node, on);
      toArray(el.children).forEach(function (c) {
        if (c.classList.contains('tree-node')) refreshChecks(c);
      });
    } else if (mode === 'multi' && additive) {
      node.setAttribute('aria-selected',
        node.getAttribute('aria-selected') === 'true' ? 'false' : 'true');
    } else {
      prepared.forEach(function (n) { n.setAttribute('aria-selected', 'false'); });
      node.setAttribute('aria-selected', 'true');
    }

    var list = selected();
    if (typeof opts.onSelect === 'function') opts.onSelect(list, api);
    emitAllowed(el, 'tree:select', { tree: api, nodes: list, node: node });
  }

  /* ---- Typeahead ---- */
  var typed = '';
  var typedTimer = null;

  function jumpTo(prefix) {
    var list = visible();
    var from = list.indexOf(current);
    for (var i = 1; i <= list.length; i++) {
      var n = list[(from + i) % list.length];
      var lbl = n.querySelector('.tree-label');
      var text = ((lbl ? lbl.textContent : n.textContent) || '').trim().toLowerCase();
      if (text.indexOf(prefix) === 0) { focusNode(n); return; }
    }
  }

  /* ---- Events ---- */
  function nodeFrom(target) {
    var n = target.closest ? target.closest('.tree-node') : null;
    /* closest() from inside a nested group returns the innermost node,
       which is the one that was clicked. */
    return n && el.contains(n) ? n : null;
  }

  function onClick(e) {
    var node = nodeFrom(e.target);
    if (!node || isDisabled(node)) return;

    focusNode(node);

    /* The twisty toggles and does nothing else, so opening a folder does
       not also select it. */
    if (e.target.closest && e.target.closest('.tree-twisty')) {
      setOpen(node, !isOpen(node));
      return;
    }

    /* A link inside the label is the node's own destination: let it run. */
    if (e.target.closest && e.target.closest('a')) return;

    var onBox = checkboxes && e.target.closest && e.target.closest('.tree-check');
    if (isBranch(node) && mode === 'none' && !onBox) setOpen(node, !isOpen(node));
    else select(node, e.ctrlKey || e.metaKey);
  }

  function onDblClick(e) {
    var node = nodeFrom(e.target);
    if (!node || !isBranch(node) || isDisabled(node)) return;
    if (e.target.closest && e.target.closest('a')) return;
    setOpen(node, !isOpen(node));
  }

  function onKeyDown(e) {
    var node = nodeFrom(e.target);
    if (!node) return;
    var list = visible();
    var i = list.indexOf(node);

    /* Branches open away from the edge the text starts at, so in a
       right-to-left page the two sideways arrows trade places. */
    var pressed = e.key;
    if ((pressed === 'ArrowLeft' || pressed === 'ArrowRight') && isRtl(el)) {
      pressed = pressed === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
    }

    switch (pressed) {
      case 'ArrowDown':
        e.preventDefault();
        focusNode(list[Math.min(i + 1, list.length - 1)]);
        break;

      case 'ArrowUp':
        e.preventDefault();
        focusNode(list[Math.max(i - 1, 0)]);
        break;

      /* Right: open a closed branch, or step into an open one. A leaf does
         nothing, which is the pattern's answer — not "move to the next
         item", which would make Right a second Down. */
      case 'ArrowRight':
        e.preventDefault();
        if (isBranch(node)) {
          if (!isOpen(node)) setOpen(node, true);
          else focusNode(childNodes_(node)[0]);
        }
        break;

      /* Left: close an open branch, or step out to the parent. */
      case 'ArrowLeft':
        e.preventDefault();
        if (isBranch(node) && isOpen(node)) setOpen(node, false);
        else focusNode(parentNode_(node));
        break;

      case 'Home': e.preventDefault(); focusNode(list[0]); break;
      case 'End':  e.preventDefault(); focusNode(list[list.length - 1]); break;

      case 'Enter':
        e.preventDefault();
        if (isBranch(node) && mode === 'none') setOpen(node, !isOpen(node));
        else select(node, e.ctrlKey || e.metaKey);
        break;

      case ' ':
        e.preventDefault();
        select(node, mode === 'multi');
        break;

      /* The pattern's one piece of punctuation: open every branch at this
         level. */
      case '*':
        e.preventDefault();
        var p = parentNode_(node);
        var sibs = p ? childNodes_(p)
                     : toArray(el.children).filter(function (c) { return c.classList.contains('tree-node'); });
        sibs.forEach(function (s) { setOpen(s, true); });
        break;

      default:
        if (!typeahead) return;
        if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        typed += e.key.toLowerCase();
        if (typedTimer) clearTimeout(typedTimer);
        typedTimer = setTimeout(function () { typed = ''; }, 600);
        jumpTo(typed);
    }
  }

  /* Clicking a node focuses it; this keeps the roving stop in step when
     focus arrives some other way, such as from the browser's own find. */
  function onFocusIn(e) {
    var node = nodeFrom(e.target);
    if (node) setCurrent(node);
  }

  el.addEventListener('click', onClick);
  el.addEventListener('dblclick', onDblClick);
  el.addEventListener('keydown', onKeyDown);
  el.addEventListener('focusin', onFocusIn);

  if (checkboxes) {
    toArray(el.children).forEach(function (c) {
      if (c.classList.contains('tree-node')) refreshChecks(c);
    });
  }

  function destroy() {
    el.removeEventListener('click', onClick);
    el.removeEventListener('dblclick', onDblClick);
    el.removeEventListener('keydown', onKeyDown);
    el.removeEventListener('focusin', onFocusIn);
    if (typedTimer) clearTimeout(typedTimer);
    el.removeAttribute('role');
    el.removeAttribute('aria-multiselectable');
    prepared.forEach(function (n) {
      n.removeAttribute('role');
      n.removeAttribute('aria-labelledby');
      n.removeAttribute('aria-selected');
      n.removeAttribute('tabindex');
      var g = groupOf(n);
      if (g) { g.removeAttribute('role'); g.hidden = false; }
      var box = rowOf(n) && rowOf(n).querySelector('.tree-check');
      if (box && checkboxes) box.remove();
    });
    byElement.delete(el);
  }

  var api = {
    el: el,
    expand: function (n) { setOpen(n, true); },
    collapse: function (n) { setOpen(n, false); },
    toggle: function (n) { setOpen(n, !isOpen(n)); },
    expandAll: expandAll,
    collapseAll: collapseAll,
    select: select,
    selected: selected,
    focusNode: focusNode,
    destroy: destroy
  };

  byElement.set(el, api);
  return api;
}

function Tree(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-tree]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

function get(ref) {
  if (!isBrowser || !ref) return null;
  var el = typeof ref === 'string' ? document.getElementById(ref) : ref;
  if (!el) return null;
  var t = byElement.has(el) ? el : (el.closest ? el.closest('[data-tree]') : null);
  return (t && byElement.get(t)) || null;
}

Tree.create = create;
Tree.get = get;

export { Tree, create, get };
export default Tree;
