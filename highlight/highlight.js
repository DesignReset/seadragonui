/* Highlight — syntax highlighting, written for this kit
   ---------------------------------------------------------------------------
   No dependency on Prism or highlight.js. The whole thing is one scanner over
   a list of ordered rules, plus a writer that turns the result into spans.

   How it works
   ------------
   A grammar is an ordered list of rules. Each rule owns a sticky regular
   expression, so it can only ever match at the scanner's current position.
   The scanner asks each rule in turn; the first one that matches wins, its
   text becomes a token, and the position moves past it. Anything no rule
   claims is collected as plain text. Order is therefore meaning: a comment
   rule placed above a string rule wins inside a comment, and vice versa.

   A rule can hand parts of its match to another grammar. That is how one
   language sits inside another — CSS inside <style>, JavaScript inside
   <script> and inside Vue's {{ }}, PHP inside Blade's {{ }} and @php. The
   nesting is what Blade and Vue are made of, so it is a property of the
   engine rather than a special case bolted on.

   Why the writer is line-aware
   ---------------------------
   Line numbers are drawn with a CSS counter on one span per line. A block
   comment or a template literal runs across several lines, so its token has
   to be cut at each newline and its spans closed and reopened on the next
   line. The writer keeps a stack of open spans and does exactly that, which
   is why a multi-line comment stays one colour all the way down.

   The copied text stays the source text
   -------------------------------------
   Nothing is inserted into the text itself: line numbers come from
   ::before on the line spans, and pseudo-element text is not part of
   innerText. A copy button reading pre.innerText gets the original code
   back, character for character.

   Usage
   -----
     <pre><code class="language-html">&lt;p&gt;hello&lt;/p&gt;</code></pre>

     import { Highlight } from 'seadragonui';   // or 'seadragonui/highlight'
     Highlight();

     Script tag, no bundler:
     <script src="seadragonui/dist/seadragonui.global.js"></script>
     <script>SeadragonUI.Highlight();</script>

   Every pre > code in the page is highlighted. The language comes from a
   language-* / lang-* class, a data-language attribute, or is guessed from
   the code itself when neither is given.

   Options may also be set per block as data-attributes:
     data-language="css"      the language, or "auto" to guess
     data-line-numbers        draw the gutter
     data-start-line="10"     first line's number
     data-wrap                start with long lines wrapped
     data-no-highlight        leave this block alone

   API
   ---
     Highlight()                     highlight the page
     Highlight({lineNumbers: true})  …with options for every block
     Highlight.create(pre, options)  one block
     Highlight.get(pre)              its instance, or null
     Highlight.code(text, language)  highlighted HTML for a string
     Highlight.detect(text)          the language it looks like
     Highlight.languages             the grammar registry, open for additions
   =========================================================================== */
import { isBrowser, merge, emitUncancelable, onReady } from '../_base/dom.js';

var DEFAULTS = {
  /* Where to look for blocks. */
  root: null,
  /* 'auto' guesses from the code; otherwise a language or alias name. */
  language: 'auto',
  /* Draw a numbered gutter. */
  lineNumbers: false,
  /* The number the first line carries. */
  startLine: 1,
  /* Start with long lines wrapped instead of scrolling sideways. */
  wrap: false,
  /* Add a button that switches wrapping on and off. */
  wrapToggle: false,
  /* Called with the instance once a block is highlighted. */
  onDone: null
};

/* Instances by element, rather than an expando on the element. */
var byElement = new WeakMap();

