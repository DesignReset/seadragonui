/*!
 * Dropzone: the upload half, wearing the kit's clothes
 *
 * Dropzone owns the request. It queues files, sends them with XMLHttpRequest
 * a few at a time, reports progress per file, retries, cancels, and splits a
 * file too big to send whole into chunks. That is the part worth borrowing,
 * and the part this kit would otherwise have to write.
 *
 * What it does not know is this kit. It paints a 20px-radius panel with black
 * pill progress bars and a #b10606 error bubble, and its preview markup is
 * its own. So this file supplies the kit's markup through `previewTemplate`,
 * translates the kit's attributes into Dropzone's options, and then gets out
 * of the way: `.dropzone` on an instance is the Dropzone object itself.
 *
 * TWO THINGS ARE CALLED `Dropzone`.
 * This is the one thing to get right before writing a line against it.
 * `window.Dropzone` is the library's class — `new Dropzone(el, options)`, as
 * every page of dropzone.dev shows — and taking that name would break every
 * example on the internet, silently, which is the worst way to break one.
 * So this component never sets it. It is `SeadragonUI.Dropzone` from a script tag
 * and a named export from a bundler, where the library is best imported under
 * another name. `Dropzone.library`, on the component, is the library itself.
 *
 * THE OTHER FILE UPLOAD. `upload/` is the kit's own, with no dependency: it
 * collects files, validates them, lists them and writes the survivors back
 * into a real <input type="file"> so an ordinary form submit sends exactly
 * what is on screen. It never opens a connection. Reach for Upload when the
 * page posts a form; reach for this when files go to an endpoint of their
 * own. Neither replaces the other.
 *
 * Markup:
 *   <link rel="stylesheet" href="../seadragonui/dropzone/dropzone.css">
 *
 *   <div class="dropzone" data-dropzone
 *        data-dropzone-url="/api/upload"
 *        data-dropzone-max-size="5mb"
 *        data-dropzone-max-files="4"
 *        data-dropzone-accept="image/*">
 *
 *     <div class="dropzone-zone" data-dropzone-zone>
 *       <span class="dropzone-icon" aria-hidden="true"><svg>…</svg></span>
 *       <span class="dropzone-copy">
 *         <span class="dropzone-title">Drop files here, or <span class="dropzone-browse">browse</span></span>
 *         <span class="dropzone-hint">PNG or JPG, up to 5 MB each</span>
 *       </span>
 *     </div>
 *
 *     <ul class="dropzone-list" data-dropzone-previews></ul>
 *   </div>
 *
 *   <script src="seadragonui/vendor/dropzone/dropzone.js"></script>
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Dropzone();</script>
 *
 * With a bundler (npm i dropzone):
 *   import DropzoneLibrary from 'dropzone';
 *   import { Dropzone } from 'seadragonui';   // or 'seadragonui/dropzone'
 *   Dropzone.defaults.Dropzone = DropzoneLibrary;   // once, for every field
 *   Dropzone();
 *
 * Usage:
 *   Dropzone()                      every [data-dropzone] on the page
 *   Dropzone.create(el, options)    one field
 *   Dropzone.get(el)                the instance on a field, or inside one
 *   Dropzone.all()                  every instance on the page
 *   Dropzone.defaults               the live defaults
 *   Dropzone.library                the library itself: the Dropzone default, or window.Dropzone
 *
 * Instance:
 *   .dropzone                    the Dropzone instance
 *   .el / .zone / .list
 *   .send()                      process the queue now
 *   .cancel(file)                file omitted: everything in flight
 *   .retry(file)                 re-queue a failed file
 *   .remove(file) / .clear()
 *   .files() / .queued() / .count()
 *   .enable() / .disable()
 *   .destroy()
 *
 * Events (all bubble from the field):
 *   'dropzone:add'       detail: { field, file }
 *   'dropzone:progress'  detail: { field, file, percent }      per file
 *   'dropzone:total'     detail: { field, percent, bytes, sent }
 *   'dropzone:success'   detail: { field, file, response }
 *   'dropzone:error'     detail: { field, file, message }
 *   'dropzone:remove'    detail: { field, file }
 *   'dropzone:queue'     detail: { field, files }   the queue ran dry
 *
 * THE SIMULATED TRANSPORT, AND WHY IT EXISTS.
 * This kit is static. Every page has to work opened from disk, and the dev
 * server answers POST with 501. A Dropzone with nowhere to send is a Dropzone
 * whose progress bar, success tick and error message can never be seen, which
 * makes the component impossible to demonstrate and impossible to check.
 *
 * So `simulate: true` replaces the transport and nothing else. The queue,
 * parallelUploads, acceptedFiles, maxFilesize, thumbnails, chunking and the
 * whole preview lifecycle stay Dropzone's own code on Dropzone's own path —
 * the fake intercepts exactly one method, `_uploadData`, which is the single
 * place the library constructs its XMLHttpRequest. Everything above it cannot
 * tell the difference, and that is the point: what the demo pages show is the
 * real component, with the socket unplugged.
 *
 * It is opt-in, it is never the default, and `url` is ignored while it is on.
 * A field left in simulate mode by accident reports every upload as a success
 * without sending anything, so dropzone.js says so in the console once per
 * page. See simulated() below for what it leans on.
 */
