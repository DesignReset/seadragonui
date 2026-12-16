/*!
 * Cork Admin — documentation navigation
 * ---------------------------------------------------------------------------
 * THE single source of truth for the docs sidebar and the prev/next links.
 * Nothing else defines the nav: docs.js renders both from the data below.
 *
 * To add a page:
 *   1. Add an { title, href } entry to the right group, in the order it should
 *      appear. Components go in alphabetical order.
 *   2. href is relative to the documentation/ root (no leading slash).
 *      Each page carries data-docs-base on <body>, which docs.js prefixes.
 *   3. Give the page's <body> a data-docs-page that matches its href exactly,
 *      so it is highlighted in the sidebar and gets the right prev/next.
 *
 * Pages left out of this file (components/_template.html) are simply not in
 * the nav and have no prev/next — that is intentional.
 */
(function (global) {
  'use strict';

  /* Where "Edit on GitHub" and the sidebar's GitHub icon point.
     PLACEHOLDER — no git remote exists for this project yet.
     Set `url` to the repository and `editBase` to the blob/edit URL that the
     page path is appended to; both are used in one place only (docs.js). */
  global.DOCS_REPO = {
    url: '#',
    editBase: ''          // e.g. 'https://github.com/<owner>/<repo>/edit/main/seadragonui/documentation/'
  };

  global.DOCS_NAV = [
    {
      title: 'Getting Started',
      items: [
        { title: 'Introduction',      href: 'getting-started/introduction.html' },
        { title: 'Licenses',          href: 'getting-started/licenses.html' },
        { title: 'Folder Structure',  href: 'getting-started/folder-structure.html' },
        { title: 'Starter Kit',       href: 'getting-started/starter-kit.html' },
        { title: 'Installation',      href: 'getting-started/installation.html' },
        { title: 'Overview',          href: 'components/overview.html' }
      ]
    },
    {
      title: 'Foundations',
      items: [
        { title: 'Colors',     href: 'foundations/colors.html' },
        { title: 'Typography', href: 'foundations/typography.html' },
        { title: 'Shadows',    href: 'foundations/shadows.html' },
        { title: 'Grid',       href: 'foundations/grid.html' },
        { title: 'Colour mode',  href: 'foundations/colour-mode.html' },
        { title: 'Colour themes', href: 'foundations/colour-themes.html' },
        { title: 'Right to left', href: 'foundations/right-to-left.html' }
      ]
    },
    {
      title: 'Components',
      items: [
        { title: 'Accordion',  href: 'components/accordion.html' },
        { title: 'Alert',      href: 'components/alert.html' },
        { title: 'Avatar',     href: 'components/avatar.html' },
        { title: 'Badge',      href: 'components/badge.html' },
        { title: 'Breadcrumb', href: 'components/breadcrumb.html' },
        { title: 'Button',     href: 'components/button.html' },
        { title: 'Card',       href: 'components/card.html' },
        { title: 'Carousel',   href: 'components/carousel.html' },
        { title: 'Checkbox',   href: 'components/checkbox.html' },
        { title: 'Chip',       href: 'components/chip.html' },
        { title: 'Clipboard',  href: 'components/clipboard.html' },
        { title: 'Colour swatch', href: 'components/swatch.html' },
        { title: 'Dropdown',   href: 'components/dropdown.html' },
        { title: 'Form validation', href: 'components/form-validation.html' },
        { title: 'Forms',      href: 'components/forms.html' },
        { title: 'Highlight',  href: 'components/highlight.html' },
        { title: 'Image',      href: 'components/image.html' },
        { title: 'Input group', href: 'components/input-group.html' },
        { title: 'Input OTP',  href: 'components/input-otp.html' },
        { title: 'Keyboard key', href: 'components/kbd.html' },
        { title: 'List',       href: 'components/list.html' },
        { title: 'Loader',     href: 'components/loader.html' },
        { title: 'Modal',      href: 'components/modal.html' },
        { title: 'Pagination', href: 'components/pagination.html' },
        { title: 'Popover',    href: 'components/popover.html' },
        { title: 'Progress',   href: 'components/progress.html' },
        { title: 'Radio',      href: 'components/radio.html' },
        { title: 'Rating',     href: 'components/rating.html' },
        { title: 'Skeleton',   href: 'components/skeleton.html' },
        { title: 'Slider',     href: 'components/slider.html' },
        { title: 'Switch',     href: 'components/switch.html' },
        { title: 'Table',      href: 'components/table.html' },
        { title: 'Tabs',       href: 'components/tabs.html' },
        { title: 'Timeline',   href: 'components/timeline.html' },
        { title: 'Tooltip',    href: 'components/tooltip.html' },
        { title: 'Tree view',  href: 'components/tree-view.html' }
        /* ---- Further component pages go here, alphabetically. For example:
        { title: 'Date picker', href: 'components/datepicker.html' },
        { title: 'Dropzone',    href: 'components/dropzone.html' },
        ------------------------------------------------------------------- */
      ]
    },
    {
      title: 'Cork UI X',
      items: [
        { title: 'DataTable',  href: 'components/datatable.html' },
        { title: 'Drag and drop', href: 'components/dragdrop.html' },
        { title: 'Editor',     href: 'components/editor.html' },
        { title: 'File upload', href: 'components/upload.html' },
        { title: 'Searchbox',  href: 'components/searchbox.html' },
        { title: 'Select',     href: 'components/select.html' },
        { title: 'Toast',      href: 'components/toast.html' },
        { title: 'Touchspin',  href: 'components/touchspin.html' },
        { title: 'Transfer list', href: 'components/transfer.html' },
        { title: 'Wizard',     href: 'components/wizard.html' }
        /* ---- Further Cork UI X pages go here, alphabetically. The pages
           themselves still live in components/: the group is how the nav
           presents them, not where the files sit.
           ------------------------------------------------------------------- */
      ]
    },
    {
      title: '3rd Party Libraries',
      items: [
        { title: 'Calendar',   href: 'components/calendar.html' },
        { title: 'Charts',     href: 'components/charts.html' },
        { title: 'Datepicker', href: 'components/datepicker.html' },
        { title: 'Dropzone',   href: 'components/dropzone.html' },
        { title: 'Kanban',     href: 'components/kanban.html' },
        { title: 'Lightbox',   href: 'components/lightbox.html' },
        { title: 'Maps',       href: 'components/maps.html' },
        { title: 'Range slider', href: 'components/rangeslider.html' }
        /* ---- Further pages for components built on a third-party library go
           here, alphabetically. As with Cork UI X, the pages themselves still
           live in components/ and the vendored library in seadragonui/vendor/:
           the group is how the nav presents them, not where the files sit.
           ------------------------------------------------------------------- */
      ]
    },
    {
      title: 'Help Center',
      items: [
        { title: 'Attributes', href: 'help-center/attributes.html' },
        { title: 'Support',    href: 'help-center/support.html' },
        { title: 'Changelog',  href: 'help-center/changelog.html' }
      ]
    }
  ];
})(window);
