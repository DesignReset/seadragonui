/*!
 * Droppable: somewhere a dragged thing is allowed to land
 *
 *   <div class="dropzone" data-droppable data-droppable-accept=".task"
 *        aria-label="Done">...</div>
 *
 *   import { Droppable } from 'seadragonui';
 *   Droppable();                         // every [data-droppable] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Droppable();</script>
 *
 * A zone does almost nothing on its own. It puts itself in the engine's list
 * when it is created, answers "would you take this?" when asked, and turns
 * what the engine reports into events of its own. The dragging is Draggable's
 * and Sortable's; the deciding is here.
 *
 * FOUR STATES, AND .is-active IS THE ONE THAT MATTERS.
 *   .is-active    a drag has begun and this zone would take it
 *   .is-over      the pointer is inside it and it would take it
 *   .is-rejected  the pointer is inside it and it would not
 *   (none)        no drag is running
 *
 * .is-active is set on every matching zone the moment the drag starts, which
 * answers "where can this go?" before the reader goes looking rather than one
 * zone at a time by hovering over each. It is also the only affordance a
 * keyboard user has, since hovering is not a thing they can do.
 *
 * FILES FROM THE DESKTOP ARE THE ONE PLACE THE NATIVE API IS STILL USED, and
 * they have to be: a FileList cannot come from anywhere else, no pointer
 * event carries one, and the browser will happily navigate away from your
 * page to display a PDF if nobody calls preventDefault. Set
 * data-droppable-files and this listens for dragover and drop as well, on a
 * second code path that never touches the first -- one moves nodes, the other
 * reads a FileList.
 *
 * Options:
 *   Droppable({
 *     root:    document,
 *     accept:  null,    // a selector the dragged element must match, or a
 *                       // function (source, payload) -> boolean
 *     group:   null,    // only takes drags carrying the same group
 *     adopt:   false,   // append the dropped element into this zone
 *     files:   false,   // also accept files dragged in from the desktop.
 *                       // With no `accept` beside it this means files ONLY:
 *                       // a zone that wants both says both.
 *     onDrop:  null, onEnter: null, onLeave: null
 *   });
 *
 * In the markup: data-droppable-accept, data-droppable-group,
 * data-droppable-adopt, data-droppable-files.
 *
 * Instance: { el, accepts(node), destroy() }
 *
 * Events, bubbling from the zone:
 *   'droppable:drop'   detail: { zone, source, kind }
 *   'droppable:files'  detail: { zone, files }
 */
import {
  isBrowser, mergeDefined, toArray, emitUncancelable, flagUnlessFalse, onReady
} from '../_base/dom.js';
import { DragCore } from './drag-core.js';
import { Draggable } from './draggable.js';