function esc(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* =========================================================================
   The scanner
   ========================================================================= */

/* A rule's `parts` describe its capture groups in order. Each part is
   either {type: 'name'} for a plain token, {inside: ...} to tokenize that
   group with another grammar while keeping the type, or {lang: 'css'} to
   hand it to a whole other language. */
function resolveGrammar(ref, host) {
  if (!ref) return null;
  if (typeof ref !== 'string') return ref;
  /* '#name' is a sub-grammar belonging to the language being scanned. */
  if (ref.charAt(0) === '#') return (host && host.sub && host.sub[ref.slice(1)]) || null;
  return languageFor(ref);
}

function nodeFor(text, spec, host) {
  if (!spec) return { type: null, text: text };
  var grammar = resolveGrammar(spec.lang || spec.inside, host);
  if (grammar) return { type: spec.type || null, children: tokenize(text, grammar) };
  return { type: spec.type || null, text: text };
}

function tokenize(code, grammar) {
  var out = [];
  if (!grammar || !grammar.rules) {
    if (code) out.push({ type: null, text: code });
    return out;
  }

  var rules = grammar.rules;
  var len = code.length;
  var pos = 0;
  var plainFrom = 0;

  while (pos < len) {
    var match = null;
    var rule = null;

    for (var i = 0; i < rules.length; i++) {
      var candidate = rules[i];
      candidate.re.lastIndex = pos;
      var m = candidate.re.exec(code);
      /* The sticky flag already pins the match to `pos`; this only guards
         against a rule that was written without it. */
      if (m && m.index === pos) { match = m; rule = candidate; break; }
    }

    if (!match) { pos++; continue; }

    /* A rule that matches nothing would spin forever. */
    if (!match[0].length) { pos++; continue; }

    if (pos > plainFrom) out.push({ type: null, text: code.slice(plainFrom, pos) });
    emit(match, rule, grammar, out);

    pos += match[0].length;
    plainFrom = pos;
  }

  if (plainFrom < len) out.push({ type: null, text: code.slice(plainFrom) });
  return out;
}

function emit(match, rule, host, out) {
  if (rule.parts) {
    var children = [];
    var covered = 0;
    for (var g = 0; g < rule.parts.length; g++) {
      var text = match[g + 1];
      if (text == null || text === '') continue;
      covered += text.length;
      children.push(nodeFor(text, rule.parts[g], host));
    }
    /* If the groups do not account for the whole match something in the
       pattern has drifted; colour the lot rather than drop characters. */
    if (covered !== match[0].length) {
      out.push({ type: rule.type || null, text: match[0] });
      return;
    }
    out.push({ type: rule.type || null, children: children });
    return;
  }

  if (rule.inside) {
    var grammar = resolveGrammar(rule.inside, host);
    out.push({ type: rule.type || null, children: tokenize(match[0], grammar) });
    return;
  }

  out.push({ type: rule.type || null, text: match[0] });
}

/* =========================================================================
   The writer
   ========================================================================= */

/* `lines` wraps every line in its own span so a CSS counter can number it.
   The newline stays inside the span it ends, and the spans stay inline.
   That matters more than it looks: with display:block line spans instead,
   an empty span contributes no line break at all, so every blank line
   would vanish from innerText and from anything copied out of the block. */
function toHtml(tokens, lines) {
  var buf = [];
  var open = [];
  var lineIsOpen = false;

  function openLine() {
    if (!lines || lineIsOpen) return;
    buf.push('<span class="hl-line">');
    lineIsOpen = true;
  }
  function closeLine() {
    if (!lines || !lineIsOpen) return;
    buf.push('</span>');
    lineIsOpen = false;
  }
  /* The newline belongs to the line it ends, so it is written before the
     spans close. Any token open across the break is closed and reopened,
     which is what keeps a block comment one colour all the way down. */
  function breakLine() {
    var k;
    buf.push('\n');
    for (k = open.length - 1; k >= 0; k--) buf.push('</span>');
    closeLine();
    openLine();
    for (k = 0; k < open.length; k++) buf.push('<span class="hl-' + open[k] + '">');
  }

  function write(text) {
    var parts = text.split('\n');
    for (var i = 0; i < parts.length; i++) {
      if (i > 0) {
        if (lines) breakLine();
        else buf.push('\n');
      }
      if (parts[i]) buf.push(esc(parts[i]));
    }
  }

  function walk(list) {
    for (var i = 0; i < list.length; i++) {
      var token = list[i];
      if (token.type) {
        buf.push('<span class="hl-' + token.type + '">');
        open.push(token.type);
      }
      if (token.children) walk(token.children);
      else write(token.text);
      if (token.type) {
        open.pop();
        buf.push('</span>');
      }
    }
  }

  openLine();
  walk(tokens);
  closeLine();
  return buf.join('');
}

/* =========================================================================
   Grammars

   Token type names are shared across languages on purpose: 'string' is the
   same colour whether it came from CSS, PHP or a shell command, so the
   theme stays one small set of variables.
   ========================================================================= */

var languages = {};
var aliases = {};

function register(name, grammar, alsoKnownAs) {
  languages[name] = grammar;
  aliases[name] = name;
  for (var i = 0; alsoKnownAs && i < alsoKnownAs.length; i++) aliases[alsoKnownAs[i]] = name;
  return grammar;
}

function languageFor(name) {
  if (!name) return null;
  return languages[aliases[String(name).toLowerCase()]] || null;
}

/* Build a grammar from another one, with rules placed in front and extra
   sub-grammars merged in. Blade and Vue are both markup with additions. */
function extend(base, frontRules, extraSub) {
  var sub = {}, k;
  for (k in base.sub) if (Object.prototype.hasOwnProperty.call(base.sub, k)) sub[k] = base.sub[k];
  for (k in extraSub) if (Object.prototype.hasOwnProperty.call(extraSub, k)) sub[k] = extraSub[k];
  return { rules: (frontRules || []).concat(base.rules), sub: sub };
}

/* ---- CSS -------------------------------------------------------------- */

var css = register('css', {
  rules: [
    { type: 'comment', re: /\/\*[\s\S]*?\*\//y },
    { type: 'string', re: /"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'/y },

    /* A property is an identifier followed by a colon, but so is the `a` in
       `a:hover`. Three things tell them apart, and all three are required:
       what comes before (a declaration starts after `{`, after `;`, inside
       `(`, or on a fresh line), a space after the colon, which declarations
       have and pseudo-classes do not, and a `;`, `}` or `)` reachable
       before the next `{`, which is what makes it a declaration and not a
       selector. Matching the lead-in as part of the rule keeps the two
       apart without needing a lookbehind. */
    { re: /([{;(]\s*|^[ \t]*)([-a-zA-Z_][\w-]*)(\s*:)(?=[ \t][^{};]*[;})])/my,
      parts: [{ inside: 'css' }, { type: 'property' }, { type: 'punctuation' }] },

    { type: 'keyword', re: /@[\w-]+/y },
    { type: 'important', re: /!\s*important\b/iy },
    /* Custom properties are declarations and references both. */
    { type: 'variable', re: /--[\w-]+/y },
    { type: 'function', re: /[\w-]+(?=\()/y },
    { type: 'number', re: /#[\da-fA-F]{3,8}\b|\b\d*\.?\d+(?:e[+-]?\d+)?(?:%|[a-z]{1,4})?\b/iy },
    { type: 'selector', re: /\.[-\w]+|#[-\w]+|::?[-\w]+(?:\([^)]*\))?/y },
    { type: 'attribute', re: /\[[^\]]*\]/y },
    { type: 'operator', re: /[>~+*\/=]/y },
    { type: 'punctuation', re: /[{}()\[\];:,]/y }
  ]
}, ['scss', 'less', 'postcss']);

/* ---- JavaScript ------------------------------------------------------- */

var js = register('javascript', {
  rules: [
    { type: 'comment', re: /\/\/[^\n]*|\/\*[\s\S]*?\*\//y },

    /* A template literal holds expressions that are themselves JavaScript. */
    { type: 'string', re: /`(?:\\[\s\S]|\$\{(?:[^{}]|\{[^{}]*\})*\}|[^\\`])*`/y,
      inside: '#template' },

    { type: 'string', re: /'(?:\\[\s\S]|[^'\\\n])*'|"(?:\\[\s\S]|[^"\\\n])*"/y },

    /* `/` is division far more often than it is a regular expression. The
       difference is what sits before it: an operator or an opening bracket
       means a literal, a value means division. */
    { re: /([=(,:\[!&|?{};+\-*%^~]\s*|^\s*|\breturn\s+|\btypeof\s+)(\/(?![*\/])(?:\\[\s\S]|\[(?:\\[\s\S]|[^\]\\\n])*\]|[^\/\\\n])+\/[dgimsuvy]*)/my,
      parts: [{ inside: 'javascript' }, { type: 'regex' }] },

    { type: 'boolean', re: /\b(?:true|false|null|undefined|NaN|Infinity)\b/y },
    { type: 'keyword', re: /\b(?:var|let|const|function|return|if|else|for|while|do|switch|case|default|break|continue|new|delete|typeof|instanceof|in|of|this|void|yield|await|async|class|extends|super|static|get|set|import|export|from|as|try|catch|finally|throw|debugger|with)\b/y },

    /* A number must not swallow the tail of an identifier such as `el2`. */
    { type: 'number', re: /\b0[xX][\da-fA-F_]+n?\b|\b0[bB][01_]+n?\b|\b0[oO][0-7_]+n?\b|\b\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?n?\b/y },

    /* `.then` and `.length` read better as properties than as bare words. */
    { re: /(\.)(\s*)([A-Za-z_$][\w$]*)(\s*\()/y,
      parts: [{ type: 'punctuation' }, { type: null }, { type: 'function' }, { type: 'punctuation' }] },
    { re: /(\.)([A-Za-z_$][\w$]*)/y,
      parts: [{ type: 'punctuation' }, { type: 'property' }] },

    { type: 'function', re: /\b[A-Za-z_$][\w$]*(?=\s*\()/y },
    { type: 'class', re: /\b[A-Z][\w$]*\b/y },
    { type: 'operator', re: /=>|\.{3}|\?\?=?|\?\.|&&=?|\|\|=?|[=!<>]==?|[-+*\/%&|^]=|<<=?|>>>?=?|\+\+|--|[-+*\/%=<>!&|^~?:]/y },
    { type: 'punctuation', re: /[{}()\[\];,.]/y }
  ],
  sub: {
    /* Inside a template literal only the ${…} holes are code. */
    template: {
      rules: [
        { re: /(\$\{)((?:[^{}]|\{[^{}]*\})*)(\})/y,
          parts: [{ type: 'operator' }, { lang: 'javascript' }, { type: 'operator' }] }
      ]
    }
  }
}, ['js', 'jsx', 'mjs', 'node', 'typescript', 'ts']);

/* ---- JSON ------------------------------------------------------------- */

register('json', {
  rules: [
    /* A quoted name followed by a colon is a key, not a value. */
    { re: /("(?:\\[\s\S]|[^"\\])*")(\s*)(:)/y,
      parts: [{ type: 'property' }, { type: null }, { type: 'punctuation' }] },
    { type: 'string', re: /"(?:\\[\s\S]|[^"\\])*"/y },
    { type: 'boolean', re: /\b(?:true|false|null)\b/y },
    { type: 'number', re: /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/y },
    { type: 'punctuation', re: /[{}\[\],:]/y },
    /* JSON has no comments, but config samples written as JSONC do. */
    { type: 'comment', re: /\/\/[^\n]*|\/\*[\s\S]*?\*\//y }
  ]
}, ['jsonc', 'json5']);

/* ---- Shell ------------------------------------------------------------ */

register('shell', {
  rules: [
    { type: 'comment', re: /#[^\n]*/y },

    /* A copied-in prompt is punctuation; the command still follows it. */
    { re: /(^[ \t]*)([$>#])([ \t]+)([\w.\/-]+)/my,
      parts: [{ type: null }, { type: 'punctuation' }, { type: null }, { type: 'function' }] },

    { type: 'string', re: /"(?:\\[\s\S]|[^"\\])*"|'[^']*'/y },
    { type: 'variable', re: /\$\{[^}]*\}|\$[\w@*#?!$-]+/y },

    /* The first word of a line, or of a pipeline stage, is the command. */
    { re: /(^[ \t]*|\|\|?\s*|&&\s*|;\s*)([\w.\/-]+)/my,
      parts: [{ inside: 'shell' }, { type: 'function' }] },

    { type: 'attribute', re: /(?:^|(?<=\s))--?[\w][\w-]*/my },
    { type: 'operator', re: /\|\||&&|>>|<<|[|&<>]/y },
    { type: 'punctuation', re: /[{}()\[\];]/y }
  ]
}, ['sh', 'bash', 'zsh', 'console', 'terminal', 'shell-session']);

/* ---- PHP -------------------------------------------------------------- */

/* This grammar is PHP source. Markup around a <?php … ?> island belongs to
   whatever hosts it — in this kit that is the Blade grammar below. */
var php = register('php', {
  rules: [
    { type: 'keyword', re: /<\?php\b|<\?=|\?>/y },
    { type: 'comment', re: /\/\/[^\n]*|#(?!\[)[^\n]*|\/\*[\s\S]*?\*\//y },
    /* Attributes look like comments and must be claimed first. */
    { type: 'attribute', re: /#\[[^\]]*\]/y },

    { type: 'string', re: /<<<'(\w+)'[\s\S]*?^\s*\1\b/my },
    { type: 'string', re: /<<<"?(\w+)"?[\s\S]*?^\s*\1\b/my, inside: '#interpolation' },
    { type: 'string', re: /'(?:\\[\s\S]|[^'\\])*'/y },
    { type: 'string', re: /"(?:\\[\s\S]|[^"\\])*"/y, inside: '#interpolation' },

    { type: 'variable', re: /\$\w+/y },
    { type: 'boolean', re: /\b(?:true|false|null|TRUE|FALSE|NULL)\b/iy },
    { type: 'keyword', re: /\b(?:abstract|and|array|as|break|callable|case|catch|class|clone|const|continue|declare|default|do|echo|else|elseif|empty|enddeclare|endfor|endforeach|endif|endswitch|endwhile|enum|extends|final|finally|fn|for|foreach|function|global|goto|if|implements|include|include_once|instanceof|insteadof|interface|isset|list|match|namespace|new|or|print|private|protected|public|readonly|require|require_once|return|static|switch|throw|trait|try|unset|use|var|while|xor|yield)\b/y },
    { type: 'number', re: /\b0[xX][\da-fA-F_]+\b|\b0[bB][01_]+\b|\b\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?\b/y },

    /* `->method(` and `Class::method(` are the shapes worth marking. */
    { re: /(->|\?->|::)(\s*)(\w+)(\s*\()/y,
      parts: [{ type: 'operator' }, { type: null }, { type: 'function' }, { type: 'punctuation' }] },
    { re: /(->|\?->|::)(\s*)(\$?\w+)/y,
      parts: [{ type: 'operator' }, { type: null }, { type: 'property' }] },

    { type: 'function', re: /\b\w+(?=\s*\()/y },
    { type: 'class', re: /\b[A-Z]\w*\b/y },
    { type: 'operator', re: /=>|\?\?=?|<=>|===?|!==?|[-+*\/%.]=|&&|\|\||[-+*\/%.=<>!&|^~?:@]/y },
    { type: 'punctuation', re: /[{}()\[\];,\\]/y }
  ],
  sub: {
    /* Inside a double-quoted string only the variables stand out. */
    interpolation: {
      rules: [
        { type: 'variable', re: /\{\$[^}]*\}|\$\{[^}]*\}|\$\w+(?:->\w+|\[[^\]]*\])*/y }
      ]
    }
  }
}, ['php8', 'php7']);

/* ---- Markup (HTML) ---------------------------------------------------- */

/* The pieces of a tag live in their own grammar so Blade and Vue can swap
   in a richer version for their directives without touching the rest. */
var tagInsides = {
  rules: [
    { re: /(<\/?)([A-Za-z][-\w:.]*)/y,
      parts: [{ type: 'punctuation' }, { type: 'tag' }] },
    { type: 'punctuation', re: /\/?>/y },

    /* style="…" and on*="…" really are CSS and JavaScript. */
    { re: /(style)(\s*=\s*)(")([^"]*)(")/iy,
      parts: [{ type: 'attribute' }, { type: 'operator' }, { type: 'punctuation' },
              { lang: 'css' }, { type: 'punctuation' }] },
    { re: /(on[a-z]+)(\s*=\s*)(")([^"]*)(")/iy,
      parts: [{ type: 'attribute' }, { type: 'operator' }, { type: 'punctuation' },
              { lang: 'javascript' }, { type: 'punctuation' }] },

    { re: /([-\w:.]+)(\s*=\s*)("[^"]*"|'[^']*'|[^\s"'=<>`]+)/y,
      parts: [{ type: 'attribute' }, { type: 'operator' }, { type: 'string' }] },
    { type: 'attribute', re: /[-\w:.]+/y }
  ]
};

var markup = register('html', {
  rules: [
    { type: 'comment', re: /<!--[\s\S]*?-->/y },
    { type: 'doctype', re: /<!DOCTYPE[^>]*>/iy },
    { type: 'comment', re: /<!\[CDATA\[[\s\S]*?\]\]>/y },

    { re: /(<script\b[^>]*>)([\s\S]*?)(<\/script\s*>)/iy,
      parts: [{ type: 'tag', inside: '#tag' }, { lang: 'javascript' }, { type: 'tag', inside: '#tag' }] },
    { re: /(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/iy,
      parts: [{ type: 'tag', inside: '#tag' }, { lang: 'css' }, { type: 'tag', inside: '#tag' }] },

    { type: 'tag', re: /<\/?[A-Za-z][-\w:.]*(?:\s(?:"[^"]*"|'[^']*'|[^>"'])*)?\/?>/y, inside: '#tag' },
    { type: 'entity', re: /&[\w#]+;/y }
  ],
  sub: { tag: tagInsides }
}, ['markup', 'xml', 'svg', 'xhtml', 'htm']);

/* ---- Blade ------------------------------------------------------------ */

/* Blade is markup with four additions: its own comment, two kinds of echo,
   and the @directives. Everything inside those is PHP. */
var BLADE_DIRECTIVES = 'if|elseif|else|endif|unless|endunless|isset|endisset|empty|endempty|' +
  'foreach|endforeach|forelse|endforelse|for|endfor|while|endwhile|' +
  'switch|case|break|continue|default|endswitch|' +
  'auth|endauth|guest|endguest|can|endcan|cannot|endcannot|canany|endcanany|' +
  'env|endenv|production|endproduction|hasSection|sectionMissing|' +
  'extends|section|endsection|yield|parent|show|stop|overwrite|append|' +
  'include|includeIf|includeWhen|includeUnless|includeFirst|each|' +
  'push|endpush|pushOnce|endPushOnce|prepend|endprepend|stack|' +
  'once|endonce|verbatim|endverbatim|fragment|endfragment|' +
  'component|endcomponent|slot|endslot|props|aware|' +
  'csrf|method|error|enderror|json|class|style|checked|selected|disabled|required|' +
  'lang|choice|inject|use|livewire|vite|viteReactRefresh|' +
  'php|endphp|dd|dump|session|endsession';

/* On a Blade component tag, `:name="$item->name"` binds a PHP expression
   while plain `name="x"` is a literal string, so the two are told apart. */
var bladeTag = {
  rules: [
    { re: /(<\/?)([A-Za-z][-\w:.]*)/y,
      parts: [{ type: 'punctuation' }, { type: 'tag' }] },
    { type: 'punctuation', re: /\/?>/y },
    { re: /(:[-\w:.]+)(\s*=\s*)(")([^"]*)(")/y,
      parts: [{ type: 'directive' }, { type: 'operator' }, { type: 'punctuation' },
              { lang: 'php' }, { type: 'punctuation' }] },
    { re: /(style)(\s*=\s*)(")([^"]*)(")/iy,
      parts: [{ type: 'attribute' }, { type: 'operator' }, { type: 'punctuation' },
              { lang: 'css' }, { type: 'punctuation' }] },
    { re: /([-\w:.]+)(\s*=\s*)("[^"]*"|'[^']*'|[^\s"'=<>`]+)/y,
      parts: [{ type: 'attribute' }, { type: 'operator' }, { type: 'string' }] },
    { type: 'attribute', re: /[-\w:.]+/y }
  ]
};

register('blade', extend(markup, [
  { type: 'comment', re: /\{\{--[\s\S]*?--\}\}/y },

  /* @verbatim hands its contents back to plain markup. */
  { re: /(@verbatim\b)([\s\S]*?)(@endverbatim\b)/y,
    parts: [{ type: 'keyword' }, { lang: 'html' }, { type: 'keyword' }] },

  { re: /(@php\b)([\s\S]*?)(@endphp\b)/y,
    parts: [{ type: 'keyword' }, { lang: 'php' }, { type: 'keyword' }] },

  { re: /(\{!!)([\s\S]*?)(!!\})/y,
    parts: [{ type: 'keyword' }, { lang: 'php' }, { type: 'keyword' }] },
  { re: /(\{\{)([\s\S]*?)(\}\})/y,
    parts: [{ type: 'keyword' }, { lang: 'php' }, { type: 'keyword' }] },

  /* Only the real directive names are matched, so an email address in the
     page body keeps its @ to itself. */
  { re: new RegExp('(@(?:' + BLADE_DIRECTIVES + ')\\b)((?:\\s*\\((?:[^()]|\\([^()]*\\))*\\))?)', 'y'),
    parts: [{ type: 'keyword' }, { lang: 'php' }] },
  /* `@@` is Blade's escape for a literal @. */
  { type: 'keyword', re: /@@[a-zA-Z]\w*/y },

  /* A custom directive is not in the list above, but it is written at the
     start of a line — which is also what keeps an email address in the
     page text from being mistaken for one. Because this rule starts on
     the indentation rather than on the @, it would otherwise claim an
     indented @php or @verbatim before the two rules above could pair it
     with its closing directive; the lookahead leaves those to them. */
  { re: /(^[ \t]*)(@(?!php\b|endphp\b|verbatim\b|endverbatim\b)[a-zA-Z]\w*)((?:\s*\((?:[^()]|\([^()]*\))*\))?)/my,
    parts: [{ type: null }, { type: 'keyword' }, { lang: 'php' }] }
], { tag: bladeTag }), ['blade.php', 'laravel-blade', 'php-blade']);

/* ---- Vue -------------------------------------------------------------- */

/* A single-file component is markup already: <template>, <script> and
   <style> are ordinary tags, and markup hands the last two to JavaScript
   and CSS on its own. What Vue adds is {{ }} and the directive attributes,
   whose values are JavaScript expressions. */
var vueTag = {
  rules: [
    { re: /(<\/?)([A-Za-z][-\w:.]*)/y,
      parts: [{ type: 'punctuation' }, { type: 'tag' }] },
    { type: 'punctuation', re: /\/?>/y },

    /* v-on:click.prevent="…", :title="…", @click="…", #header="…"
       The value is a JavaScript expression, so it is tokenized as one
       rather than painted over as a string. */
    { re: /((?:v-[\w-]+|[:@#])(?:\[[^\]]*\]|[-\w:.]*))(\s*=\s*)(")([^"]*)(")/y,
      parts: [{ type: 'directive' }, { type: 'operator' }, { type: 'punctuation' },
              { lang: 'javascript' }, { type: 'punctuation' }] },
    { re: /((?:v-[\w-]+|[:@#])(?:\[[^\]]*\]|[-\w:.]*))(\s*=\s*)(')([^']*)(')/y,
      parts: [{ type: 'directive' }, { type: 'operator' }, { type: 'punctuation' },
              { lang: 'javascript' }, { type: 'punctuation' }] },
    { type: 'directive', re: /v-[\w-]+/y },

    { re: /(style)(\s*=\s*)(")([^"]*)(")/iy,
      parts: [{ type: 'attribute' }, { type: 'operator' }, { type: 'punctuation' },
              { lang: 'css' }, { type: 'punctuation' }] },
    { re: /([-\w:.]+)(\s*=\s*)("[^"]*"|'[^']*'|[^\s"'=<>`]+)/y,
      parts: [{ type: 'attribute' }, { type: 'operator' }, { type: 'string' }] },
    { type: 'attribute', re: /[-\w:.]+/y }
  ]
};

register('vue', extend(markup, [
  { re: /(\{\{)([\s\S]*?)(\}\})/y,
    parts: [{ type: 'keyword' }, { lang: 'javascript' }, { type: 'keyword' }] }
], { tag: vueTag }), ['sfc', 'vue-html']);

/* Plain text: registered so `language-plain` is a deliberate choice rather
   than a failed lookup. */
register('plain', { rules: [] }, ['text', 'txt', 'none', 'nohighlight']);

/* =========================================================================
   Guessing the language

   Only used when a block says nothing about itself. Each test scores the
   evidence it finds; the highest score wins, and a tie falls back to plain.
   ========================================================================= */

function detect(code) {
  var text = String(code || '');
  if (!text.trim()) return 'plain';

  var score = { html: 0, css: 0, javascript: 0, json: 0, shell: 0, php: 0, blade: 0, vue: 0 };
  function add(lang, n) { score[lang] += n; }
  function has(re, lang, n) { if (re.test(text)) add(lang, n); }

  /* Markup */
  has(/<\/[a-z][\w-]*>/i, 'html', 3);
  has(/<[a-z][\w-]*(?:\s[^<>]*)?\/?>/i, 'html', 3);
  has(/<!DOCTYPE/i, 'html', 4);

  /* Vue and Blade are markup with a tell, so they build on that score. */
  if (score.html || /\{\{/.test(text)) {
    if (/\sv-(?:if|for|else|show|model|bind|on|html|text|slot)\b/.test(text)) add('vue', score.html + 6);
    if (/\s[:@][\w-]+\s*=\s*"/.test(text)) add('vue', score.html + 4);
    if (/<template[\s>]/i.test(text) && /<script[\s>]/i.test(text)) add('vue', score.html + 5);
  }
  if (/@(?:extends|section|endsection|yield|foreach|endforeach|if|endif|include|csrf|props|livewire)\b/.test(text)) {
    add('blade', score.html + 6);
  }
  has(/\{\{--[\s\S]*?--\}\}/, 'blade', 8);
  has(/\{!!/, 'blade', 6);

  /* PHP */
  has(/<\?php|<\?=/, 'php', 8);
  has(/\$this->|::class\b|\bfunction\s+\w+\s*\([^)]*\)\s*:\s*\w/, 'php', 4);
  has(/\$\w+\s*=/, 'php', 2);
  has(/\b(?:public|private|protected)\s+function\b/, 'php', 5);
  has(/\bnamespace\s+[\w\\]+;/, 'php', 5);

  /* JSON before JavaScript: a quoted key is the giveaway. */
  if (/^\s*[{\[]/.test(text) && /^\s*[}\]]\s*$/m.test(text)) {
    if (/"[^"]+"\s*:/.test(text) && !/\b(?:function|=>|var |let |const )\b/.test(text)) add('json', 8);
  }

  /* CSS */
  has(/[.#&a-z][^{};]*\{[^{}]*[-a-z]+\s*:\s*[^;{}]+;/i, 'css', 6);
  has(/@(?:media|import|layer|theme|keyframes|supports|custom-variant|apply)\b/, 'css', 5);
  has(/--[\w-]+\s*:/, 'css', 3);

  /* JavaScript */
  has(/\b(?:function|=>|var |let |const )\b/, 'javascript', 4);
  has(/\b(?:document|window|querySelector|addEventListener|console)\b/, 'javascript', 4);
  has(/^\s*(?:import|export)\s/m, 'javascript', 3);
  /* A one-line call such as `Accordion({ single: true });` carries none of
     the keywords above, so the shape of the statement has to speak for it. */
  has(/\w\s*\([^)]*\)\s*;/, 'javascript', 3);
  has(/\b[A-Z][A-Za-z0-9]*\s*\(/, 'javascript', 2);
  has(/\{\s*\w+\s*:\s*(?:true|false|\d|'|")/, 'javascript', 2);

  /* Shell */
  has(/^\s*(?:npm|npx|pnpm|yarn|bun|git|cd|ls|mkdir|rm|cp|mv|curl|wget|python|php|composer|docker|sudo|echo|export)\b/m, 'shell', 6);
  has(/^\s*[$>]\s+\S/m, 'shell', 5);

  /* A markup score only stands if nothing built on top of it did better. */
  var best = 'plain', bestScore = 2;
  for (var lang in score) {
    if (!Object.prototype.hasOwnProperty.call(score, lang)) continue;
    if (score[lang] > bestScore) { bestScore = score[lang]; best = lang; }
  }
  return best;
}

/* =========================================================================
   Highlighting a string
   ========================================================================= */

function highlightCode(text, language, lineNumbers) {
  var name = (!language || language === 'auto') ? detect(text) : language;
  var grammar = languageFor(name);
  var source = String(text);
  if (!grammar) return { language: 'plain', html: toHtml([{ type: null, text: source }], !!lineNumbers) };
  return { language: aliases[String(name).toLowerCase()] || name, html: toHtml(tokenize(source, grammar), !!lineNumbers) };
}

/* =========================================================================
   The block instance
   ========================================================================= */

function readOptions(pre, code, options) {
  var o = merge(options, {});
  var hinted = null;

  /* language-x / lang-x on either element, the way the rest of the world
     writes it. */
  var classes = (code.className + ' ' + pre.className).split(/\s+/);
  for (var i = 0; i < classes.length; i++) {
    var m = /^(?:language|lang)-([\w.+-]+)$/.exec(classes[i]);
    if (m) { hinted = m[1]; break; }
  }
  if (pre.hasAttribute('data-language')) hinted = pre.getAttribute('data-language');
  if (code.hasAttribute('data-language')) hinted = code.getAttribute('data-language');
  if (hinted) o.language = hinted;

  if (pre.hasAttribute('data-line-numbers')) o.lineNumbers = pre.getAttribute('data-line-numbers') !== 'false';
  if (pre.hasAttribute('data-start-line')) o.startLine = parseInt(pre.getAttribute('data-start-line'), 10) || 1;
  if (pre.hasAttribute('data-wrap')) o.wrap = pre.getAttribute('data-wrap') !== 'false';
  if (pre.hasAttribute('data-wrap-toggle')) o.wrapToggle = pre.getAttribute('data-wrap-toggle') !== 'false';
  return o;
}

function create(pre, options) {
  if (!isBrowser || !pre) return null;
  if (byElement.has(pre)) return byElement.get(pre);

  /* The element passed in carries the classes and the gutter; the code
     itself may sit in a <code> child, which is the usual shape. */
  var host = pre;
  var code = host.querySelector('code') || host;

  var o = readOptions(host, code, merge(DEFAULTS, options));

  var api = {
    el: host,
    code: code,
    options: o,
    /* The text exactly as it was, so re-rendering never compounds. */
    source: code.textContent,
    language: null,

    render: function () {
      var result = highlightCode(api.source, api.options.language, api.options.lineNumbers);
      api.language = result.language;
      code.innerHTML = result.html;
      host.classList.add('hl');
      host.classList.toggle('hl--numbers', !!api.options.lineNumbers);
      host.classList.toggle('hl--wrap', !!api.options.wrap);
      host.setAttribute('data-hl-language', result.language);
      if (api.options.lineNumbers && api.options.startLine !== 1) {
        host.style.counterReset = 'hl-line ' + (api.options.startLine - 1);
      }
      return api;
    },

    setLanguage: function (name) {
      api.options.language = name;
      return api.render();
    },

    setWrap: function (on) {
      api.options.wrap = !!on;
      host.classList.toggle('hl--wrap', api.options.wrap);
      emitUncancelable(host, 'highlight:wrap', { highlight: api, wrap: api.options.wrap });
      return api;
    },

    toggleWrap: function () { return api.setWrap(!api.options.wrap); },

    setLineNumbers: function (on) {
      api.options.lineNumbers = !!on;
      return api.render();
    },

    destroy: function () {
      code.textContent = api.source;
      host.classList.remove('hl', 'hl--numbers', 'hl--wrap');
      host.removeAttribute('data-hl-language');
      host.style.counterReset = '';
      if (api.toggleButton && api.toggleButton.parentNode) {
        api.toggleButton.parentNode.removeChild(api.toggleButton);
      }
      if (byElement.delete(host)) unwatch();
    }
  };

  byElement.set(host, api);
  watch();
  api.render();

  if (o.wrapToggle) addWrapButton(api);

  emitUncancelable(host, 'highlight:done', { highlight: api, language: api.language });
  if (typeof o.onDone === 'function') o.onDone(api);
  return api;
}

function addWrapButton(api) {
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'hl-wrap-btn';
  /* Deliberately no data-hl-wrap here. That attribute is for buttons an
     author places themselves, and the delegated handler below answers it;
     a button carrying both it and the listener added here would toggle
     twice on one click and appear to do nothing. */
  btn.setAttribute('aria-pressed', api.options.wrap ? 'true' : 'false');
  btn.textContent = 'Wrap';
  btn.addEventListener('click', function () {
    api.toggleWrap();
    btn.setAttribute('aria-pressed', api.options.wrap ? 'true' : 'false');
  });
  api.el.parentNode.insertBefore(btn, api.el);
  api.toggleButton = btn;
}

/* =========================================================================
   The page factory
   ========================================================================= */

function Highlight(options) {
  var o = merge(DEFAULTS, options);
  var found = [];

  function init() {
    var root = o.root || document;
    var blocks = root.querySelectorAll('pre > code, [data-highlight]');
    for (var i = 0; i < blocks.length; i++) {
      var node = blocks[i];
      var pre = node.tagName === 'CODE' ? node.parentNode : node;
      if (pre.hasAttribute('data-no-highlight') || node.hasAttribute('data-no-highlight')) continue;
      if (byElement.has(pre)) { found.push(byElement.get(pre)); continue; }
      var made = create(pre, o);
      if (made) found.push(made);
    }
  }

  onReady(init);
  return found;
}

/* A button anywhere on the page can drive a block:
     <button data-hl-wrap="#install">Wrap</button>
   with no argument it drives the block it sits beside.

   One listener for the page. It has nothing to do until a block has been
   highlighted, so it goes on with the first one and comes off when the last
   is destroyed. */
var blocksLive = 0;

function watch() {
  if (blocksLive++ === 0) document.addEventListener('click', onDocumentClick);
}

function unwatch() {
  if (--blocksLive === 0) document.removeEventListener('click', onDocumentClick);
}

function onDocumentClick(event) {
  var btn = event.target.closest ? event.target.closest('[data-hl-wrap]') : null;
  if (!btn) return;
  var selector = btn.getAttribute('data-hl-wrap');
  var pre = null;
  if (selector) {
    var target = document.querySelector(selector);
    if (target) pre = target.matches('pre') ? target : target.querySelector('pre');
  } else {
    var box = btn.parentNode;
    while (box && !pre) { pre = box.querySelector && box.querySelector('pre'); box = box.parentNode; }
  }
  var inst = pre && byElement.get(pre);
  if (!inst) return;
  inst.toggleWrap();
  btn.setAttribute('aria-pressed', inst.options.wrap ? 'true' : 'false');
}

function get(el) {
  if (!el) return null;
  if (byElement.has(el)) return byElement.get(el);
  var box = el.closest ? el.closest('pre, [data-highlight]') : null;
  return (box && byElement.get(box)) || null;
}

Highlight.create = create;
Highlight.get = get;
Highlight.code = function (text, language, lineNumbers) {
  return highlightCode(text, language, lineNumbers).html;
};
Highlight.detect = detect;
Highlight.languages = languages;
Highlight.aliases = aliases;
Highlight.register = register;
Highlight.extend = extend;
Highlight.defaults = DEFAULTS;

export { Highlight, create, get };
export default Highlight;
