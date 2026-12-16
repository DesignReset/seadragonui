/*!
 * Carousel: the arrows, the dots and the words
 *
 * The scrolling is not in here. The track is a real scroll container with
 * scroll-snap points, so the swipe, the momentum, the wheel, the scrollbar,
 * the smooth scrolling and the right-to-left direction all belong to the
 * browser and are already correct on hardware nobody here owns. What this
 * adds is everything around it: buttons that move it a slide at a time, dots
 * and thumbnails that say where you are, a counter, a pause control, and the
 * sentence a screen reader hears when the slide changes.
 *
 * Take the script away and the strip still scrolls. That is the point of
 * building it this way round.
 *
 * Markup:
 *   <section class="carousel" data-carousel
 *            aria-roledescription="carousel" aria-label="Featured">
 *     <div class="carousel-frame">
 *       <ul class="carousel-track" tabindex="0" role="group" aria-label="Slides">
 *         <li class="carousel-slide" role="group"
 *             aria-roledescription="slide" aria-label="1 of 3">...</li>
 *       </ul>
 *       <button class="carousel-arrow carousel-arrow--prev" type="button" data-carousel-prev>...</button>
 *       <button class="carousel-arrow carousel-arrow--next" type="button" data-carousel-next>...</button>
 *     </div>
 *     <div class="carousel-dots" data-carousel-dots></div>
 *     <p class="sr-only" role="status" data-carousel-status></p>
 *   </section>
 *
 * Every hook the script looks for is found anywhere inside the root, so the
 * .carousel-frame around the track and the arrows changes nothing here. It is
 * there because the arrows are centred on the slides and the root also holds
 * the dots -- see carousel.css.
 *
 * Usage:
 *   import { Carousel } from 'seadragonui';   // or 'seadragonui/carousel'
 *   Carousel();   // every [data-carousel] on the page
 *
 *   Script tag, no bundler:
 *   <script src="seadragonui/dist/seadragonui.global.js"></script>
 *   <script>SeadragonUI.Carousel();</script>
 *
 *   Carousel.create(el, options);       // or one
 *   Carousel.get(el);                   // the instance, from the root or
 *                                       // anything inside it
 *
 * Options:
 *   Carousel({
 *     root:      document,  // where to look for [data-carousel]
 *     loop:      false,     // wrap around at the ends
 *     autoplay:  false,     // rotate on its own
 *     interval:  5000,      // ms between slides when it does
 *     pauseOn:   true,      // stop on hover and on focus within
 *     onChange:  function (instance, detail) {}
 *   });
 *
 * Per carousel, in the markup, which is where this kind of thing belongs:
 *   data-carousel-loop, data-carousel-autoplay, data-carousel-interval
 *
 * Each instance:
 *   { el, track, slides, index(), count(), goTo(), next(), prev(),
 *     play(), pause(), playing(), destroy() }
 *
 * Events (bubble from the root):
 *   'carousel:change'  detail: { carousel, index, previous, cause }
 *   'carousel:play'    detail: { carousel }
 *   'carousel:pause'   detail: { carousel, cause }
 *
 * THE CURRENT SLIDE IS MEASURED, NOT REMEMBERED. There is no stored index
 * that the scroll position is kept in step with, because the scroll position
 * is the truth and anything else is a copy that a swipe can invalidate
 * between frames. index() asks which slide is nearest the snap line right
 * now, off getBoundingClientRect, which is also why it needs no special case
 * for right-to-left: the rectangles come back in the direction the document
 * actually runs.
 *
 * SCROLLING IS DONE BY scrollIntoView, FOR THE SAME REASON. Working out a
 * scrollLeft means handling RTL, where the value is negative in some engines
 * and not others, and handling whether the slide should land at the edge or
 * in the middle. scrollIntoView takes `inline`, and the value it should get
 * is already written down in the slide's own scroll-snap-align — so the
 * script reads that back out of the computed style rather than being
 * configured a second time. Set .carousel--center and the script follows.
 *
 * THE ARROW KEYS ARE TAKEN OVER, which looks like fighting the browser and
 * is not. A focused scroll container scrolls about 40px per arrow press;
 * under scroll-snap-type: mandatory it then snaps back to where it started,
 * so the key appears to do nothing at all. One slide per press is what the
 * key was reaching for.
 *
 * AUTOPLAY COMES WITH A PAUSE CONTROL and the two are not separable. Anything
 * that moves by itself for more than five seconds needs a way to stop it,
 * and a carousel is the example the rule was written for. If autoplay is
 * asked for and no [data-carousel-play] is in the markup, this refuses to
 * start it and says so in the console — louder than a note in the docs that
 * nobody reads, and it fails towards a carousel that sits still rather than
 * one that cannot be stopped.
 *
 * It also stops on hover, on focus landing inside, while the tab is in the
 * background, and entirely under prefers-reduced-motion.
 *
 * THE VISIBLE COUNTER IS NOT THE LIVE REGION. It is a readout, there to be
 * looked at or navigated to, and it never announces. The announcement is a
 * separate [data-carousel-status] -- usually .sr-only with role="status" --
 * and it is the only thing that can do the job, because NOTHING IN THE DOM
 * CHANGES WHEN A SCROLL CONTAINER SCROLLS: a live region on the track would
 * have nothing to fire on. Both are optional and both are filled if they are
 * there.
 *
 * Write the counter so that it reads as a sentence rather than as "3 slash
 * 7" -- the production page shows the markup, which is a visible " / " under
 * aria-hidden and the words under .sr-only.
 */
