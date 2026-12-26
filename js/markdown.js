/* ==========================================================
   KODA | js/markdown.js
   Turns Markdown into safe HTML. No libraries.
   Markdown.render(text) returns HTML.
   Needs: highlight.js

   Safety: all text is escaped, and links are allowed only
   for http, https and mailto.
   ========================================================== */

'use strict';

const Markdown = (() => {
  const escapeHtml = Highlight.escapeHtml;

  const FENCE = /^(\s*)(`{3,}|~{3,})\s*([^`]*)$/;
  const HEADING = /^\s{0,3}(#{1,6})\s+(.*)$/;
  const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
  const QUOTE = /^\s{0,3}>\s?(.*)$/;
  const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
  const TABLE_DIVIDER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

  /* ---------- Inline text ---------- */
  function safeUrl(url) {
    return /^(https?:\/\/|mailto:)/i.test(url) ? url : '';
  }

  function link(url, labelHtml) {
    return '<a href="' + escapeHtml(url) +
      '" target="_blank" rel="noopener noreferrer">' + labelHtml + '</a>';
  }

  function emphasis(html) {
    return html
      .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![*\w])/g, '$1<em>$2</em>')
      .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');
  }

  function inline(text) {
    const saved = [];
    // Finished HTML is kept aside so later steps cannot change it
    const keep = (html) => '\u0000' + (saved.push(html) - 1) + '\u0000';

    let out = String(text)
      // `inline code`
      .replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (all, ticks, code) =>
        keep('<code class="inline-code">' + escapeHtml(code.trim()) + '</code>'))
      // [label](url)
      .replace(/\[([^\]\n]+)\]\(((?:[^\s()]|\([^\s()]*\))+)\)/g, (all, label, url) =>
        safeUrl(url) ? keep(link(url, emphasis(escapeHtml(label)))) : all)
      // plain web addresses
      .replace(/\bhttps?:\/\/[^\s<>"'`\u0000]+/g, (url) => {
        const tail = url.match(/[.,;:!?)\]*]*$/)[0];
        const clean = url.slice(0, url.length - tail.length);
        return keep(link(clean, escapeHtml(clean))) + tail;
      });

    out = emphasis(escapeHtml(out));

    // Put the saved pieces back (they can be nested)
    const restore = (value) =>
      value.replace(/\u0000(\d+)\u0000/g, (all, i) => restore(saved[Number(i)] || ''));

    return restore(out);
  }

  /* ---------- Code block ---------- */
  function codeBlock(code, language) {
    const lang = language.trim().split(/\s+/)[0] || '';

    return '<div class="code-block">' +
      '<div class="code-header">' +
      '<span class="code-lang">' + escapeHtml(lang || 'code') + '</span>' +
      '<button type="button" class="copy-code-btn">Copy</button>' +
      '</div>' +
      '<pre><code>' + Highlight.highlight(code, lang) + '</code></pre>' +
      '</div>';
  }

  /* ---------- Table ---------- */
  function splitRow(line) {
    return line
      .trim()
      .replace(/^\|/, '')
      .replace(/(^|[^\\])\|$/, '$1')
      .split(/(?<!\\)\|/)
      .map((cell) => cell.replace(/\\\|/g, '|').trim());
  }

  function isTableStart(lines, i) {
    return lines[i].includes('|') &&
      i + 1 < lines.length &&
      lines[i + 1].includes('|') &&
      TABLE_DIVIDER.test(lines[i + 1]);
  }

  function table(head, rows) {
    const cells = (list, tag) =>
      head.map((unused, i) =>
        '<' + tag + '>' + inline(list[i] || '') + '</' + tag + '>').join('');

    return '<div class="table-wrap"><table>' +
      '<thead><tr>' + cells(head, 'th') + '</tr></thead>' +
      '<tbody>' + rows.map((row) => '<tr>' + cells(row, 'td') + '</tr>').join('') +
      '</tbody></table></div>';
  }

  /* ---------- Lists (with nesting) ---------- */
  function list(items) {
    let index = 0;

    function build() {
      const indent = items[index].indent;
      const ordered = items[index].ordered;
      const start = items[index].number;
      const tag = ordered ? 'ol' : 'ul';
      let html = '<' + tag + (ordered && start !== 1 ? ' start="' + start + '"' : '') + '>';

      while (index < items.length) {
        const item = items[index];
        if (item.indent < indent) break;
        if (item.indent === indent && item.ordered !== ordered) break;

        html += '<li>' + inline(item.text);
        index += 1;

        while (index < items.length && items[index].indent > indent) {
          html += build();
        }
        html += '</li>';
      }

      return html + '</' + tag + '>';
    }

    let html = '';
    while (index < items.length) html += build();
    return html;
  }

  /* ---------- Blocks ---------- */
  function startsBlock(lines, i) {
    const line = lines[i];
    return FENCE.test(line) || HEADING.test(line) || RULE.test(line) ||
      QUOTE.test(line) || LIST_ITEM.test(line) || isTableStart(lines, i);
  }

  function parse(lines, depth) {
    let html = '';
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      let found;

      if (!line.trim()) {
        i += 1;
        continue;
      }

      // Code fence (an unfinished one runs to the end)
      if ((found = line.match(FENCE))) {
        const indent = found[1].length;
        const mark = found[2];
        const language = found[3];
        const closing = new RegExp('^\\s*' + mark[0] + '{' + mark.length + ',}\\s*$');
        const code = [];
        i += 1;

        while (i < lines.length && !closing.test(lines[i])) {
          let start = 0;
          while (start < indent && lines[i][start] === ' ') start += 1;
          code.push(lines[i].slice(start));
          i += 1;
        }
        i += 1;
        html += codeBlock(code.join('\n'), language);
        continue;
      }

      if ((found = line.match(HEADING))) {
        const level = found[1].length;
        const title = found[2].replace(/\s+#+\s*$/, '');
        html += '<h' + level + '>' + inline(title) + '</h' + level + '>';
        i += 1;
        continue;
      }

      if (RULE.test(line)) {
        html += '<hr>';
        i += 1;
        continue;
      }

      if (QUOTE.test(line) && depth < 5) {
        const inner = [];
        while (i < lines.length && (found = lines[i].match(QUOTE))) {
          inner.push(found[1]);
          i += 1;
        }
        html += '<blockquote>' + parse(inner, depth + 1) + '</blockquote>';
        continue;
      }

      if (isTableStart(lines, i)) {
        const head = splitRow(line);
        const rows = [];
        i += 2;
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
          rows.push(splitRow(lines[i]));
          i += 1;
        }
        html += table(head, rows);
        continue;
      }

      if (LIST_ITEM.test(line)) {
        const items = [];

        while (i < lines.length) {
          const current = lines[i];
          const item = current.match(LIST_ITEM);

          if (item && !RULE.test(current)) {
            const number = parseInt(item[2], 10);
            items.push({
              indent: item[1].length,
              ordered: !Number.isNaN(number),
              number,
              text: item[3]
            });
          } else if (!current.trim()) {
            // A blank line is fine if the list goes on after it
            if (!LIST_ITEM.test(lines[i + 1] || '')) break;
          } else if (/^\s/.test(current) && !FENCE.test(current)) {
            items[items.length - 1].text += '\n' + current.trim();
          } else {
            break;
          }
          i += 1;
        }

        html += list(items).replace(/\n/g, '<br>');
        continue;
      }

      // Normal paragraph
      const paragraph = [line.trim()];
      i += 1;
      while (i < lines.length && lines[i].trim() && !startsBlock(lines, i)) {
        paragraph.push(lines[i].trim());
        i += 1;
      }
      html += '<p>' + inline(paragraph.join('\n')).replace(/\n/g, '<br>') + '</p>';
    }

    return html;
  }

  /* ---------- Public ---------- */
  function render(text) {
    const lines = String(text || '')
      .replace(/\u0000/g, '')
      .replace(/\r\n?/g, '\n')
      .split('\n');

    return parse(lines, 0);
  }

  return Object.freeze({ render });
})();
