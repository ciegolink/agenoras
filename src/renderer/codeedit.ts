// A small code editor for HTML: a textarea over a coloured copy of its text (no library).
// The textarea keeps typing, selection and undo; the layer behind it only shows the colours.
// Line numbers, auto-indent, Tab/Shift+Tab for several lines, closing tags added after ">".

const hlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const span = (cls: string, s: string) => (s ? `<span class="${cls}">${hlEsc(s)}</span>` : '');

// text between tags: entities and {{placeholders}} stand out
function hlText(s: string): string {
  let out = '';
  let last = 0;
  for (const m of s.matchAll(/&#?\w+;|\{\{[^{}\n]*\}\}/g)) {
    out += hlEsc(s.slice(last, m.index)) + span(m[0].startsWith('&') ? 'c-ent' : 'c-ph', m[0]);
    last = m.index! + m[0].length;
  }
  return out + hlEsc(s.slice(last));
}

// CSS inside <style> and style="…"
function hlCss(s: string): string {
  const re = /(\/\*[\s\S]*?(?:\*\/|$))|("[^"\n]*"?|'[^'\n]*'?)|(@[\w-]+)|([\w-]+)(?=\s*:[^{};]*(?:;|\}|$))|(#[0-9a-fA-F]{3,8}\b|-?\d*\.?\d+(?:px|em|rem|%|pt|vh|vw|s|ms)?\b)/g;
  let out = '';
  let last = 0;
  for (const m of s.matchAll(re)) {
    out += hlEsc(s.slice(last, m.index));
    out += m[1] ? span('c-com', m[1]) : m[2] ? span('c-str', m[2]) : m[3] ? span('c-kw', m[3]) : m[4] ? span('c-prop', m[4]) : span('c-num', m[5]);
    last = m.index! + m[0].length;
  }
  return out + hlEsc(s.slice(last));
}

function hlAttrs(s: string): string {
  const re = /([^\s"'>\/=]+)(?:(\s*=\s*)("[^"]*"?|'[^']*'?|[^\s"'>]+))?/g;
  let out = '';
  let last = 0;
  for (const m of s.matchAll(re)) {
    out += hlEsc(s.slice(last, m.index)) + span('c-attr', m[1]);
    if (m[2]) {
      const v = m[3] ?? '';
      // style="…": the CSS inside gets its colours too
      const q = /^["']/.test(v) ? v[0] : '';
      out += hlEsc(m[2]) + (m[1].toLowerCase() === 'style' && q ? `<span class="c-str">${hlEsc(q)}</span>${hlCss(v.slice(1, v.endsWith(q) && v.length > 1 ? -1 : undefined))}${v.length > 1 && v.endsWith(q) ? `<span class="c-str">${hlEsc(q)}</span>` : ''}` : span('c-str', v));
    }
    last = m.index! + m[0].length;
  }
  return out + hlEsc(s.slice(last));
}

function highlightHtml(src: string): string {
  const re = /(<!--[\s\S]*?(?:-->|$))|(<!doctype[^>]*>?)|(<\/?)([a-zA-Z][\w:-]*)([^<>]*?)(\/?>|$)/gi;
  let out = '';
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    out += hlText(src.slice(last, m.index));
    if (m[1]) out += span('c-com', m[1]);
    else if (m[2]) out += span('c-doc', m[2]);
    else {
      out += span('c-punct', m[3]) + span('c-tag', m[4]) + hlAttrs(m[5]) + span('c-punct', m[6]);
      // <style> and <script>: their content is not HTML
      const tag = m[4].toLowerCase();
      if (m[3] === '<' && (tag === 'style' || tag === 'script')) {
        const end = src.toLowerCase().indexOf(`</${tag}`, re.lastIndex);
        const stop = end === -1 ? src.length : end;
        const inner = src.slice(re.lastIndex, stop);
        out += tag === 'style' ? hlCss(inner) : hlEsc(inner);
        re.lastIndex = stop;
      }
    }
    last = re.lastIndex;
    if (m[0] === '') re.lastIndex++; // never stand still
  }
  return out + hlText(src.slice(last));
}

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

interface CodeEditor {
  refresh(): void; // after the text was set from outside
}