import { isBrowser, merge, toArray, emitUncancelable, flagUnlessFalse, prefersReducedMotion, isRtl, onReady } from '../_base/dom.js';

var DEFAULTS = {
  root: null,
  loop: false,
  autoplay: false,
  interval: 5000,
  pauseOn: true,
  onChange: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function create(el, options) {
  if (!isBrowser || !el) return null;
  if (byElement.has(el)) return byElement.get(el);

  var opts = merge(DEFAULTS, options);

  var track = el.querySelector('.carousel-track') || el.querySelector('[data-carousel-track]');
  if (!track) {
    if (window.console && console.warn) {
      console.warn('Carousel: no .carousel-track inside this root, so there is nothing to scroll.', el);
    }
    return null;
  }

  var slides = toArray(track.querySelectorAll('.carousel-slide'));
  if (!slides.length) {
    if (window.console && console.warn) {
      console.warn('Carousel: the track has no .carousel-slide children.', el);
    }
    return null;
  }

  /* Markup wins over the call, because the call configures every carousel
     on the page and the markup configures this one. */
  opts.loop = flagUnlessFalse(el, 'data-carousel-loop', opts.loop);
  opts.autoplay = flagUnlessFalse(el, 'data-carousel-autoplay', opts.autoplay);
  var interval = parseInt(el.getAttribute('data-carousel-interval'), 10);
  if (isFinite(interval) && interval > 0) opts.interval = interval;

  var prevBtn = el.querySelector('[data-carousel-prev]');
  var nextBtn = el.querySelector('[data-carousel-next]');
  var dotsBox = el.querySelector('[data-carousel-dots]');
  var playBtn = el.querySelector('[data-carousel-play]');
  var statusEl = el.querySelector('[data-carousel-status]');
  var countEl = el.querySelector('[data-carousel-count]');
  var currentEl = el.querySelector('[data-carousel-current]');
  var totalEl = el.querySelector('[data-carousel-total]');
  var thumbs = toArray(el.querySelectorAll('[data-carousel-thumb]'));

  var api;
  var listeners = [];
  var dots = [];
  var timer = null;
  var frame = null;
  var idle = null;
  var last = -1;
  var spoken = -1;
  var playing = false;
  var hovered = false;
  var focused = false;

  function on(target, type, handler, opt) {
    if (!target) return;
    target.addEventListener(type, handler, opt || false);
    listeners.push([target, type, handler, opt || false]);
  }

  /* Where a slide is asked to come to rest. Written once, in CSS, on the
     slide — so .carousel--center needs no second switch in here. */
  function align() {
    var v = window.getComputedStyle(slides[0]).scrollSnapAlign || '';
    return v.indexOf('center') > -1 ? 'center' : 'start';
  }

  /* The nearest slide to the snap line, measured now. See the header: the
     scroll position is the truth, so nothing is cached. */
  function index() {
    var box = track.getBoundingClientRect();
    var centred = align() === 'center';
    /* Slides rest against the edge they start from, which is the right one
       in a right-to-left page. */
    var edge = isRtl(track) ? 'right' : 'left';
    var mark = centred ? box.left + box.width / 2 : box[edge];
    var best = 0;
    var bestGap = Infinity;
    slides.forEach(function (slide, i) {
      var r = slide.getBoundingClientRect();
      var at = centred ? r.left + r.width / 2 : r[edge];
      var gap = Math.abs(at - mark);
      if (gap < bestGap - 1) { bestGap = gap; best = i; }
    });
    return best;
  }

  function goTo(i, cause) {
    var n = slides.length;
    if (opts.loop) i = ((i % n) + n) % n;
    else i = Math.max(0, Math.min(n - 1, i));

    slides[i].scrollIntoView({
      /* nearest, so moving the carousel never scrolls the page under it. */
      block: 'nearest',
      inline: align(),
      behavior: prefersReducedMotion() ? 'auto' : 'smooth'
    });
    /* Not painted from here: the scroll handler does it when the position
       actually changes, so a click and a swipe go through one path. */
    if (cause) track.dataset.carouselCause = cause;
    return i;
  }

  function paint() {
    var i = index();
    var n = slides.length;

    dots.forEach(function (dot, d) {
      dot.setAttribute('aria-current', d === i ? 'true' : 'false');
    });
    thumbs.forEach(function (thumb, t) {
      thumb.setAttribute('aria-current', t === i ? 'true' : 'false');
    });

    if (prevBtn) prevBtn.disabled = !opts.loop && i === 0;
    if (nextBtn) nextBtn.disabled = !opts.loop && i === n - 1;

    if (currentEl) currentEl.textContent = String(i + 1);
    if (totalEl) totalEl.textContent = String(n);
    if (countEl && !currentEl) countEl.textContent = (i + 1) + ' / ' + n;

    if (i !== last) {
      var previous = last;
      last = i;
      /* The first paint is not a change: it is this carousel finding out
         where it already is. */
      if (previous !== -1) {
        var detail = {
          carousel: api,
          index: i,
          previous: previous,
          cause: track.dataset.carouselCause || 'scroll'
        };
        if (opts.onChange) opts.onChange(api, detail);
        emitUncancelable(el, 'carousel:change', detail);
      } else {
        spoken = i;
      }
    }
  }

  /* Said when the scrolling stops, not while it is moving. A jump of
     several slides passes through the ones between, and each of those is a
     change -- End on a four-slide carousel wrote three sentences into a
     polite live region, which may well read all three. One move, one
     sentence.

     Nothing here is silent about the slide it lands on: `spoken` is what
     was last announced, so a scroll that wanders and comes back says
     nothing, and one that ends somewhere new always does.

     It is also silent while the carousel is rotating on its own. A sentence
     every five seconds, forever, is not information; the reader moving it
     is what this is for, and the pause button is how they take it over. */
  function settle() {
    idle = null;
    delete track.dataset.carouselCause;
    if (!statusEl || playing) return;
    var i = index();
    if (i === spoken) return;
    spoken = i;
    statusEl.textContent = 'Slide ' + (i + 1) + ' of ' + slides.length;
  }

  /* Scroll fires many times a second and nothing here needs to run more
     often than the screen is drawn. */
  function onScroll() {
    if (frame) return;
    frame = window.requestAnimationFrame(function () {
      frame = null;
      paint();
    });
    if (idle) window.clearTimeout(idle);
    idle = window.setTimeout(settle, 220);
  }

  // ---- Autoplay ----------------------------------------------------------
  function tick() {
    timer = window.setTimeout(function () {
      /* Wrapping whether or not `loop` is set, because a slideshow that
         rotates to the end and stops has stopped for good, and the pause
         button is how it is meant to stop. */
      goTo(index() + 1 >= slides.length ? 0 : index() + 1, 'autoplay');
      tick();
    }, opts.interval);
  }

  function stop() {
    if (timer) { window.clearTimeout(timer); timer = null; }
  }

  function play() {
    if (playing || prefersReducedMotion()) return false;
    playing = true;
    el.classList.add('is-playing');
    if (playBtn) playBtn.setAttribute('aria-label', 'Pause the slideshow');
    if (statusEl) { statusEl.textContent = ''; spoken = index(); }
    tick();
    emitUncancelable(el, 'carousel:play', { carousel: api });
    return true;
  }

  function pause(cause) {
    if (!playing) return false;
    playing = false;
    stop();
    el.classList.remove('is-playing');
    if (playBtn) playBtn.setAttribute('aria-label', 'Play the slideshow');
    emitUncancelable(el, 'carousel:pause', { carousel: api, cause: cause || 'api' });
    return true;
  }

  /* Hover and focus suspend the timer without clearing the playing state:
     the button still says Pause, because the reader has not pressed it and
     it will carry on the moment the pointer leaves. */
  function suspend() {
    if (playing) stop();
  }
  function resume() {
    if (playing && !hovered && !focused && !document.hidden) { stop(); tick(); }
  }

  // ---- Dots --------------------------------------------------------------
  /* Generated rather than written out: one per slide is arithmetic, and a
     hand-written row is a count waiting to disagree with the slides. A
     container with children already in it is left alone, which is how a
     design that needs something other than a dot gets one. */
  function buildDots() {
    if (!dotsBox) return;
    if (dotsBox.children.length) {
      dots = toArray(dotsBox.children);
    } else {
      slides.forEach(function (slide, i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'carousel-dot';
        b.setAttribute('aria-label', 'Go to slide ' + (i + 1));
        dotsBox.appendChild(b);
        dots.push(b);
      });
    }
    dots.forEach(function (dot, i) {
      on(dot, 'click', function () { pause('interaction'); goTo(i, 'dot'); });
    });
  }

  // ---- Wiring ------------------------------------------------------------
  buildDots();

  thumbs.forEach(function (thumb, i) {
    on(thumb, 'click', function () { pause('interaction'); goTo(i, 'thumb'); });
  });

  on(prevBtn, 'click', function () { pause('interaction'); goTo(index() - 1, 'prev'); });
  on(nextBtn, 'click', function () { pause('interaction'); goTo(index() + 1, 'next'); });

  on(playBtn, 'click', function () {
    if (playing) pause('button');
    else play();
  });

  on(track, 'scroll', onScroll, { passive: true });

  on(track, 'keydown', function (e) {
    /* In a field inside a slide these keys move the caret or the value. */
    var t = e.target;
    if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;

    var i = index();
    var go = null;
    /* In a right-to-left page the next slide is the one on the left. */
    var rtl = isRtl(track);
    if (e.key === (rtl ? 'ArrowLeft' : 'ArrowRight') || e.key === 'ArrowDown') go = i + 1;
    else if (e.key === (rtl ? 'ArrowRight' : 'ArrowLeft') || e.key === 'ArrowUp') go = i - 1;
    else if (e.key === 'Home') go = 0;
    else if (e.key === 'End') go = slides.length - 1;
    else return;
    e.preventDefault();
    pause('interaction');
    goTo(go, 'key');
  });

  /* A swipe or a wheel is the reader taking over too, and a slideshow that
     carries on rotating under their thumb is fighting them. */
  on(track, 'pointerdown', function () { pause('interaction'); });
  on(track, 'wheel', function () { pause('interaction'); }, { passive: true });

  if (opts.pauseOn) {
    on(el, 'pointerenter', function () { hovered = true; suspend(); });
    on(el, 'pointerleave', function () { hovered = false; resume(); });
    on(el, 'focusin', function () { focused = true; suspend(); });
    on(el, 'focusout', function () { focused = false; resume(); });
  }

  /* Nothing is gained by rotating a carousel nobody is looking at, and the
     reader coming back to a slideshow four slides further on has lost
     their place for no reason. */
  on(document, 'visibilitychange', function () {
    if (document.hidden) suspend();
    else resume();
  });

  /* Slide widths are percentages of the track, so a resize moves the snap
     positions and the measured index can change without a scroll event. */
  var ro = null;
  if (window.ResizeObserver) {
    ro = new window.ResizeObserver(function () { paint(); });
    ro.observe(track);
  }

  api = {
    el: el,
    track: track,
    slides: slides,

    index: function () { return index(); },
    count: function () { return slides.length; },
    playing: function () { return playing; },

    goTo: function (i) { return goTo(i, 'api'); },
    next: function () { return goTo(index() + 1, 'api'); },
    prev: function () { return goTo(index() - 1, 'api'); },

    play: function () { return play(); },
    pause: function () { return pause('api'); },

    destroy: function () {
      pause('destroy');
      if (frame) { window.cancelAnimationFrame(frame); frame = null; }
      if (idle) { window.clearTimeout(idle); idle = null; }
      if (ro) { ro.disconnect(); ro = null; }
      listeners.forEach(function (entry) {
        entry[0].removeEventListener(entry[1], entry[2], entry[3]);
      });
      listeners = [];
      /* Only what was generated. A dot the page wrote is the page's. */
      if (dotsBox && !dotsBox.dataset.carouselKeep) {
        dots.forEach(function (dot) {
          if (dot.parentNode === dotsBox && dot.classList.contains('carousel-dot')) {
            dotsBox.removeChild(dot);
          }
        });
      }
      dots = [];
      el.classList.remove('is-playing');
      byElement.delete(el);
      return null;
    }
  };

  byElement.set(el, api);
  paint();

  if (opts.autoplay) {
    if (!playBtn) {
      /* See the header. It fails towards a carousel that sits still. */
      if (window.console && console.warn) {
        console.warn('Carousel: autoplay was asked for but there is no [data-carousel-play] ' +
          'button to stop it, so it has not been started. Anything that moves on its own ' +
          'for more than five seconds needs a visible control that pauses it.', el);
      }
    } else if (prefersReducedMotion()) {
      if (playBtn) playBtn.setAttribute('aria-label', 'Play the slideshow');
    } else {
      play();
    }
  } else if (playBtn) {
    playBtn.setAttribute('aria-label', 'Play the slideshow');
  }

  return api;
}

function Carousel(options) {
  var opts = merge(DEFAULTS, options);
  var instances = [];

  function init() {
    var root = opts.root || document;
    toArray(root.querySelectorAll('[data-carousel]')).forEach(function (el) {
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
  var host = el.closest ? el.closest('[data-carousel]') : null;
  return (host && byElement.get(host)) || null;
}

Carousel.create = create;
Carousel.get = get;

export { Carousel, create, get };
export default Carousel;
