/* ==========================================================
   KODA | js/highlight.js
   A small syntax highlighter. No libraries.
   Highlight.highlight(code, language) returns safe HTML.
   Highlight.escapeHtml(text) is also used by other files.
   ========================================================== */

'use strict';

const Highlight = (() => {
  const MAX_LENGTH = 30000; // bigger code is shown without colours

  const ESCAPES = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
  }

  function wrap(type, text) {
    return '<span class="tok-' + type + '">' + escapeHtml(text) + '</span>';
  }

  /* ---------- Keywords ---------- */
  const words = (list) => new Set(list.split(' '));

  const KEYWORDS = {
    js: words('abstract any as async await boolean break case catch class const continue debugger default delete do else enum export extends false finally for from function get if implements import in instanceof interface let new null number of private protected public readonly return set static string super switch this throw true try type typeof undefined var void while with yield'),
    clike: words('abstract auto bool boolean break byte case catch char class const continue default defer delete do double echo else elseif enum extends extern false final finally float fn for foreach func function go goto if implements import impl in include int interface let long match mod mut namespace new nil null nullptr override package private protected pub public return self short signed sizeof static string struct super switch template this throw throws trait true try type typedef typename union unsigned use using val var virtual void volatile when where while'),
    python: words('and as assert async await break case class continue def del elif else except False finally for from global if import in is lambda match None nonlocal not or pass raise return self True try while with yield'),
    ruby: words('alias and begin break case class def defined do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield'),
    bash: words('case cd do done echo elif else esac exit export fi for function if in local read return set shift source sudo then unset until while'),
    sql: words('add all alter and as asc auto_increment avg begin between by case check column commit constraint count create database default delete desc distinct drop else end exists foreign from full group having in index inner insert int integer into is join key left like limit max min not null offset on or order outer primary references right rollback select set sum table text then union unique update values varchar view when where'),
    json: words('true false null')
  };

  const ALIASES = {
    js: 'js', javascript: 'js', jsx: 'js', mjs: 'js', node: 'js',
    ts: 'js', tsx: 'js', typescript: 'js',
    c: 'clike', h: 'clike', cpp: 'clike', 'c++': 'clike', cs: 'clike',
    csharp: 'clike', 'c#': 'clike', java: 'clike', kotlin: 'clike',
    swift: 'clike', go: 'clike', golang: 'clike', rust: 'clike',
    rs: 'clike', dart: 'clike', php: 'php',
    py: 'python', python: 'python',
    rb: 'ruby', ruby: 'ruby',
    sh: 'bash', bash: 'bash', shell: 'bash', zsh: 'bash',
    yml: 'yaml', yaml: 'yaml',
    sql: 'sql', mysql: 'sql', postgresql: 'sql', sqlite: 'sql',
    json: 'json', jsonc: 'json',
    html: 'markup', xml: 'markup', svg: 'markup', markup: 'markup',
    vue: 'markup',
    css: 'css', scss: 'css'
  };

  /* ---------- Shared patterns (all sticky) ---------- */
  const DOUBLE = /"(?:\\[\s\S]|[^"\\\n])*"?/y;
  const SINGLE = /'(?:\\[\s\S]|[^'\\\n])*'?/y;
  const CHAR = /'(?:\\[^'\n]+|[^'\\\n])'/y; // keeps Rust 'a working
  const TEMPLATE = /`(?:\\[\s\S]|[^`\\])*`?/y;
  const TRIPLE = /[rRbBfFuU]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$))/y;
  const BLOCK_COMMENT = /\/\*[\s\S]*?(?:\*\/|$)/y;
  const LINE_SLASH = /\/\/[^\n]*/y;
  const LINE_HASH = /#[^\n]*/y;
  const LINE_DASH = /--[^\n]*/y;
  const PREPROCESSOR = /#\s*(?:include|define|ifdef|ifndef|endif|if|else|pragma)\b/y;
  const REGEX = /\/(?![/*\s])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/[dgimsuvy]*/y;
  const NUMBER = /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)[a-zA-Z]*/y;
  const WORD = /[A-Za-z_$\u0080-\uFFFF][\w$\u0080-\uFFFF]*/y;
  const CALL = /[ \t]*\(/y;

  function matchAt(regex, code, pos) {
    regex.lastIndex = pos;
    const found = regex.exec(code);
    return found ? found[0] : '';
  }

  function canStartRegex(code, pos) {
    const before = code.slice(Math.max(0, pos - 30), pos);
    return /(?:^|[(,=:[!&|?{};+*%~^-]|\breturn)\s*$/.test(before);
  }

  const afterSpace = (code, pos) => pos === 0 || /\s/.test(code[pos - 1]);

  /* ---------- Rules per language: [type, regex, test] ---------- */
  function rulesFor(lang) {
    switch (lang) {
      case 'js':
        return [
          ['comment', BLOCK_COMMENT], ['comment', LINE_SLASH],
          ['string', DOUBLE], ['string', SINGLE], ['string', TEMPLATE],
          ['string', REGEX, canStartRegex]
        ];
      case 'php':
        return [
          ['comment', BLOCK_COMMENT], ['comment', LINE_SLASH],
          ['comment', LINE_HASH], ['string', DOUBLE], ['string', SINGLE]
        ];
      case 'python':
        return [
          ['comment', LINE_HASH], ['string', TRIPLE],
          ['string', DOUBLE], ['string', SINGLE]
        ];
      case 'ruby':
      case 'yaml':
        return [
          ['comment', LINE_HASH, afterSpace],
          ['string', DOUBLE], ['string', SINGLE]
        ];
      case 'bash':
        return [
          ['comment', LINE_HASH, afterSpace],
          ['string', DOUBLE], ['string', SINGLE]
        ];
      case 'sql':
        return [
          ['comment', BLOCK_COMMENT], ['comment', LINE_DASH],
          ['string', SINGLE], ['string', DOUBLE]
        ];
      case 'json':
        return [['string', DOUBLE]];
      default:
        return [
          ['comment', BLOCK_COMMENT], ['comment', LINE_SLASH],
          ['keyword', PREPROCESSOR],
          ['string', DOUBLE], ['string', CHAR], ['string', TEMPLATE]
        ];
    }
  }

  /* ---------- General scanner ---------- */
  function scan(code, lang) {
    const rules = rulesFor(lang);
    const family = lang === 'php' ? 'clike' : lang;
    const keywords = KEYWORDS[family] || new Set();
    let out = '';
    let plain = '';
    let pos = 0;

    function add(type, text) {
      out += escapeHtml(plain) + (type ? wrap(type, text) : '');
      plain = '';
      pos += text.length;
    }

    while (pos < code.length) {
      let matched = false;

      for (const [type, regex, test] of rules) {
        if (test && !test(code, pos)) continue;
        const text = matchAt(regex, code, pos);
        if (text) {
          add(type, text);
          matched = true;
          break;
        }
      }
      if (matched) continue;

      const number = matchAt(NUMBER, code, pos);
      if (number) {
        add('number', number);
        continue;
      }

      const word = matchAt(WORD, code, pos);
      if (word) {
        const lookup = lang === 'sql' ? word.toLowerCase() : word;
        CALL.lastIndex = pos + word.length;

        if (keywords.has(lookup)) add('keyword', word);
        else if (CALL.test(code)) add('function', word);
        else {
          plain += word;
          pos += word.length;
        }
        continue;
      }

      plain += code[pos];
      pos += 1;
    }

    return out + escapeHtml(plain);
  }

  /* ---------- CSS ---------- */
  function scanCss(code) {
    const pattern = /(\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(@[\w-]+|!important)|(#[\da-fA-F]{3,8}(?![\w-])(?=[^{}]*(?:;|\}|$)))|([.#][A-Za-z_-][\w-]*)|(-?(?:\d*\.)?\d+(?:%|[a-zA-Z]+)?)|([A-Za-z-][\w-]*(?=\())|(-{0,2}[A-Za-z_][\w-]*(?=\s*:[^{};]*(?:;|\}|$)))|([A-Za-z_-][\w-]*)/g;
    const types = [
      'comment', 'string', 'keyword', 'number',
      'tag', 'number', 'function', 'keyword', ''
    ];
    let out = '';
    let last = 0;

    for (const found of code.matchAll(pattern)) {
      const group = found.slice(1).findIndex((part) => part !== undefined);
      const type = types[group];
      out += escapeHtml(code.slice(last, found.index));
      out += type ? wrap(type, found[0]) : escapeHtml(found[0]);
      last = found.index + found[0].length;
    }

    return out + escapeHtml(code.slice(last));
  }

  /* ---------- HTML / XML ---------- */
  function scanMarkup(code) {
    const COMMENT = /<!--[\s\S]*?(?:-->|$)/y;
    const OPEN = /<\/?[A-Za-z!][\w:.-]*/y;
    const INSIDE = /(\/?>)|("[^"]*"?|'[^']*'?)|([^\s"'=<>/]+)|([\s=/]+)/y;
    let out = '';
    let pos = 0;

    while (pos < code.length) {
      const comment = matchAt(COMMENT, code, pos);
      if (comment) {
        out += wrap('comment', comment);
        pos += comment.length;
        continue;
      }

      const open = matchAt(OPEN, code, pos);
      if (!open) {
        const next = code.indexOf('<', pos + 1);
        const end = next === -1 ? code.length : next;
        out += escapeHtml(code.slice(pos, end));
        pos = end;
        continue;
      }

      out += wrap('tag', open);
      pos += open.length;
      let closed = false;

      while (pos < code.length && !closed) {
        INSIDE.lastIndex = pos;
        const part = INSIDE.exec(code);
        if (!part) break;

        if (part[1]) {
          out += wrap('tag', part[1]);
          closed = true;
        } else if (part[2]) {
          out += wrap('string', part[2]);
        } else if (part[3]) {
          out += wrap('function', part[3]);
        } else {
          out += escapeHtml(part[4]);
        }
        pos += part[0].length;
      }

      // Colour the code inside <script> and <style>
      const name = open.slice(1).toLowerCase();
      if (closed && (name === 'script' || name === 'style')) {
        const endTag = new RegExp('</' + name, 'ig');
        endTag.lastIndex = pos;
        const found = endTag.exec(code);
        const end = found ? found.index : code.length;
        const inner = code.slice(pos, end);
        out += name === 'style' ? scanCss(inner) : scan(inner, 'js');
        pos = end;
      }
    }

    return out;
  }

  /* ---------- Public ---------- */
  function highlight(code, language) {
    const source = String(code);
    const name = String(language || '').trim().toLowerCase();
    const lang = Object.prototype.hasOwnProperty.call(ALIASES, name)
      ? ALIASES[name]
      : '';

    // Unknown or plain text: show as it is
    if (!lang || source.length > MAX_LENGTH) return escapeHtml(source);

    if (lang === 'markup') return scanMarkup(source);
    if (lang === 'css') return scanCss(source);
    return scan(source, lang);
  }

  return Object.freeze({ highlight, escapeHtml });
})();
