/*!
 * Editor: a rich text field
 *
 * A contenteditable with a toolbar over it. No dependency, nothing to load,
 * and the markup it produces is the markup .editor-content already styles,
 * so what is typed looks the way it will look when it is published.
 *
 * Markup:
 *   <div class="editor" data-editor data-name="summary" data-maxlength="600">
 *     <div class="editor-toolbar" role="toolbar" aria-label="Formatting" data-editor-toolbar></div>
 *
 *     <div class="editor-link" data-editor-linkbar>
 *       <input class="editor-link__input" type="url" placeholder="https://example.com"
 *              aria-label="Link address" data-editor-linkinput>
 *       <button type="button" class="btn" data-editor-linkapply>Apply</button>
 *       <button type="button" class="btn" data-editor-linkcancel>Cancel</button>
 *     </div>
 *
 *     <div class="editor-content" contenteditable="true" role="textbox"
 *          aria-multiline="true" aria-label="Summary"
 *          data-editor-content data-placeholder="Write a summary…"></div>
 *
 *     <div class="editor-foot"><span class="editor-count" data-editor-count></span></div>
 *   </div>
 *
 * The toolbar is filled in from the `tools` option if it is left empty, so a
 * page that wants the usual set writes one empty <div>. A page that wants its
 * own set writes the buttons by hand and they are picked up as they are.
 *
 * Usage:
 *   import { Editor } from 'seadragonui';   // or 'seadragonui/editor'
 *   Editor();   // every [data-editor] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Editor();</script>
 *
 *   Editor.create(element, options);    // or one editor
 *   Editor.get(element);                // the instance on an editor, or inside one
 *
 * Options:
 *   Editor({
 *     root:       document,
 *     tools:      [...],     // see TOOLS below; '|' is a separator
 *     plainPaste: true,      // paste arrives as text, not as Word's markup
 *     maxlength:  0,         // characters; 0 is no limit. data-maxlength wins
 *     onChange:   function (instance, detail) {}
 *   });
 *
 * Each instance: { el, content, value(), setValue(html), text(), length(),
 *                  focus(), clear(), command(name, arg), refresh(), destroy() }
 *
 * Events (both bubble from the editor):
 *   'editor:change'   detail: { editor, html, text, length, over }
 *   'editor:command'  detail: { editor, command, argument }
 *
 * FORM SUBMISSION
 * A contenteditable is not a form control and submits nothing. Give the
 * editor a data-name and it keeps a hidden input of that name in step with
 * the content, so an ordinary form post carries the HTML.
 *
 * THE LIMIT IS SOFT
 * Over data-maxlength the count turns and the editor takes .editor--over, but
 * the typing is not blocked. A hard stop in the middle of a paste loses the
 * end of what someone pasted without telling them which part went missing;
 * showing them they are over leaves the fixing to them. Check length() before
 * submitting.
 *
 * ABOUT execCommand
 * The formatting runs through document.execCommand. It is marked deprecated
 * and it is still what every current browser implements, with no replacement
 * standardised — the Editing API that was to replace it was never finished.
 * It is used here deliberately: the alternative is a model-and-renderer of
 * several thousand lines, which is a library rather than a component. If it
 * is ever withdrawn, the part that would have to be rewritten is this file;
 * the markup and the styles are ordinary HTML and would not move.
 */
import { isBrowser, merge, toArrayOrEmpty as toArray, emit, onReady } from '../_base/dom.js';

var SVG = function (paths, w) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
    (w || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    paths + '</svg>';
};

/* name, label, icon or text, and what it does. `cmd` goes straight to
   execCommand; `block` wraps the line; `action` is handled here. */
