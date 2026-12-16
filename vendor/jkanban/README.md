# jKanban, vendored

`jkanban.js`, copied verbatim from
[jKanban](https://github.com/riktar/jkanban) **1.3.1** — the package's
`dist/jkanban.js`. 51.1 KB on disk; 12.5 KB over the wire gzipped.

Apache-2.0; see `LICENSE`.

Committed rather than loaded from a CDN for the same reason Floating UI is —
see `../floating-ui/README.md`.

## It is a bundle, and dragula rides inside it

`dist/jkanban.js` is a browserify bundle. jKanban itself is the first 570
lines; the rest is [dragula](https://github.com/bevacqua/dragula) 3.x and its
five small dependencies (`contra`, `crossvent`, `custom-event`, `atoa`,
`ticky`), each still wrapped in its own `require` closure. That is why one
52 KB file carries a component whose own source is about 15 KB.

Two consequences worth knowing before you touch the file:

* **Two licences apply.** jKanban is Apache-2.0, dragula is MIT. The MIT text
  is in `LICENSE-dragula` because the bundle strips it from the source it
  inlines, and a bundled MIT dependency still has to travel with its notice.
* **`window.jKanban` is the only export.** The bundle's wrapper assigns it and
  nothing else. `require` inside the file resolves against browserify's own
  numbered module map, not against anything on the page, so there is no module
  system to hook and no way to reach the inner `dragula` except through the
  `kanban.dragula` property jKanban happens to leave on the instance
  (`jkanban.js:35`).

**Do not reach for the `src/` build.** The package's `src/jkanban.js` is the
same code without the bundle, but it `require`s dragula from npm and this kit
has no bundler. The dist file is the build.

## Upstream has been still since 2020

1.3.1 is the last release. The repository has open issues about touch support
and about `options.boards` going stale, neither of which will be fixed
upstream. So treat `jkanban.js` as a frozen artefact: `kanban/kanban.js`
works around its behaviour from the outside and never patches it, which means
dropping in a newer file — if one ever appears — is a one-line change rather
than a merge.

## Neither stylesheet is vendored

The package ships `dist/jkanban.css` and `dist/jkanban.min.css`. Both are
dropped, which puts jKanban in the Dropzone category rather than the
noUiSlider one: nothing in them is load-bearing geometry. They set a Helvetica
stack, `#eee` columns, white cards, a 2px grey border, `float: left` on the
board, and a `box-shadow` on drag. Every line of that is decoration this kit
has its own answer for, and `kanban/kanban.css` writes the whole surface from
tokens instead.

**Four rules are the exception, and they have been copied across.** Dragula
ships no stylesheet of its own — it only toggles class names and expects the
page to define them — and jKanban's stylesheet is where that definition
lives. So `kanban/kanban.css` reproduces them, under a comment saying why:

| Class | Dragula sets it on | Without the rule |
| --- | --- | --- |
| `.gu-mirror` | The floating copy that follows the pointer | No drag is visible at all |
| `.gu-hide` | The original, while the mirror is up | The card appears in two places |
| `.gu-unselectable` | The container being dragged over | The drag selects the page text |
| `.gu-transit` | The gap the card will land in | No drop indication |

`.gu-mirror` in particular needs `position: fixed` and a high `z-index`, and
dragula positions it with inline `left`/`top`. Lose the rule and the mirror is
laid out in flow, somewhere off the bottom of the board.

Since no vendor stylesheet is loaded, there is nothing unlayered to lose to,
and `kanban/kanban.css` can live entirely inside `@layer components`. Compare
`rangeslider/rangeslider.css`, which cannot.

## Gotchas the wrapper absorbs

Each of these is a real line in the file above, and each is why
`kanban/kanban.js` does something that looks roundabout.

### `dragTo: null` crashes the drag

`jkanban.js:138` guards with `boardJSON.dragTo !== undefined` and then calls
`boardJSON.dragTo.indexOf(...)`. A board object carrying `dragTo: null` passes
the guard and throws on every pointer drag. The wrapper therefore **omits the
key** when a board has no restriction rather than setting it to `null`, and
deletes it from caller-supplied board objects too.

### `addElement` takes two arguments, not three

`jkanban.js:192` is `addElement(boardID, element)`. There is no index
parameter; a card always lands at the end. The wrapper's `addCard()` accepts a
position and moves the node afterwards.

### `options.boards` goes stale after the first drag

jKanban builds the DOM from `options.boards` and then never writes back to it.
Drag one card and the array still describes the original layout. So
`toJSON()` and `counts()` read the DOM, not the options, and the array handed
to the library is a deep copy — mutating the caller's array would be a
surprise, and reading it back would be a lie.

### `enableAllBoards()` runs against the whole document

`jkanban.js` reaches for `document.querySelectorAll('.disabled-board')`, so a
drag ending on one board re-enables the columns of every other board on the
page. The wrapper replaces the method on the instance with an element-scoped
version.

### Dragging is off below 700px

`jkanban.js:44` defaults `responsive: '700'` and line 81 gates the drake
behind `window.innerWidth > self.options.responsive`. This is not a reduced
drag on small screens — no drake is constructed, so there is no dragging at
all, on a phone, where a kanban board is most likely to be used. The wrapper
passes `responsive: 0`, which is the whole fix and touches nothing else.
(`responsivePercentage: true` is a different mode entirely — it stacks the
columns full-width — and is left alone.)

### Four `innerHTML` writes

Card titles, column titles and the add-button content all go in through
`innerHTML`. A kanban's content is text somebody typed into a form, so the
wrapper escapes on the way in and `data-kanban-html` is the deliberate
opt-out. Escaping at the boundary rather than patching the writes keeps the
library's own code path intact, which matters for a file that will never be
updated.

### No keyboard, no ARIA

There is no `keydown` handler, no `tabindex`, no `role` and no `aria-`
attribute anywhere in jKanban. The whole keyboard and announcement layer is
`kanban/kanban.js`. Its column header is also a bare `<header>` inside a
`<div>`, which is a `banner` landmark — twenty of them on a six-board page —
so each is given `role="none"` and the column becomes the labelled group
instead.
