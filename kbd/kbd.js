/*!
 * Kbd: the modifier keys, named for the keyboard in front of the reader
 *
 * "Press Ctrl + K" is wrong on a Mac and "Press ⌘ + K" is wrong everywhere
 * else, and a page written in HTML has to pick one before it knows which it
 * is looking at. This swaps the modifier names after the page arrives, so one
 * document can say the right thing on both.
 *
 * It is the only thing here. Keys, combinations and the reference list are
 * all CSS — a page whose shortcuts use no modifiers needs no script at all.
 *
 * Markup — name the key abstractly, and write the non-Apple label as the
 * text, so the page is already correct before any script runs:
 *   <kbd class="kbd" data-kbd-key="mod">Ctrl</kbd>
 *
 * Usage:
 *   import { Kbd } from 'seadragonui';   // or 'seadragonui/kbd'
 *   Kbd();   // every [data-kbd-key] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   ...markup...
 *   <script>SeadragonUI.Kbd();</script>
 *
 * WITH THE SCRIPT TAG, PUT THE CALL AFTER THE MARKUP, at the end of <body>.
 * A script tag blocks the parser, so the swap happens before the browser has
 * painted anything and nobody sees "Ctrl" turn into "⌘". Called from <head>
 * instead, it has to wait for DOMContentLoaded — which it does, correctly,
 * but a frame of the wrong label can get out first. A module script is
 * deferred, so the same is true of it wherever it is written.
 *
 * Options:
 *   Kbd({
 *     root:  document,   // where to look for [data-kbd-key]
 *     apple: null        // null to detect; true or false to force
 *   });
 *
 *   Kbd.apple            // what the detection decided
 *   Kbd.label('mod')     // 'Ctrl' or '⌘'
 *   Kbd.spoken('mod')    // 'Control' or 'Command' — the word a reader hears
 *   Kbd.destroy(root)    // put the non-Apple labels back, as the markup had them
 *
 * The keys it knows: mod, ctrl, alt, shift, meta, enter. Anything else in
 * data-kbd-key is left exactly as written, so an unknown key is a key this
 * does not touch rather than a key it empties.
 *
 * mod IS THE ONE TO REACH FOR. It means "the modifier this platform uses for
 * application shortcuts" — Control on a PC, Command on a Mac. ctrl means the
 * literal Control key, which on an Apple keyboard is ⌃ and is NOT the same
 * key: ⌘C copies and ⌃C does not. Writing mod where you mean the shortcut
 * modifier is the whole difference between a correct page and a page that
 * tells a Mac reader to press Control.
 *
 * WHY role="img" GOES ON WITH THE SYMBOL. A screen reader meeting "⌘" may
 * read it as "command", or as "place of interest sign", or say nothing at
 * all. So when the label becomes a symbol, the element is given the spoken
 * word as an aria-label — and a name on a <kbd> is only honoured if the
 * element has a role that can be named, which <kbd> does not: it maps to
 * generic, and ARIA says generic elements cannot be named. role="img" is a
 * role that can be, and it costs nothing real, because no browser exposes
 * <kbd> as anything a reader announces in the first place.
 *
 * ABOUT THE DETECTION. It asks about the platform, not the keyboard, and
 * that is the right question: a PC keyboard plugged into a Mac still sends
 * Command where macOS expects it, and an iPad with a keyboard case is an
 * Apple layout. navigator.userAgentData.platform is asked first, which is
 * the supported way; outside Chromium it does not exist, so the fall-back is
 * navigator.platform, which is deprecated and still the only synchronous
 * signal there is. Neither can be trusted absolutely, which is why `apple`
 * is an option: a page that knows better should say so.
 */
import { isBrowser, merge, toArray, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  apple: null
};

/* label: what is printed on the cap. say: the word a reader should hear
   when the cap is a symbol. A key with no `mac` entry is the same on both
   platforms and is left alone. */