var TOOLS = {
  bold: { label: 'Bold', key: 'Ctrl+B', cmd: 'bold',
    icon: SVG('<path d="M7 5h6.5a3.5 3.5 0 0 1 0 7H7Zm0 7h7.5a3.5 3.5 0 0 1 0 7H7Z"/>') },
  italic: { label: 'Italic', key: 'Ctrl+I', cmd: 'italic',
    icon: SVG('<path d="M15 5h-5M14 19H9M14.5 5l-4 14"/>') },
  underline: { label: 'Underline', key: 'Ctrl+U', cmd: 'underline',
    icon: SVG('<path d="M7 5v6a5 5 0 0 0 10 0V5M6 20h12"/>') },
  strike: { label: 'Strikethrough', cmd: 'strikeThrough',
    icon: SVG('<path d="M5 12h14M8 7.5A3.5 3.5 0 0 1 11.5 5h1A3.5 3.5 0 0 1 16 8M8 16a3.5 3.5 0 0 0 3.5 3h1a3.5 3.5 0 0 0 3.5-3.5"/>') },

  h2: { label: 'Heading', block: 'h2', text: 'H2' },
  h3: { label: 'Subheading', block: 'h3', text: 'H3' },
  p: { label: 'Paragraph', block: 'p', text: 'P' },

  ul: { label: 'Bulleted list', cmd: 'insertUnorderedList',
    icon: SVG('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/>') },
  ol: { label: 'Numbered list', cmd: 'insertOrderedList',
    icon: SVG('<path d="M10 6h10M10 12h10M10 18h10M4 5.5h1.5V9M4 9h3M4 15h3l-3 3h3"/>', 1.8) },
  quote: { label: 'Quote', block: 'blockquote',
    icon: SVG('<path d="M9 7H5v5h4v-1c0 2.2-1.1 3.6-3 4M19 7h-4v5h4v-1c0 2.2-1.1 3.6-3 4"/>') },

  link: { label: 'Add link', action: 'link',
    icon: SVG('<path d="M10 13.5a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7l-1.3 1.3"/><path d="M14 10.5a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.3-1.3"/>') },
  unlink: { label: 'Remove link', action: 'unlink',
    icon: SVG('<path d="M10 13.5a4 4 0 0 0 5.7 0l1.3-1.3M14 10.5a4 4 0 0 0-5.7 0l-1.3 1.3a4 4 0 0 0 4 6.6M4 4l16 16"/>') },
  clear: { label: 'Clear formatting', action: 'clear',
    icon: SVG('<path d="M7 7h11M11.5 7 9 19M6 19h7M15 13l5 5M20 13l-5 5"/>') }
};

var DEFAULT_TOOLS = ['bold', 'italic', 'underline', 'strike', '|',
                     'h2', 'h3', 'p', '|',
                     'ul', 'ol', 'quote', '|',
                     'link', 'unlink', 'clear'];