function setupCodeEditor(ta: HTMLTextAreaElement, layer: HTMLElement, gutter: HTMLElement, onChange: () => void): CodeEditor {
  const IND = '  ';
  let frame = 0;
  let lines = 0;
  const paint = () => {
    frame = 0;
    // a trailing line break needs something after it, or the layer ends one line short
    layer.innerHTML = highlightHtml(ta.value) + '\n ';
    const n = ta.value.split('\n').length;
    if (n !== lines) {
      lines = n;
      gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
    }
    sync();
  };
  const sync = () => {
    layer.scrollTop = ta.scrollTop;
    layer.scrollLeft = ta.scrollLeft;
    gutter.scrollTop = ta.scrollTop;
  };
  // big documents (a long newsletter) are coloured a moment later, so typing stays smooth
  let slow: number | undefined;
  const schedule = () => {
    if (ta.value.length > 60000) {
      clearTimeout(slow);
      slow = window.setTimeout(paint, 150);
    } else if (!frame) frame = requestAnimationFrame(paint);
  };
  // through the editing commands, so Ctrl+Z undoes it
  const insert = (text: string) => document.execCommand('insertText', false, text);
  const lineStart = (pos: number) => ta.value.lastIndexOf('\n', pos - 1) + 1;

  ta.addEventListener('input', (e) => {
    schedule();
    onChange();
    // ">" typed after an opening tag: its closing tag goes after the caret
    const ie = e as InputEvent;
    if (ie.inputType !== 'insertText' || ie.data !== '>') return;
    const pos = ta.selectionStart;
    const before = ta.value.slice(Math.max(0, pos - 300), pos);
    const tag = before.match(/<([a-zA-Z][\w:-]*)(?:\s[^<>]*)?>$/)?.[1];
    if (!tag || VOID_TAGS.has(tag.toLowerCase()) || before.endsWith('/>')) return;
    insert(`</${tag}>`);
    ta.setSelectionRange(pos, pos);
  });
  ta.addEventListener('scroll', sync);

  ta.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const { selectionStart: a, selectionEnd: b, value: v } = ta;
    if (e.key === 'Tab') {
      e.preventDefault();
      const multi = v.slice(a, b).includes('\n');
      if (!multi && !e.shiftKey) return void insert(IND);
      // several lines (or Shift+Tab): indent / outdent every line of the selection
      const from = lineStart(a);
      const block = v.slice(from, b);
      const changed = e.shiftKey ? block.replace(/^( {1,2}|\t)/gm, '') : block.replace(/^/gm, IND);
      ta.setSelectionRange(from, b);
      insert(changed);
      ta.setSelectionRange(multi ? from : Math.max(from, a - (block.length - changed.length)), from + changed.length);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const line = v.slice(lineStart(a), a);
      const indent = line.match(/^\s*/)![0];
      const open = line.match(/<([a-zA-Z][\w:-]*)(?:\s[^<>]*)?>\s*$/)?.[1];
      const deeper = !!open && !VOID_TAGS.has(open.toLowerCase()) && !/\/>\s*$/.test(line);
      // between <tag> and </tag>: the caret goes on its own indented line, the closing tag below
      if (deeper && v.slice(b).startsWith(`</${open}`)) {
        insert(`\n${indent}${IND}\n${indent}`);
        const at = a + 1 + indent.length + IND.length;
        ta.setSelectionRange(at, at);
        return;
      }
      insert(`\n${indent}${deeper ? IND : ''}`);
    }
  });

  paint();
  return { refresh: paint };
}

const isWholeDoc = (code: string) => /^\s*(?:<!--[\s\S]*?-->\s*)*(<!doctype|<html[\s>])/i.test(code);

// no scripts, frames or event handlers in an outgoing mail (mail programs block them anyway)
function cleanCode(code: string): string {
  const doc = new DOMParser().parseFromString(code, 'text/html');
  doc.querySelectorAll('script, iframe, object, embed, form, base').forEach((n) => n.remove());
  doc.querySelectorAll('*').forEach((n) => {
    for (const a of Array.from(n.attributes)) {
      if (/^on/i.test(a.name) || (/^(href|src|action)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name);
    }
  });
  // a piece of HTML: <style> and the like in front of it end up in <head>, so put them back
  return isWholeDoc(code) ? `<!DOCTYPE html>\n${doc.documentElement.outerHTML}` : doc.head.innerHTML + doc.body.innerHTML;
}
// the visible part, for the plain-text alternative
const codeBody = (code: string) => {
  const doc = new DOMParser().parseFromString(code, 'text/html');
  doc.querySelectorAll('style, script, head, title').forEach((n) => n.remove());
  return doc.body.innerHTML;
};

// Layout: own HTML around the text of a mail. {{Content}} or %content% = the text, {{Signature}} = the signature
// (in all app languages); the quoted mail goes below the layout.
const layoutTag = (names: string) => `(?:\\{\\{\\s*(?:${names})\\s*\\}\\}|%(?:${names})%)`;
const LAYOUT_CONTENT = layoutTag('content|inhalt|contenu|contenuto|contenido');
const LAYOUT_SIG = layoutTag('signature|signatur');
const outsideComments = (html: string, fn: (part: string) => string) => html.split(/(<!--[\s\S]*?-->)/).map((x, i) => (i % 2 ? x : fn(x))).join('');
const layoutHas = (layout: string, token: string) => new RegExp(token, 'i').test(codeBody(layout).replace(/<!--[\s\S]*?-->/g, ''));

function applyLayout(layout: string, content: string, signature: string, quote: string): string {
  const code = cleanCode(layout);
  let html = outsideComments(code, (x) =>
    x
      // paragraphs can't be inside a <p>
      .replace(new RegExp(`<p(\\s[^>]*)?>\\s*(${LAYOUT_CONTENT})\\s*</p>`, 'gi'), '<div$1>$2</div>')
      .replace(new RegExp(`(${LAYOUT_CONTENT})|${LAYOUT_SIG}`, 'gi'), (_m, isContent?: string) => (isContent ? content : signature)),
  );
  if (!layoutHas(code, LAYOUT_CONTENT)) html = content + html; // never lose the text
  const end = html.toLowerCase().lastIndexOf('</body>');
  return end < 0 ? html + quote : html.slice(0, end) + quote + html.slice(end);
}
