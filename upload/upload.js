/*!
 * File upload: validation, the file list, and the drop state
 *
 * The dropping itself is not in here. An <input type="file"> accepts a
 * dropped file on its own, and the input is stretched over the whole zone —
 * so what this adds is the part the browser does not do: painting the zone
 * while something is held over it, checking what arrived against `accept`
 * and a size limit, listing what was kept, and taking a file back out.
 *
 * It never talks to a server. It collects files and tells the page what it
 * has; sending them is the page's job. The progress bar is driven from
 * whatever the page uses to send them — see progress() below.
 *
 * Markup:
 *   <div class="upload" data-upload data-max-size="5mb" data-max-files="4">
 *     <label class="upload-zone">
 *       <input class="upload-input" type="file" name="files" multiple accept="image/*">
 *       <span class="upload-icon" aria-hidden="true"><svg>…</svg></span>
 *       <span class="upload-copy">
 *         <span class="upload-title">Drop files here, or <span class="upload-browse">browse</span></span>
 *         <span class="upload-hint">PNG or JPG, up to 5 MB each</span>
 *       </span>
 *     </label>
 *
 *     <p class="upload-error" data-upload-error role="alert" hidden></p>
 *     <ul class="upload-list" data-upload-list></ul>
 *   </div>
 *
 * Usage:
 *   import { Upload } from 'seadragonui';   // or 'seadragonui/upload'
 *   Upload();   // every [data-upload] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Upload();</script>
 *
 *   Upload.create(element, options);    // or one field
 *   Upload.get(element);                // the instance on a field, or inside one
 *
 * Options (each one also readable from a data attribute):
 *   Upload({
 *     root:      document,  // where to look for [data-upload]
 *     maxSize:   0,         // bytes, or '5mb' / '800kb'; 0 is no limit
 *     maxFiles:  0,         // 0 is no limit
 *     thumbnails: true,     // preview images in the list
 *     onChange:  function (instance, detail) {},
 *     onReject:  function (instance, detail) {}
 *   });
 *
 * Each instance: { el, input, files(), add(fileList), remove(file),
 *                  clear(), progress(file, percent, state), refresh(), destroy() }
 *
 * Events (all bubble from the field):
 *   'upload:change'  detail: { upload, files, added }
 *   'upload:reject'  detail: { upload, rejected }  rejected: [{ file, reason }]
 *                    reason is 'type', 'size' or 'count'
 *   'upload:remove'  detail: { upload, file }      cancelable
 *
 * WHAT GOES BACK INTO THE INPUT
 * Rejected files are not left in the input. The survivors are written back
 * through a DataTransfer, so an ordinary form submit sends exactly the files
 * the list shows. If a browser will not allow that, the list and the input
 * could disagree — so the write is checked, and the component falls back to
 * clearing the input rather than letting a rejected file be submitted
 * quietly.
 */