var KEYS = {
  mod:   { pc: 'Ctrl',  mac: '⌘', pcSay: 'Control', macSay: 'Command' },
  ctrl:  { pc: 'Ctrl',  mac: '⌃', pcSay: 'Control', macSay: 'Control' },
  alt:   { pc: 'Alt',   mac: '⌥', pcSay: 'Alt',     macSay: 'Option' },
  shift: { pc: 'Shift', mac: '⇧', pcSay: 'Shift',   macSay: 'Shift' },
  meta:  { pc: 'Win',   mac: '⌘', pcSay: 'Windows', macSay: 'Command' },
  enter: { pc: 'Enter', mac: '↩', pcSay: 'Enter',   macSay: 'Return' }
};

function detect() {
  var nav = window.navigator || {};
  var uad = nav.userAgentData;
  if (uad && typeof uad.platform === 'string' && uad.platform) {
    return /mac|ios/i.test(uad.platform);
  }
  return /Mac|iPhone|iPad|iPod/.test(nav.platform || nav.userAgent || '');
}

/* Asked the first time it is needed rather than on import, so the module
   can be loaded where there is no browser to ask. There the answer is
   "not Apple", which is the label the markup already carries. */
var detected = null;

function isApple() {
  if (!isBrowser) return false;
  if (detected === null) detected = detect();
  return detected;
}

function label(key, onApple) {
  var entry = KEYS[String(key || '').toLowerCase()];
  if (!entry) return null;
  var mac = onApple === undefined ? isApple() : !!onApple;
  return mac && entry.mac ? entry.mac : entry.pc;
}

function spoken(key, onApple) {
  var entry = KEYS[String(key || '').toLowerCase()];
  if (!entry) return null;
  var mac = onApple === undefined ? isApple() : !!onApple;
  return mac ? entry.macSay : entry.pcSay;
}

/* Written from the key name every time, never from whatever text is there
   now, so running this twice — or after a re-render — gives the same
   answer as running it once. */
function paint(el, onApple) {
  var key = el.getAttribute('data-kbd-key');
  var entry = KEYS[String(key || '').toLowerCase()];
  if (!entry) return false;

  var text = label(key, onApple);
  /* The Apple label is the symbol, so "is this a symbol" is just "did the
     Apple label win". Tested against the table rather than by sniffing the
     string for a non-ASCII character, which would answer the wrong
     question the moment a label is a word in another script. */
  var isSymbol = text === entry.mac;

  el.textContent = text;

  if (isSymbol) {
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', spoken(key, onApple));
  } else {
    /* Back to a word: the name and the role were only ever there to stand
       in for a glyph, so both come off rather than being left behind
       saying something the text already says. */
    el.removeAttribute('role');
    el.removeAttribute('aria-label');
  }
  return true;
}

function Kbd(options) {
  var opts = merge(DEFAULTS, options);
  var onApple = opts.apple === null || opts.apple === undefined ? isApple() : !!opts.apple;
  var painted = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-kbd-key]')).forEach(function (el) {
      if (paint(el, onApple)) painted.push(el);
    });
  }

  onReady(init);

  return painted;
}

/* Back to the non-Apple label, which is what the markup is written with.
   There are no listeners to remove and no instance to forget: this only
   undoes the paint, so a framework has something to call on unmount. */
function destroy(root) {
  if (!isBrowser) return;
  toArray((root || document).querySelectorAll('[data-kbd-key]')).forEach(function (el) {
    paint(el, false);
  });
}

/* No create/get pair here, and nothing cached on the element. This
   writes text once and holds no state, so there is no instance for it to
   be an instance of — and because every call recomputes from
   data-kbd-key, calling Kbd() again after adding markup is the whole of
   the update story. */
Object.defineProperty(Kbd, 'apple', { get: isApple, enumerable: true });
Kbd.label = label;
/* Not Kbd.name: a function's own `name` is read-only, and assigning to it
   throws outright under 'use strict' rather than quietly doing nothing. */
Kbd.spoken = spoken;
Kbd.keys = KEYS;
Kbd.paint = paint;
Kbd.destroy = destroy;

export { Kbd };
export default Kbd;