import {
  isBrowser, mergeDefined, toArrayOrEmpty, emit, onReady,
  prefersReducedMotion, flag, numOr, warner, vendorLib
} from '../_base/dom.js';

var DEFAULTS = {
  /* ---- where the files go ------------------------------------------- */
  url: null,
  method: 'post',
  paramName: 'file',
  withCredentials: false,
  headers: null,           /* { 'X-CSRF-Token': '…' }                     */
  params: null,            /* extra form fields, object or function       */
  timeout: null,           /* ms; null is the browser's own               */
  binaryBody: false,       /* send the file as the body, not as form-data */

  /* ---- what is allowed ----------------------------------------------- */
  accept: null,            /* 'image/*,.pdf', as the accept attribute     */
  maxSize: 0,              /* bytes, or '5mb' / '800kb'; 0 is no limit    */
  maxFiles: 0,             /* 0 is no limit                               */

  /* ---- the queue ------------------------------------------------------ */
  auto: true,              /* send on drop, rather than on a button       */
  queue: true,             /* false: files are added but never queued     */
  parallel: 2,             /* uploads in flight at once                   */

  /* ---- chunking -------------------------------------------------------
     Off by default, because it is a contract with the server: the request
     carries dzuuid, dzchunkindex, dztotalchunkcount and friends, and
     something at the other end has to stitch them back together. */
  chunking: false,
  forceChunking: false,    /* chunk even a file smaller than chunkSize    */
  chunkSize: 2097152,      /* 2 MiB                                        */
  parallelChunks: false,
  retryChunks: false,
  retryChunksLimit: 3,

  /* ---- previews -------------------------------------------------------- */
  previews: null,          /* selector; default is [data-dropzone-previews] */
  thumbnails: true,
  thumbSize: 120,
  layout: null,            /* null | 'grid'                                */
  clickable: true,

  /* ---- the simulated transport ---------------------------------------- */
  simulate: false,
  simulateSpeed: 600000,   /* bytes per second                             */
  simulateFail: null,      /* a message, or fn(file) -> message | falsy    */

  /* ---- the rest -------------------------------------------------------- */
  dict: null,              /* override Dropzone's dict* strings            */
  options: null,           /* raw Dropzone options, merged over ours       */
  Dropzone: null,          /* the library; window.Dropzone when not given  */

  onAdd: null,
  onProgress: null,
  onSuccess: null,
  onError: null,
  onComplete: null         /* the queue ran dry                            */
};

var instances = [];
var warn = warner('dropzone');

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

/* ======================================================================= *
   Helpers
   ======================================================================= */

/* '5mb', '800kb', '1.5 MB' or a plain number of bytes. The same parser the
   Upload component uses, deliberately: two components that both read
   data-*-max-size must agree on what '5mb' means. */
