/* ==========================================================
   KODA | js/api.js
   Talks to the Gemini API.
   Needs: config.js

   Api.send({ apiKey, model, messages, signal }) returns the
   reply text. It throws an error with:
   - message: safe to show to the user
   - code: MISSING_KEY, INVALID_KEY, ABORTED and so on
   ========================================================== */

'use strict';

const Api = (() => {
  const ERRORS = CONFIG.ERRORS;

  function apiError(code, detail) {
    const base = ERRORS[code] || (code === 'ABORTED' ? 'Stopped.' : ERRORS.UNKNOWN);
    const error = new Error(detail ? base + ' (' + detail + ')' : base);
    error.name = 'ApiError';
    error.code = code;
    return error;
  }

  /* ---------- Full history in Gemini format ---------- */
  function toContents(messages) {
    const contents = [];

    messages.forEach((msg) => {
      // Error bubbles and empty text are not sent
      if (!msg || msg.error || !String(msg.text).trim()) return;

      const role = msg.role === 'model' ? 'model' : 'user';
      const last = contents[contents.length - 1];

      // Join two messages in a row from the same side
      if (last && last.role === role) {
        last.parts.push({ text: msg.text });
      } else {
        contents.push({ role, parts: [{ text: msg.text }] });
      }
    });

    // The history must start with the user
    while (contents.length && contents[0].role !== 'user') contents.shift();

    return contents;
  }

  /* ---------- Errors from the server ---------- */
  function errorFromResponse(status, body) {
    const info = (body && body.error) || {};
    const details = JSON.stringify(info.details || []);
    const message = String(info.message || '');

    if (details.includes('API_KEY_INVALID') || /api key/i.test(message) ||
        status === 401 || status === 403) {
      return apiError('INVALID_KEY');
    }
    if (status === 429) return apiError('RATE_LIMIT');
    if (status === 404) return apiError('MODEL_NOT_FOUND');
    if (status === 400) return apiError('BAD_REQUEST', message.slice(0, 160));
    if (status >= 500) return apiError('SERVER');
    return apiError('UNKNOWN', 'error ' + status);
  }

  /* ---------- Reading a good response ---------- */
  function readReply(data) {
    if (data && data.promptFeedback && data.promptFeedback.blockReason) {
      throw apiError('BLOCKED');
    }

    const candidate = data && data.candidates && data.candidates[0];
    if (!candidate) throw apiError('EMPTY');

    const parts = (candidate.content && candidate.content.parts) || [];
    const text = parts
      .filter((part) => typeof part.text === 'string' && !part.thought)
      .map((part) => part.text)
      .join('');
    const reason = candidate.finishReason;

    if (!text.trim()) {
      const blocked = ['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'];
      throw apiError(blocked.includes(reason) ? 'BLOCKED' : 'EMPTY');
    }

    if (reason === 'MAX_TOKENS') {
      return text + '\n\n*The reply was cut off. Type "continue" to get the rest.*';
    }

    return text;
  }

  /* ---------- Send ---------- */
  async function send({ apiKey, model, messages, signal }) {
    const key = String(apiKey || '').trim();
    if (!key) throw apiError('MISSING_KEY');
    // Spaces or non-English letters mean the key was pasted wrong
    if (!/^[\x21-\x7E]+$/.test(key)) throw apiError('INVALID_KEY');

    const contents = toContents(messages || []);
    if (!contents.length) throw apiError('BAD_REQUEST');

    const controller = new AbortController();
    const stop = () => controller.abort();
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, CONFIG.REQUEST_TIMEOUT_MS);

    if (signal) {
      if (signal.aborted) controller.abort();
      signal.addEventListener('abort', stop);
    }

    const url = CONFIG.API_BASE_URL + '/' +
      encodeURIComponent(model) + ':generateContent';

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: CONFIG.SYSTEM_INSTRUCTION }] },
          contents
        }),
        signal: controller.signal
      });

      let data = null;
      try {
        data = await response.json();
      } catch (err) {
        if (controller.signal.aborted) throw err;
      }

      if (!response.ok) throw errorFromResponse(response.status, data);

      return readReply(data);
    } catch (err) {
      if (err.name === 'ApiError') throw err;
      if (timedOut) throw apiError('TIMEOUT');
      if (controller.signal.aborted) throw apiError('ABORTED');
      throw apiError('NETWORK');
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', stop);
    }
  }

  return Object.freeze({ send });
})();