import { isBrowser, merge, toArrayOrEmpty as toArray, emit, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  maxSize: 0,
  maxFiles: 0,
  thumbnails: true,
  onChange: null,
  onReject: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

var X_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" ' +
            'stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

/* '5mb', '800kb', '1.5 MB' or a plain number of bytes. */
function bytes(value) {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  var m = String(value).trim().toLowerCase().match(/^([\d.]+)\s*(b|kb|mb|gb)?$/);
  if (!m) return 0;
  var units = { b: 1, kb: 1024, mb: 1048576, gb: 1073741824 };
  return Math.round(parseFloat(m[1]) * (units[m[2] || 'b'] || 1));
}

function readable(n) {
  if (n < 1024) return n + ' B';
  var units = ['KB', 'MB', 'GB'];
  var i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
  return (n < 10 ? n.toFixed(1) : Math.round(n)) + ' ' + units[i];
}

function extension(name) {
  var at = name.lastIndexOf('.');
  return at > 0 ? name.slice(at + 1) : '';
}

/* The input's own `accept`, applied by hand — the browser enforces it in
   the file picker but not on a drop. */
function accepted(file, accept) {
  if (!accept) return true;
  var name = file.name.toLowerCase();
  var type = (file.type || '').toLowerCase();

  return accept.split(',').some(function (rule) {
    rule = rule.trim().toLowerCase();
    if (!rule) return false;
    if (rule.charAt(0) === '.') return name.slice(-rule.length) === rule;
    if (rule.slice(-2) === '/*') return type.indexOf(rule.slice(0, -1)) === 0;
    return type === rule;
  });
}

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var input = el.querySelector('.upload-input');
  if (!input) return null;

  var zone = el.querySelector('.upload-zone') || el;
  var listEl = el.querySelector('[data-upload-list]');
  var errorEl = el.querySelector('[data-upload-error]');

  /* Data attributes win over the options passed in, the way they do
     everywhere else in the kit: the markup is the specific case. */
  var maxSize = bytes(el.getAttribute('data-max-size') || opts.maxSize);
  var maxFiles = parseInt(el.getAttribute('data-max-files'), 10) || opts.maxFiles || 0;

  var items = [];       /* { file, li, url } */
  var depth = 0;        /* dragenter/dragleave fire per child; this counts them */

  /* ---- Rendering ------------------------------------------------------ */

  function thumb(file) {
    var span = document.createElement('span');
    span.className = 'upload-thumb';

    if (opts.thumbnails && file.type && file.type.indexOf('image/') === 0) {
      var url = URL.createObjectURL(file);
      var img = document.createElement('img');
      img.src = url;
      img.alt = '';                  /* decorative: the name is right beside it */
      span.appendChild(img);
      return { el: span, url: url };
    }

    var ext = document.createElement('span');
    ext.className = 'upload-thumb__ext';
    ext.textContent = extension(file.name) || '?';
    ext.setAttribute('aria-hidden', 'true');
    span.appendChild(ext);
    return { el: span, url: null };
  }

  function row(file) {
    var li = document.createElement('li');
    li.className = 'upload-file';

    var t = thumb(file);
    li.appendChild(t.el);

    var info = document.createElement('span');
    info.className = 'upload-info';

    var name = document.createElement('span');
    name.className = 'upload-name';
    name.textContent = file.name;

    var size = document.createElement('span');
    size.className = 'upload-size';
    size.textContent = readable(file.size);

    info.appendChild(name);
    info.appendChild(size);
    li.appendChild(info);

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'upload-remove';
    remove.innerHTML = X_SVG;
    /* Named for the file it removes: twelve buttons all called "Remove" is
       twelve identical rows to a screen reader. */
    remove.setAttribute('aria-label', 'Remove ' + file.name);
    li.appendChild(remove);

    return { li: li, url: t.url, info: info };
  }

  function render() {
    if (!listEl) return;
    listEl.textContent = '';
    items.forEach(function (item) { listEl.appendChild(item.li); });
  }

  function fail(message) {
    if (!errorEl) return;
    if (message) {
      errorEl.textContent = message;
      errorEl.hidden = false;
      el.classList.add('upload--invalid');
    } else {
      errorEl.textContent = '';
      errorEl.hidden = true;
      el.classList.remove('upload--invalid');
    }
  }

  /* ---- The input's own file list -------------------------------------- */

  /* Writing the survivors back, so an ordinary submit sends what the list
     shows. Checked rather than assumed: if the browser refuses, the input
     is emptied instead of being left holding a rejected file. */
  function writeBack() {
    try {
      var dt = new DataTransfer();
      items.forEach(function (item) { dt.items.add(item.file); });
      input.files = dt.files;
      return input.files.length === items.length;
    } catch (e) {
      try { input.value = ''; } catch (e2) {}
      return false;
    }
  }

  function release(item) {
    if (item.url) URL.revokeObjectURL(item.url);
  }

  /* ---- Adding --------------------------------------------------------- */

  function add(incoming) {
    var files = toArray(incoming);
    if (!files.length) return api;

    var added = [];
    var rejected = [];
    var accept = input.getAttribute('accept');

    /* A single-file input replaces rather than accumulates, which is what
       the input itself does. Anything past the first is turned away rather
       than dropped on the floor, so the reader is told. */
    if (!input.multiple) {
      files.slice(1).forEach(function (file) {
        rejected.push({ file: file, reason: 'count' });
      });
      files = files.slice(0, 1);
    }

    var room = input.multiple ? (maxFiles || Infinity) : Infinity;

    files.forEach(function (file) {
      if (!accepted(file, accept)) {
        rejected.push({ file: file, reason: 'type' });
        return;
      }
      if (maxSize && file.size > maxSize) {
        rejected.push({ file: file, reason: 'size' });
        return;
      }
      if (items.length >= room) {
        rejected.push({ file: file, reason: 'count' });
        return;
      }

      /* Only now, when the new file has been accepted: one that is turned
         away must not take the file already there with it. */
      if (!input.multiple) items.splice(0).forEach(release);

      var built = row(file);
      items.push({ file: file, li: built.li, url: built.url, info: built.info });
      added.push(file);
    });

    render();
    writeBack();

    if (rejected.length) {
      var first = rejected[0];
      fail(first.reason === 'size'
        ? first.file.name + ' is larger than ' + readable(maxSize) + '.'
        : first.reason === 'count'
          ? (input.multiple
              ? 'Up to ' + maxFiles + (maxFiles === 1 ? ' file' : ' files') + '.'
              : 'This field takes one file.')
          : first.file.name + ' is not a file type this field accepts.');

      var rd = { upload: api, rejected: rejected };
      emit(el, 'upload:reject', rd);
      if (typeof opts.onReject === 'function') opts.onReject(api, rd);
    } else {
      fail(null);
    }

    if (added.length) {
      var cd = { upload: api, files: api.files(), added: added };
      emit(el, 'upload:change', cd);
      if (typeof opts.onChange === 'function') opts.onChange(api, cd);
    }
    return api;
  }

  /* ---- Removing ------------------------------------------------------- */

  function find(file) {
    for (var i = 0; i < items.length; i++) {
      if (items[i].file === file || items[i].file.name === file) return i;
    }
    return -1;
  }

  function remove(file) {
    var at = find(file);
    if (at === -1) return api;
    var item = items[at];

    /* Announced while the row is still in the page: an event fired from a
       node that has already been detached bubbles to nothing. */
    var ev = emit(el, 'upload:remove', { upload: api, file: item.file });
    if (ev.defaultPrevented) return api;

    items.splice(at, 1);
    release(item);
    render();
    writeBack();
    fail(null);

    var cd = { upload: api, files: api.files(), added: [] };
    emit(el, 'upload:change', cd);
    if (typeof opts.onChange === 'function') opts.onChange(api, cd);
    return api;
  }

  /* ---- Events --------------------------------------------------------- */

  function onChange() {
    /* The input holds what the browser just put there. Taking a copy first
       matters: writeBack() replaces input.files while we are reading it. */
    var incoming = toArray(input.files);
    if (!incoming.length) return;
    /* Anything already listed stays listed, so a second pick adds rather
       than replaces — which is what a drop zone is expected to do. The
       files written back by writeBack() are the very objects we hold, so
       identity is enough to tell a new arrival from one of those. */
    var known = items.map(function (i) { return i.file; });
    add(incoming.filter(function (f) { return known.indexOf(f) === -1; }));
  }

  function onClick(event) {
    var button = event.target.closest ? event.target.closest('.upload-remove') : null;
    if (!button || !el.contains(button)) return;
    event.preventDefault();
    var li = button.closest('.upload-file');
    for (var i = 0; i < items.length; i++) {
      if (items[i].li === li) return remove(items[i].file);
    }
  }

  /* dragenter and dragleave fire again for every child the pointer crosses,
     so the zone would flicker if the class followed them directly. Counting
     them means the class goes on once and comes off once. */
  function onDragEnter(event) {
    event.preventDefault();
    depth++;
    if (!input.disabled) zone.classList.add('is-dragover');
  }

  function onDragOver(event) {
    event.preventDefault();
  }

  function onDragLeave() {
    depth = Math.max(0, depth - 1);
    if (!depth) zone.classList.remove('is-dragover');
  }

  function onDrop() {
    depth = 0;
    zone.classList.remove('is-dragover');
    /* Not preventDefault: the drop is allowed to land on the input, which
       fires its own change — the browser does the work. */
  }

  var api = {
    el: el,
    input: input,

    files: function () {
      return items.map(function (item) { return item.file; });
    },

    add: add,
    remove: remove,

    clear: function () {
      items.splice(0).forEach(release);
      render();
      try { input.value = ''; } catch (e) {}
      fail(null);
      var cd = { upload: api, files: [], added: [] };
      emit(el, 'upload:change', cd);
      if (typeof opts.onChange === 'function') opts.onChange(api, cd);
      return api;
    },

    /* The page drives this from its own request:
         xhr.upload.onprogress = e => inst.progress(file, e.loaded / e.total * 100);
       state is 'done' or 'failed' when the request finishes, and an
       optional note replaces the file size with a reason. */
    progress: function (file, percent, state, note) {
      var at = find(file);
      if (at === -1) return api;
      var item = items[at];

      var track = item.li.querySelector('.upload-progress');
      if (!track) {
        track = document.createElement('span');
        track.className = 'upload-progress';
        var bar = document.createElement('span');
        bar.className = 'upload-bar';
        track.appendChild(bar);
        item.info.appendChild(track);
      }

      var pct = Math.max(0, Math.min(100, Number(percent) || 0));
      item.li.style.setProperty('--upload-pct', pct + '%');

      item.li.classList.toggle('upload-file--done', state === 'done');
      item.li.classList.toggle('upload-file--failed', state === 'failed');

      var had = item.li.querySelector('.upload-file__note');
      if (note) {
        if (!had) {
          had = document.createElement('span');
          had.className = 'upload-file__note';
          item.info.appendChild(had);
        }
        had.textContent = note;
      } else if (had) {
        had.remove();
      }
      return api;
    },

    refresh: function () {
      render();
      return api;
    },

    destroy: function () {
      input.removeEventListener('change', onChange);
      el.removeEventListener('click', onClick);
      zone.removeEventListener('dragenter', onDragEnter);
      zone.removeEventListener('dragover', onDragOver);
      zone.removeEventListener('dragleave', onDragLeave);
      zone.removeEventListener('drop', onDrop);
      /* Every object URL this instance made, or the images stay in memory
         for as long as the document does. */
      items.forEach(release);
      items = [];
      byElement.delete(el);
      return null;
    }
  };

  input.addEventListener('change', onChange);
  el.addEventListener('click', onClick);
  zone.addEventListener('dragenter', onDragEnter);
  zone.addEventListener('dragover', onDragOver);
  zone.addEventListener('dragleave', onDragLeave);
  zone.addEventListener('drop', onDrop);

  /* A field the page rendered with files already in it. */
  if (input.files && input.files.length) onChange();

  byElement.set(el, api);
  return api;
}

function Upload(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-upload]')).forEach(function (el) {
      var inst = create(el, opts);
      if (inst) instances.push(inst);
    });
  }

  onReady(init);

  return instances;
}

function get(el) {
  if (!el) return null;
  if (byElement.has(el)) return byElement.get(el);
  var field = el.closest ? el.closest('[data-upload]') : null;
  return (field && byElement.get(field)) || null;
}

Upload.create = create;
Upload.get = get;

export { Upload, create, get };
export default Upload;