function bytes(value) {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  var m = String(value).trim().toLowerCase().match(/^([\d.]+)\s*(b|kb|mb|gb)?$/);
  if (!m) return 0;
  var units = { b: 1, kb: 1024, mb: 1048576, gb: 1073741824 };
  return Math.round(parseFloat(m[1]) * units[m[2] || 'b']);
}

function ext(name) {
  var m = String(name || '').match(/\.([a-z0-9]{1,5})$/i);
  return m ? m[1] : 'file';
}

/* ======================================================================= *
   The preview
   ======================================================================= */

/* Dropzone's own template is replaced wholesale. What has to survive is the
   set of hooks the library writes into — it fills [data-dz-name] and
   [data-dz-size], points [data-dz-thumbnail] at a generated data URI, sets
   the width of [data-dz-uploadprogress], puts the message in
   [data-dz-errormessage] and binds removal to [data-dz-remove]. Everything
   around them is the kit's. */
var TICK = '<svg class="dropzone-mark__ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>';
var CROSS = '<svg class="dropzone-mark__bad" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8v5m0 3.5h.01"/><circle cx="12" cy="12" r="9"/></svg>';
var BIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';

function template(opts) {
  return '' +
    '<li class="dz-preview dropzone-file">' +
      '<span class="dropzone-thumb">' +
        '<img data-dz-thumbnail alt="" draggable="false">' +
        '<span class="dropzone-thumb__ext" data-dropzone-ext></span>' +
      '</span>' +
      '<span class="dropzone-info">' +
        '<span class="dropzone-name" data-dz-name></span>' +
        '<span class="dropzone-size" data-dz-size></span>' +
        '<span class="dropzone-progress">' +
          '<span class="dropzone-bar" data-dz-uploadprogress></span>' +
        '</span>' +
        '<span class="dropzone-note" data-dz-errormessage></span>' +
      '</span>' +
      '<span class="dropzone-mark" aria-hidden="true">' + TICK + CROSS + '</span>' +
      '<button type="button" class="dropzone-remove" data-dz-remove ' +
              'aria-label="' + (opts.dictRemoveFile || 'Remove file') + '">' + BIN + '</button>' +
    '</li>';
}

/* ======================================================================= *
   The simulated transport — see the note at the top
   ======================================================================= */

/* WHAT THIS LEANS ON, so that a version bump has somewhere to look.
   Three of Dropzone's internals, all of them underscore-prefixed and so
   all of them fair game to change:

     _uploadData(files, dataBlocks)   replaced; the only place an XHR is made
     _updateFilesUploadProgress(...)  fed synthetic {loaded, total} events
     _finishedUploading(files, xhr)   handed the fake once it is "done"

   Going through _finishedUploading rather than calling _finished directly
   is what keeps chunking honest: it is the method that advances to the next
   chunk, and on a non-2xx status it is the one that routes into
   _handleUploadError, which is where retryChunks lives. A failure simulated
   by setting status to 500 therefore retries exactly like a real one. */
