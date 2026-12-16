# FullCalendar, vendored

`fullcalendar.js`, copied verbatim from
[FullCalendar](https://fullcalendar.io/) **7.1.5** — the package's `all/global.js`
entry. 934.8 KB; 194.8 KB over the wire gzipped.

`theme.js` (25.3 KB, 4.1 KB gzipped) and `theme.css` (12.7 KB, 2.6 KB) are the
**classic** theme, from `themes/classic/`. `skeleton.css` (9.0 KB, 2.4 KB) is
the structural stylesheet every theme sits on.

FullCalendar 7 is MIT; see `LICENSE`. That is worth saying plainly because it
was not always so — the scheduler/timeline views were commercial under v5, and
older write-ups still say the library is dual-licensed. For a kit that is
copied into other people's projects this is the whole story: no licence key, no
seat count, no revenue test.

Committed rather than loaded from a CDN for the same reason Floating UI is —
see `../floating-ui/README.md`.

## It is big

By a distance the largest file in the kit: `fullcalendar.js` on its own is
roughly seven times `leaflet.js` and eight times `flatpickr.js`. There is no
smaller build to choose — v7 ships the views as one bundle, and the per-view
entry points in the package (`daygrid`, `timegrid`, `list`, `multimonth`) are
ES modules for bundler projects, which this kit is not.

So put it on the pages that need a calendar, not in a global bundle. 195 KB
gzipped is defensible on a scheduling screen and indefensible on a login page.

## What uses it

Only `calendar/calendar.js`. Nothing else in the kit touches the FullCalendar
API, so the dependency begins and ends in one file.

A `[data-calendar]` with no FullCalendar gets one `console.warn` naming the
missing script and is left alone, rather than failing quietly.

## Load order matters

```html
<link rel="stylesheet" href="../seadragonui/vendor/fullcalendar/skeleton.css">
<link rel="stylesheet" href="../seadragonui/vendor/fullcalendar/theme.css">
<link rel="stylesheet" href="../seadragonui/calendar/calendar.css">

<script src="../seadragonui/vendor/fullcalendar/fullcalendar.js"></script>
<script src="../seadragonui/vendor/fullcalendar/theme.js"></script>
<script src="../seadragonui/calendar/calendar.js"></script>
```

`skeleton.css` then `theme.css`; the theme assumes the skeleton underneath it.
`calendar.css` is last by the same convention as every other component here,
though in this one case it would work anywhere — it defines variables and
overrides nothing. See below.

`fullcalendar.js` first among the scripts. `theme.js` pushes itself onto
`FullCalendar.Shared`'s plugin list when it executes, so the other way round it
throws. `calendar.js` reads the globals when it initialises a calendar, not
when it loads, so its own tag may come in any order after `fullcalendar.js`.

### `theme.js` is not optional, and leaving it out fails quietly

This is the trap in v7 and it cost an hour the first time. A theme is a **pair**
of files: `theme.js` supplies the class names as calendar options, `theme.css`
holds the rules that match them. Load only the stylesheet — the obvious thing to
do, since every other library here needs no theme script — and the calendar
still renders perfectly happily, as unstyled text on a bare grid. No error, no
warning, nothing in the console. The symptom looks like a CSS path problem and
is not.

## Why there is no `.fc-` override anywhere in this kit

Leaflet and flatpickr are dressed by writing rules that beat the library's own.
That is impossible here, and `calendar/calendar.css` explains it at length. The
short version:

```css
.fc-5r { z-index: 0 !important; }      /* skeleton.css */
.fc-classic-0Bj { border-color: ... }  /* theme.css */
```

The class names are generated. `.fc-classic-0Bj` is a build artefact that will
be a different string after the next patch release, so anything written against
it breaks silently on a version bump. `skeleton.css` also marks 158 of its 174
declarations `!important`, deliberately, to protect a stacking order.

What *is* stable is the palette: **28 custom properties** the package reads and
does not define. `calendar.css` defines all 28 from the kit's tokens. To
restyle a calendar, change a variable.

Three of the 28 — `--fc-classic-event`, `--fc-classic-event-contrast` and
`--fc-classic-background-event` — appear in no `.css` file at all. `theme.js`
hands them to FullCalendar as options, which get written into each event's
inline style. An audit that greps only the stylesheets concludes they are dead
and removes them; the visible result is pale text on a pale fill at about
1.5:1, with nothing in the console.

## What is deliberately not here

- **`themes/classic/palette.css`.** The theme's own default values for those 28
  variables: Tailwind slate buttons, a `#3788d8` event, a yellow today. Every
  one would have to be overridden. Defining the set in `calendar.css` instead
  is the same number of lines without the fight. Same call the kit made on
  `MarkerCluster.Default.css` and `monthSelect/style.css`.
- **The other four themes** — `breezy`, `forma`, `monarch`, `pulse`. Each is a
  *replacement* for `classic`, each with its own palette. The kit has one
  theme, in tokens, that follows `.dark` on its own.
- **`locales-all/` and `locales/`.** 60-odd locale files. English is built into
  `fullcalendar.js`, and `calendar.js` exposes `data-calendar-first-day` and
  `data-calendar-locale`. A project that needs German month names should vendor
  `locales/de` itself.
- **`interaction`, `daygrid`, `timegrid`, `list`, `multimonth`.** The per-view
  entry points. All of them are already inside `all/global.js`; these exist for
  bundler projects that want to pick.
- **`preact`, `public-api`, `protected-api`, `public-components`.** Build-time
  surfaces for people extending FullCalendar in a framework. This kit has no
  bundler.

## Dark mode is not FullCalendar's

`theme.css` ships a dark block keyed on `[data-color-scheme="dark"]`. The kit
puts `.dark` on `<html>` and nothing ever sets `data-color-scheme`, so that
block is inert and the `.dark` section of `calendar.css` is the only one that
fires. One mechanism, not two. Do not be tempted to set `data-color-scheme` as
well — it would work, and then there would be two places to change a colour.

## Refreshing it

A devDependency for exactly this reason — npm is how the files get here, not
how they get served:

```
npm install --save-dev fullcalendar@<version>
npm run ui:vendor
```

`ui:vendor` copies Floating UI, Chart.js, Leaflet, flatpickr and these four out
of `node_modules/` and into `vendor/`. Re-run it after any bump, and re-read
the sizes above.

The copy step also drops each file's trailing `//# sourceMappingURL` comment,
because the `.map` files are not vendored and a dangling reference puts a 404
in everyone's devtools.

**Check the palette after a bump.** The variable names are the contract this
kit depends on, and they are the thing most likely to move between majors. The
check is a grep for `var(--fc` across all four vendored files, compared against
what `calendar.css` defines — anything referenced and undefined is a silent
failure, not an error.