var DEFAULTS = {
  root: null,
  tools: DEFAULT_TOOLS,
  plainPaste: true,
  maxlength: 0,
  onChange: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function exec(name, arg) {
  try { return document.execCommand(name, false, arg === undefined ? null : arg); }
  catch (e) { return false; }
}

function queryState(name) {
  try { return document.queryCommandState(name); }
  catch (e) { return false; }
}

/* Only http, https and mailto. A javascript: or data: URL typed into the
   link box would otherwise become a script that runs on click, in a
   document the page is about to save and show to someone else. */
function safeUrl(raw) {
  var value = String(raw || '').trim();
  if (!value) return null;
  if (/^(https?:|mailto:)/i.test(value)) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null;   /* some other scheme */
  return 'https://' + value;                              /* a bare domain */
}

function create(el, options) {
  if (!isBrowser) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);
  var content = el.querySelector('[data-editor-content]');
  if (!content) return null;

  var toolbar = el.querySelector('[data-editor-toolbar]') || el.querySelector('.editor-toolbar');
  var countEl = el.querySelector('[data-editor-count]');
  var linkbar = el.querySelector('[data-editor-linkbar]');
  var linkInput = el.querySelector('[data-editor-linkinput]');

  var maxlength = parseInt(el.getAttribute('data-maxlength'), 10) || opts.maxlength || 0;
  var name = el.getAttribute('data-name') || '';
  var field = null;
  var buttons = [];
  var saved = null;         /* the range the caret was in before the toolbar took focus */

  /* ---- Toolbar -------------------------------------------------------- */

  function build() {
    if (!toolbar || toolbar.children.length) return;   /* the page wrote its own */

    var group = null;
    opts.tools.forEach(function (key) {
      if (key === '|') {
        var sep = document.createElement('span');
        sep.className = 'editor-sep';
        sep.setAttribute('aria-hidden', 'true');
        toolbar.appendChild(sep);
        group = null;
        return;
      }
      var tool = TOOLS[key];
      if (!tool) return;

      if (!group) {
        group = document.createElement('div');
        group.className = 'editor-group';
        toolbar.appendChild(group);
      }

      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'editor-btn' + (tool.text ? ' editor-btn--text' : '');
      b.setAttribute('aria-label', tool.label);
      b.title = tool.label + (tool.key ? ' (' + tool.key + ')' : '');

      if (tool.cmd) b.setAttribute('data-editor-cmd', tool.cmd);
      if (tool.block) b.setAttribute('data-editor-block', tool.block);
      if (tool.action) b.setAttribute('data-editor-action', tool.action);

      /* Only the buttons that have an on and an off take aria-pressed. A
         one-shot like "clear formatting" is never "pressed", and saying it
         is false for ever is noise in the announcement. */
      if (tool.cmd || tool.block) b.setAttribute('aria-pressed', 'false');

      if (tool.text) b.textContent = tool.text;
      else b.innerHTML = tool.icon;

      group.appendChild(b);
    });
  }

  function collect() {
    buttons = toolbar ? toArray(toolbar.querySelectorAll('.editor-btn')) : [];
    /* role="toolbar" is one tab stop with arrow keys inside it, not one
       stop per button: fourteen extra presses between the field above and
       the field below is not a toolbar, it is an obstacle. */
    buttons.forEach(function (b, i) { b.tabIndex = i === 0 ? 0 : -1; });
  }

  function blockAt() {
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return '';
    var node = sel.getRangeAt(0).startContainer;
    if (node.nodeType === 3) node = node.parentNode;
    var box = node && node.closest ? node.closest('h2,h3,p,blockquote,li') : null;
    return box && content.contains(box) ? box.tagName.toLowerCase() : '';
  }

  /* The buttons report the caret, not the last click. */
  function sync() {
    if (!buttons.length) return;
    var inside = content.contains(document.activeElement) ||
                 (window.getSelection() && window.getSelection().rangeCount &&
                  content.contains(window.getSelection().getRangeAt(0).startContainer));
    var block = inside ? blockAt() : '';

    buttons.forEach(function (b) {
      var cmd = b.getAttribute('data-editor-cmd');
      var blk = b.getAttribute('data-editor-block');
      if (cmd) b.setAttribute('aria-pressed', inside && queryState(cmd) ? 'true' : 'false');
      else if (blk) b.setAttribute('aria-pressed', block === blk ? 'true' : 'false');
    });
  }

  /* ---- Content -------------------------------------------------------- */

  function text() {
    return content.textContent.replace(/ /g, ' ');
  }

  function empty() {
    return text().trim() === '' && !content.querySelector('img,hr,table');
  }

  function changed() {
    content.classList.toggle('is-empty', empty());

    var len = text().length;
    var over = !!maxlength && len > maxlength;
    el.classList.toggle('editor--over', over);

    if (countEl) {
      countEl.textContent = maxlength ? (len + ' / ' + maxlength) :
        (len + (len === 1 ? ' character' : ' characters'));
    }
    if (field) field.value = content.innerHTML;

    var detail = { editor: api, html: content.innerHTML, text: text(), length: len, over: over };
    emit(el, 'editor:change', detail);
    if (typeof opts.onChange === 'function') opts.onChange(api, detail);
  }

  function restore() {
    content.focus();
    if (!saved) return;
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(saved);
  }

  function remember() {
    var sel = window.getSelection();
    if (sel && sel.rangeCount && content.contains(sel.getRangeAt(0).startContainer)) {
      saved = sel.getRangeAt(0).cloneRange();
    }
  }

  /* execCommand leaves blocks nested where the HTML parser would never put
     them: turning a paragraph into a list gives <p><ul><li>…</li></ul></p>.
     The DOM will hold that, but it does not survive a round trip — set it
     back through innerHTML and the parser closes the <p> first, leaving an
     empty paragraph behind. Since the whole point of this field is markup
     the page can store, the nesting is undone here instead.

     Only a block that is its parent's only child is lifted out. One with
     text beside it would have to be split, and moving it would put it on
     the wrong side of that text — rarer, and worse, than leaving it. */
  function tidy() {
    var guard = 0;
    var moved = true;
    while (moved && guard++ < 8) {
      moved = false;
      toArray(content.querySelectorAll('p > ul, p > ol, p > blockquote, p > h2, p > h3'))
        .forEach(function (block) {
          var p = block.parentNode;
          if (p.childNodes.length !== 1) return;
          p.parentNode.insertBefore(block, p);
          p.parentNode.removeChild(p);
          moved = true;
        });
    }
  }

  function run(command, argument) {
    restore();

    if (command === 'formatBlock') {
      /* Pressing the button for the block you are already in goes back to a
         paragraph, so the same key turns a heading off again. */
      var at = blockAt();
      exec('formatBlock', '<' + (at === argument ? 'p' : argument) + '>');
    } else {
      exec(command, argument);
    }

    tidy();
    remember();
    sync();
    changed();
    emit(el, 'editor:command', { editor: api, command: command, argument: argument || null });
    return api;
  }

  /* ---- The link row --------------------------------------------------- */

  function openLink() {
    if (!linkbar || !linkInput) return;
    remember();
    var sel = window.getSelection();
    var a = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : null;
    if (a && a.nodeType === 3) a = a.parentNode;
    a = a && a.closest ? a.closest('a') : null;

    linkInput.value = (a && content.contains(a)) ? a.getAttribute('href') || '' : '';
    linkbar.classList.add('is-open');
    linkInput.focus();
    linkInput.select();
  }

  function closeLink(back) {
    if (!linkbar) return;
    linkbar.classList.remove('is-open');
    if (back) restore();
  }

  function applyLink() {
    var url = safeUrl(linkInput ? linkInput.value : '');
    if (!url) {
      /* An address that cannot be linked safely is not quietly dropped. */
      if (linkInput) {
        linkInput.setAttribute('aria-invalid', 'true');
        linkInput.focus();
      }
      return;
    }
    if (linkInput) linkInput.removeAttribute('aria-invalid');
    closeLink(true);
    run('createLink', url);

    /* execCommand cannot set attributes, and a link in a document someone
       else will open should not hand the opener window over with it. */
    toArray(content.querySelectorAll('a[href]')).forEach(function (a) {
      if (!a.getAttribute('rel')) a.setAttribute('rel', 'noreferrer noopener');
    });
    changed();
  }

  /* ---- Events --------------------------------------------------------- */

  /* The caret must not leave the content when a button is pressed, or there
     is no selection left to format by the time the click lands. */
  function onToolbarDown(event) {
    if (event.target.closest('.editor-btn')) event.preventDefault();
  }

  function onToolbarClick(event) {
    var b = event.target.closest ? event.target.closest('.editor-btn') : null;
    if (!b || !toolbar.contains(b)) return;

    var cmd = b.getAttribute('data-editor-cmd');
    var blk = b.getAttribute('data-editor-block');
    var act = b.getAttribute('data-editor-action');

    if (cmd) run(cmd);
    else if (blk) run('formatBlock', blk);
    else if (act === 'link') openLink();
    else if (act === 'unlink') run('unlink');
    else if (act === 'clear') run('removeFormat');
  }

  function onToolbarKeydown(event) {
    var b = event.target.closest ? event.target.closest('.editor-btn') : null;
    if (!b) return;
    var at = buttons.indexOf(b);
    if (at === -1) return;

    var next = -1;
    if (event.key === 'ArrowRight') next = (at + 1) % buttons.length;
    else if (event.key === 'ArrowLeft') next = (at - 1 + buttons.length) % buttons.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = buttons.length - 1;
    else return;

    event.preventDefault();
    buttons.forEach(function (x, i) { x.tabIndex = i === next ? 0 : -1; });
    buttons[next].focus();
  }

  function onLinkbarClick(event) {
    if (event.target.closest('[data-editor-linkapply]')) applyLink();
    else if (event.target.closest('[data-editor-linkcancel]')) closeLink(true);
  }

  function onLinkbarKeydown(event) {
    if (event.key === 'Enter') { event.preventDefault(); applyLink(); }
    else if (event.key === 'Escape') { event.preventDefault(); closeLink(true); }
  }

  function onPaste(event) {
    if (!opts.plainPaste) return;
    event.preventDefault();
    var data = (event.clipboardData || window.clipboardData);
    var plain = data ? data.getData('text/plain') : '';
    if (plain) exec('insertText', plain);
    changed();
  }

  var repaint = null;

  function onKeydown(event) {
    /* The browser already maps these to execCommand inside a
       contenteditable. They are caught only so the toolbar is repainted —
       without this the button stays unpressed after Ctrl+B. */
    if ((event.ctrlKey || event.metaKey) && 'biu'.indexOf(event.key.toLowerCase()) !== -1) {
      window.clearTimeout(repaint);
      repaint = window.setTimeout(function () { sync(); changed(); }, 0);
    }
  }

  function onInput() { changed(); }

  function onSelectionChange() {
    if (!content.contains(document.activeElement) &&
        document.activeElement !== content) return;
    remember();
    sync();
  }

  var api = {
    el: el,
    content: content,

    value: function () { return content.innerHTML; },

    setValue: function (html) {
      content.innerHTML = html == null ? '' : html;
      saved = null;
      changed();
      sync();
      return api;
    },

    text: text,
    length: function () { return text().length; },
    isOver: function () { return !!maxlength && text().length > maxlength; },

    focus: function () { content.focus(); return api; },
    clear: function () { return api.setValue(''); },
    command: run,

    refresh: function () {
      collect();
      sync();
      changed();
      return api;
    },

    destroy: function () {
      if (toolbar) {
        toolbar.removeEventListener('mousedown', onToolbarDown);
        toolbar.removeEventListener('click', onToolbarClick);
        toolbar.removeEventListener('keydown', onToolbarKeydown);
      }
      if (linkbar) {
        linkbar.removeEventListener('click', onLinkbarClick);
        linkbar.removeEventListener('keydown', onLinkbarKeydown);
      }
      content.removeEventListener('input', onInput);
      content.removeEventListener('paste', onPaste);
      content.removeEventListener('keydown', onKeydown);
      document.removeEventListener('selectionchange', onSelectionChange);
      window.clearTimeout(repaint);
      if (field && field.parentNode) field.parentNode.removeChild(field);
      byElement.delete(el);
      return null;
    }
  };

  /* Tags rather than inline styles: <b> and <i>, not <span style="…">.
     Which tags exactly is the browser's choice and not ours — what this
     buys is markup a stylesheet can reach, instead of colours and font
     sizes frozen into the saved document. Both calls are best-effort: a
     browser that does not know them ignores them. */
  exec('styleWithCSS', false);
  exec('defaultParagraphSeparator', 'p');

  build();
  collect();

  if (name) {
    field = el.querySelector('input[type="hidden"][name="' + name + '"]');
    if (!field) {
      field = document.createElement('input');
      field.type = 'hidden';
      field.name = name;
      el.appendChild(field);
    }
  }

  if (toolbar) {
    toolbar.addEventListener('mousedown', onToolbarDown);
    toolbar.addEventListener('click', onToolbarClick);
    toolbar.addEventListener('keydown', onToolbarKeydown);
  }
  if (linkbar) {
    linkbar.addEventListener('click', onLinkbarClick);
    linkbar.addEventListener('keydown', onLinkbarKeydown);
  }
  content.addEventListener('input', onInput);
  content.addEventListener('paste', onPaste);
  content.addEventListener('keydown', onKeydown);
  document.addEventListener('selectionchange', onSelectionChange);

  changed();
  sync();

  byElement.set(el, api);
  return api;
}

function Editor(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-editor]')).forEach(function (el) {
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
  var box = el.closest ? el.closest('[data-editor]') : null;
  return (box && byElement.get(box)) || null;
}

Editor.create = create;
Editor.get = get;
Editor.tools = TOOLS;

export { Editor, create, get };
export default Editor;