function simulated(dz, opts, Library) {
  warn('simulate', 'a field is in simulate mode: files are not sent anywhere ' +
                   'and every upload reports success. Remove data-dropzone-simulate ' +
                   'before shipping.');

  dz._uploadData = function (files, dataBlocks) {
    var self = this;
    var chunked = !!files[0].upload.chunked;
    var block = dataBlocks && dataBlocks[0];
    var total = chunked && block && block.data
      ? block.data.size
      : files.reduce(function (n, f) { return n + f.size; }, 0);

    var fail = typeof opts.simulateFail === 'function'
      ? opts.simulateFail(files[0])
      : opts.simulateFail;

    /* A stand-in for the XHR. Dropzone stores it on the file and, when
       chunking, on the chunk — then later finds the chunk again by
       comparing xhr identity, so this has to be a fresh object per call.

       Everything below is something the library actually reads off it on
       the paths this transport can reach. getAllResponseHeaders is the one
       that is easy to miss and expensive to leave out: only
       finishedChunkUpload calls it, so a fake without it uploads a plain
       file perfectly and then stalls a chunked one after its first chunk,
       with the exception swallowed by the animation frame it was thrown
       in. */
    var xhr = {
      readyState: 4,
      status: fail ? 500 : 200,
      responseType: '',
      responseText: fail ? String(fail) : '{"status":"ok","simulated":true}',
      getResponseHeader: function (name) {
        return String(name).toLowerCase() === 'content-type'
          ? (fail ? 'text/plain' : 'application/json')
          : null;
      },
      getAllResponseHeaders: function () {
        return 'content-type: ' + (fail ? 'text/plain' : 'application/json') + '\r\n';
      },
      abort: function () { xhr.aborted = true; }
    };

    files.forEach(function (f) { f.xhr = xhr; });
    if (chunked && block) files[0].upload.chunks[block.chunkIndex].xhr = xhr;

    files.forEach(function (f) { self.emit('sending', f, xhr, null); });
    if (self.options.uploadMultiple) self.emit('sendingmultiple', files, xhr, null);

    /* Reduced motion gets the result without the theatre. There is no
       animation to suppress in CSS here — the bar is driven from these
       events — so the honest answer is to skip straight to done. */
    if (prefersReducedMotion()) {
      self._updateFilesUploadProgress(files, xhr, { loaded: total, total: total });
      self._finishedUploading(files, xhr, null);
      return;
    }

    var started = Date.now();
    var perMs = Math.max(opts.simulateSpeed, 1) / 1000;

    (function step() {
      if (xhr.aborted) return;
      /* removeFile() during an upload leaves the file CANCELED; Dropzone's
         own handlers bail on that status and so must this one, or a removed
         preview comes back to life as a success. */
      if (files[0].status === Library.CANCELED) return;

      var loaded = Math.min(total, (Date.now() - started) * perMs);
      self._updateFilesUploadProgress(files, xhr, { loaded: loaded, total: total });

      if (loaded >= total) self._finishedUploading(files, xhr, null);
      else window.requestAnimationFrame(step);
    })();
  };
}

/* ======================================================================= *
   One field
   ======================================================================= */

function read(el, opts) {
  function attr(name) { return el.getAttribute('data-dropzone-' + name); }

  if (attr('url') !== null) opts.url = attr('url');
  if (attr('method') !== null) opts.method = attr('method');
  if (attr('param') !== null) opts.paramName = attr('param');
  if (attr('accept') !== null) opts.accept = attr('accept');
  if (attr('max-size') !== null) opts.maxSize = attr('max-size');
  if (attr('max-files') !== null) opts.maxFiles = numOr(attr('max-files'), 0);
  if (attr('parallel') !== null) opts.parallel = numOr(attr('parallel'), 2);
  if (attr('timeout') !== null) opts.timeout = numOr(attr('timeout'), null);
  if (attr('thumb-size') !== null) opts.thumbSize = numOr(attr('thumb-size'), 120);
  if (attr('chunk-size') !== null) opts.chunkSize = bytes(attr('chunk-size'));
  if (attr('layout') !== null) opts.layout = attr('layout');
  if (attr('previews') !== null) opts.previews = attr('previews');
  if (attr('speed') !== null) opts.simulateSpeed = numOr(attr('speed'), 600000);

  if (el.hasAttribute('data-dropzone-auto')) opts.auto = flag(el, 'data-dropzone-auto', true);
  if (el.hasAttribute('data-dropzone-queue')) opts.queue = flag(el, 'data-dropzone-queue', true);
  if (el.hasAttribute('data-dropzone-thumbnails')) opts.thumbnails = flag(el, 'data-dropzone-thumbnails', true);
  if (el.hasAttribute('data-dropzone-clickable')) opts.clickable = flag(el, 'data-dropzone-clickable', true);
  if (el.hasAttribute('data-dropzone-chunking')) opts.chunking = flag(el, 'data-dropzone-chunking', false);
  if (el.hasAttribute('data-dropzone-force-chunking')) opts.forceChunking = flag(el, 'data-dropzone-force-chunking', false);
  if (el.hasAttribute('data-dropzone-parallel-chunks')) opts.parallelChunks = flag(el, 'data-dropzone-parallel-chunks', false);
  if (el.hasAttribute('data-dropzone-retry-chunks')) opts.retryChunks = flag(el, 'data-dropzone-retry-chunks', false);
  if (el.hasAttribute('data-dropzone-simulate')) opts.simulate = flag(el, 'data-dropzone-simulate', false);
  if (el.hasAttribute('data-dropzone-fail')) opts.simulateFail = el.getAttribute('data-dropzone-fail') || 'Simulated failure.';

  return opts;
}