var DEFAULTS = {
  root: null,
  accept: null,
  group: null,
  adopt: false,
  files: false,
  onDrop: null,
  onEnter: null,
  onLeave: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var core = DragCore;

  var opts = mergeDefined(DEFAULTS, options);
  opts.accept = el.getAttribute('data-droppable-accept') || opts.accept;
  opts.group = el.getAttribute('data-droppable-group') || opts.group;
  opts.adopt = flagUnlessFalse(el, 'data-droppable-adopt', opts.adopt);
  opts.files = flagUnlessFalse(el, 'data-droppable-files', opts.files);

  var api;
  /* A zone that asked for files and said nothing about elements wanted
     files. Left as "accepts everything" it lights up for every drag on the
     page and offers to take a card it has no idea what to do with. Say
     both and you get both. */
  var takes = (opts.files && !opts.accept) ? function () { return false; } : opts.accept;
  var zone = core.addZone(el, { accept: takes, group: opts.group });
  var depth = 0;   // dragenter/dragleave fire for children too; see below

  // ---- drops from the engine --------------------------------------------
  function onEngineDrop(e) {
    /* The engine fires dnd:drop on the zone itself. It bubbles, so a nested
       zone's drop would otherwise be counted by its parent as well. */
    if (e.target !== el) return;
    var source = e.detail.source;

    if (opts.adopt && source) {
      /* Into the list inside the zone if there is one, so a zone that is a
         card with a header does not end up with the card in its header. */
      var into = el.querySelector('[data-droppable-list]') || el;
      into.appendChild(source);
      /* It was moved by a translation; it is somewhere else now, so the
         translation is a lie and goes with it. reset() is the draggable's
         own way of saying that, and clears the two custom properties. */
      var dragged = Draggable.get(source);
      if (dragged && dragged.el === source) dragged.reset();
      else {
        source.style.removeProperty('--dnd-x');
        source.style.removeProperty('--dnd-y');
      }
    }

    var detail = { zone: el, source: source, kind: e.detail.kind };
    if (opts.onDrop) opts.onDrop(api, detail);
    emitUncancelable(el, 'droppable:drop', detail);
  }

  el.addEventListener('dnd:drop', onEngineDrop);

  // ---- enter and leave, for the callbacks --------------------------------
  /* Watched rather than listened for: the engine sets the classes and there
     is no event for them, because adding one would mean the engine knowing
     about every zone on the page on every frame. A class observer costs
     nothing and stays correct. */
  var seen = false;
  var watch = new MutationObserver(function () {
    var now = el.classList.contains('is-over');
    if (now === seen) return;
    seen = now;
    if (now) {
      if (opts.onEnter) opts.onEnter(api);
      emitUncancelable(el, 'droppable:enter', { zone: el });
    } else {
      if (opts.onLeave) opts.onLeave(api);
      emitUncancelable(el, 'droppable:leave', { zone: el });
    }
  });
  watch.observe(el, { attributes: true, attributeFilter: ['class'] });

  // ---- files from the desktop -------------------------------------------
  function hasFiles(e) {
    var dt = e.dataTransfer;
    if (!dt) return false;
    if (dt.types && dt.types.indexOf) return dt.types.indexOf('Files') > -1;
    return false;
  }

  function fileEnter(e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    /* dragenter and dragleave fire again for every child the pointer
       crosses, so a zone with anything inside it flickers unless the
       crossings are counted rather than toggled. */
    depth++;
    el.classList.add('is-over');
  }

  function fileOver(e) {
    if (!hasFiles(e)) return;
    /* Without this the browser treats the drop as navigation and shows the
       file instead of the page. There is no other way to say "I'll take
       that": preventDefault on dragover IS the acceptance. */
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }

  function fileLeave(e) {
    if (!hasFiles(e)) return;
    depth = Math.max(0, depth - 1);
    if (!depth) el.classList.remove('is-over');
  }

  function fileDrop(e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    el.classList.remove('is-over');
    var files = e.dataTransfer.files;
    core.say(files.length === 1
      ? 'One file dropped on ' + (el.getAttribute('aria-label') || 'the drop zone') + '.'
      : files.length + ' files dropped on ' + (el.getAttribute('aria-label') || 'the drop zone') + '.');
    emitUncancelable(el, 'droppable:files', { zone: el, files: files });
  }

  if (opts.files) {
    el.addEventListener('dragenter', fileEnter);
    el.addEventListener('dragover', fileOver);
    el.addEventListener('dragleave', fileLeave);
    el.addEventListener('drop', fileDrop);
  }

  api = {
    el: el,
    accepts: function (node) {
      return core.accepts(zone.entry, { source: node, group: opts.group });
    },
    destroy: function () {
      zone.destroy();
      watch.disconnect();
      el.removeEventListener('dnd:drop', onEngineDrop);
      if (opts.files) {
        el.removeEventListener('dragenter', fileEnter);
        el.removeEventListener('dragover', fileOver);
        el.removeEventListener('dragleave', fileLeave);
        el.removeEventListener('drop', fileDrop);
      }
      el.classList.remove('is-active', 'is-over', 'is-rejected');
      byElement.delete(el);
      return null;
    }
  };

  byElement.set(el, api);
  return api;
}

function Droppable(options) {
  var opts = mergeDefined(DEFAULTS, options);
  var made = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-droppable]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) made.push(inst);
    });
  }

  onReady(init);

  return made;
}

function get(el) {
  if (!el) return null;
  if (byElement.has(el)) return byElement.get(el);
  var host = el.closest ? el.closest('[data-droppable]') : null;
  return (host && byElement.get(host)) || null;
}

Droppable.create = create;
Droppable.get = get;

export { Droppable, create, get };
export default Droppable;