function build(el, options) {
  if (byElement.has(el)) return byElement.get(el);

  var opts = read(el, mergeDefined(DEFAULTS, options || {}));

  /* Looked up here, not on import: it is an optional install, and on a
     script-tag page its file may load after this one. */
  var Library = vendorLib('Dropzone', opts.Dropzone);
  if (!Library) {
    throw new Error('seadragonui/dropzone needs Dropzone: npm i dropzone, then pass it as the ' +
      'Dropzone option, or load vendor/dropzone/dropzone.js first.');
  }

  if (!opts.url && !opts.simulate) {
    warn('url', 'a [data-dropzone] has no data-dropzone-url and is not in ' +
                'simulate mode. Dropzone needs somewhere to send files.');
    return null;
  }

  var zone = el.querySelector('[data-dropzone-zone]');
  var list = opts.previews
    ? document.querySelector(opts.previews)
    : el.querySelector('[data-dropzone-previews]');

  /* The template is an <li>, so it needs a list to land in. Left to
     itself Dropzone would append previews to the root <div>, which is
     invalid markup and loses every .dropzone-list rule with it. */
  var madeList = false;
  if (!list) {
    list = document.createElement('ul');
    list.className = 'dropzone-list';
    list.setAttribute('data-dropzone-previews', '');
    el.appendChild(list);
    madeList = true;
  }

  /* Dropzone injects its own English "Drop files here to upload" button
     into any .dropzone with no .dz-message. Marking the kit's zone is what
     tells it one is already there. */
  if (zone) {
    zone.classList.add('dz-message');
    /* A div that opens a file picker is a button, and nothing in the
       library makes it one. */
    if (!zone.hasAttribute('tabindex') && zone.tagName !== 'BUTTON') {
      zone.setAttribute('tabindex', '0');
      zone.setAttribute('role', 'button');
    }
  } else {
    warn('zone', 'a [data-dropzone] has no [data-dropzone-zone]; Dropzone ' +
                 'will add its own unstyled message instead.');
  }

  if (opts.layout === 'grid') el.classList.add('dropzone--grid');

  var api = null;

  var config = {
    url: opts.url || '#simulated',
    method: opts.method,
    paramName: opts.paramName,
    withCredentials: !!opts.withCredentials,
    binaryBody: !!opts.binaryBody,
    timeout: opts.timeout,

    acceptedFiles: opts.accept,
    /* Dropzone counts maxFilesize in MiB; the kit counts in bytes and
       accepts '5mb'. 0 has to become null, not 0 — a falsy maxFilesize
       skips the check, but a null maxFiles is what "no limit" means. */
    maxFilesize: opts.maxSize ? bytes(opts.maxSize) / 1048576 : null,
    maxFiles: opts.maxFiles ? opts.maxFiles : null,

    autoProcessQueue: !!opts.auto,
    autoQueue: !!opts.queue,
    parallelUploads: opts.parallel,

    chunking: !!opts.chunking,
    forceChunking: !!opts.forceChunking,
    chunkSize: opts.chunkSize,
    parallelChunkUploads: !!opts.parallelChunks,
    retryChunks: !!opts.retryChunks,
    retryChunksLimit: opts.retryChunksLimit,

    createImageThumbnails: !!opts.thumbnails,
    thumbnailWidth: opts.thumbSize,
    thumbnailHeight: opts.thumbSize,
    previewTemplate: template(opts.dict || {}),
    previewsContainer: list || null,
    clickable: opts.clickable ? (zone || true) : false,
    addRemoveLinks: false
  };

  if (opts.headers) config.headers = opts.headers;
  if (opts.params) config.params = opts.params;
  if (opts.dict) config = mergeDefined(config, opts.dict);

  /* The escape hatch, last so it beats everything above. */
  if (opts.options) config = mergeDefined(config, opts.options);

  var dz;
  try {
    dz = new Library(el, config);
  } catch (e) {
    warn('construct', 'Dropzone refused the configuration: ' + e.message);
    return null;
  }

  if (opts.simulate) simulated(dz, opts, Library);

  /* ---- the parts the template cannot fill itself ---------------------- */

  dz.on('addedfile', function (file) {
    if (!file.previewElement) return;
    var tag = file.previewElement.querySelector('[data-dropzone-ext]');
    if (tag) tag.textContent = ext(file.name);
    sync();
    if (typeof opts.onAdd === 'function') opts.onAdd(api, file);
    emit(el, 'dropzone:add', { field: api, file: file });
  });

  dz.on('removedfile', function (file) {
    if (!opts.maxFiles || dz.getAcceptedFiles().length < opts.maxFiles) {
      el.classList.remove('dropzone--full');
    }
    sync();
    emit(el, 'dropzone:remove', { field: api, file: file });
  });

  dz.on('uploadprogress', function (file, percent) {
    if (typeof opts.onProgress === 'function') opts.onProgress(api, file, percent);
    emit(el, 'dropzone:progress', { field: api, file: file, percent: percent });
  });

  dz.on('totaluploadprogress', function (percent, total, sent) {
    var bar = el.querySelector('[data-dropzone-total]');
    if (bar) bar.style.width = percent + '%';
    emit(el, 'dropzone:total', { field: api, percent: percent, bytes: total, sent: sent });
  });

  /* Dropzone also sends a DOM event of its own for everything it does, named
     'dropzone:' plus its own name, with only { args } in the detail. Two of
     those names are ours as well, so a listener would be called twice, once
     without `field`. Those two are stopped here, before anyone hears them. */
  function stopLibraryEvent(e) {
    if (e.target === el && e.detail && e.detail.args) e.stopImmediatePropagation();
  }
  el.addEventListener('dropzone:success', stopLibraryEvent, true);
  el.addEventListener('dropzone:error', stopLibraryEvent, true);

  dz.on('success', function (file, response) {
    if (typeof opts.onSuccess === 'function') opts.onSuccess(api, file, response);
    emit(el, 'dropzone:success', { field: api, file: file, response: response });
  });

  dz.on('error', function (file, message) {
    var text = (message && message.error) ? message.error : message;
    if (typeof opts.onError === 'function') opts.onError(api, file, text);
    emit(el, 'dropzone:error', { field: api, file: file, message: text });
  });

  /* Every terminal outcome — success, error, canceled — passes through
     `complete`, and the toolbar has to be redrawn at each of them. It
     cannot wait for `queuecomplete`: that is emitted from processQueue(),
     which a field with auto: false does not call again once a batch
     finishes, so a manual queue would be left reading "2 uploading" with
     nothing in flight. */
  dz.on('complete', function () { sync(); });

  dz.on('queuecomplete', function () {
    sync();
    if (typeof opts.onComplete === 'function') opts.onComplete(api);
    emit(el, 'dropzone:queue', { field: api, files: dz.files.slice() });
  });

  /* maxfilesreached is Dropzone's; the class is the kit's, so a full field
     can say so rather than looking willing and refusing the next drop. */
  dz.on('maxfilesreached', function () { el.classList.add('dropzone--full'); });

  /* ---- the toolbar, if the page provided one -------------------------- */

  var sendBtn = el.querySelector('[data-dropzone-send]');
  var cancelBtn = el.querySelector('[data-dropzone-cancel]');
  var actions = el.querySelector('[data-dropzone-actions]');
  var count = el.querySelector('[data-dropzone-count]');
  var bound = [];

  function on(node, type, fn) {
    if (!node) return;
    node.addEventListener(type, fn);
    bound.push([node, type, fn]);
  }

  function sync() {
    var queued = dz.getQueuedFiles().length;
    var active = dz.getUploadingFiles().length;
    if (actions) actions.hidden = !(queued || active);
    if (sendBtn) sendBtn.disabled = !queued;
    if (count) {
      count.textContent = active
        ? active + ' uploading' + (queued ? ', ' + queued + ' waiting' : '')
        : (queued ? queued + (queued === 1 ? ' file ready' : ' files ready') : '');
    }
  }

  on(sendBtn, 'click', function () { dz.processQueue(); sync(); });
  on(cancelBtn, 'click', function () { dz.removeAllFiles(true); sync(); });
  on(zone, 'keydown', function (e) {
    /* role="button" has to answer Space and Enter; the library only binds
       click, which a div does not fire from the keyboard. */
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    e.preventDefault();
    zone.click();
  });

  sync();

  /* ---- the api --------------------------------------------------------- */

  api = {
    el: el,
    zone: zone,
    list: list,
    dropzone: dz,

    send: function () { dz.processQueue(); sync(); return api; },

    cancel: function (file) {
      if (file) dz.cancelUpload(file);
      else dz.getUploadingFiles().slice().forEach(function (f) { dz.cancelUpload(f); });
      sync();
      return api;
    },

    /* A failed file is left in the list wearing dz-error. Re-queueing it
       means clearing that state as well as its status, or the preview
       keeps the old message under a bar that has started moving again. */
    retry: function (file) {
      if (!file) return api;
      if (file.previewElement) {
        file.previewElement.classList.remove('dz-error', 'dz-complete', 'dz-success');
        var note = file.previewElement.querySelector('[data-dz-errormessage]');
        if (note) note.textContent = '';
      }
      file.status = Library.QUEUED;
      file.upload.progress = 0;
      file.upload.bytesSent = 0;
      if (dz.options.autoProcessQueue) dz.processQueue();
      sync();
      return api;
    },

    remove: function (file) { dz.removeFile(file); sync(); return api; },
    clear: function (cancel) { dz.removeAllFiles(cancel !== false); sync(); return api; },

    files: function () { return dz.files.slice(); },
    queued: function () { return dz.getQueuedFiles(); },
    count: function () { return dz.files.length; },

    enable: function () { dz.enable(); el.classList.remove('dropzone--disabled'); return api; },
    disable: function () { dz.disable(); el.classList.add('dropzone--disabled'); return api; },

    destroy: function () {
      bound.forEach(function (b) { b[0].removeEventListener(b[1], b[2]); });
      bound = [];
      dz.destroy();
      el.removeEventListener('dropzone:success', stopLibraryEvent, true);
      el.removeEventListener('dropzone:error', stopLibraryEvent, true);
      if (zone) zone.classList.remove('dz-message');
      if (madeList && list.parentNode) list.parentNode.removeChild(list);
      el.classList.remove('dropzone--grid', 'dropzone--full', 'dropzone--disabled');
      var at = instances.indexOf(api);
      if (at >= 0) instances.splice(at, 1);
      byElement.delete(el);
      return null;
    }
  };

  byElement.set(el, api);
  instances.push(api);
  return api;
}

/* ======================================================================= *
   The global
   ======================================================================= */

function Dropzone(options) {
  var started = [];
  function run() {
    var root = (options && options.root) || document;
    toArrayOrEmpty(root.querySelectorAll('[data-dropzone]')).forEach(function (el) {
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
  var near = el.closest ? el.closest('[data-dropzone]') : null;
  return (near && byElement.get(near)) || null;
}

Dropzone.create = create;
Dropzone.get = get;

Dropzone.all = function () { return instances.slice(); };
Dropzone.defaults = DEFAULTS;

/* The library itself, so a page need not reach for a bare global — and so
   that the difference between the two is impossible to miss when reading a
   call site. */
Object.defineProperty(Dropzone, 'library', {
  get: function () { return vendorLib('Dropzone', DEFAULTS.Dropzone) || undefined; }
});

export { Dropzone, create, get };
export default Dropzone;
