/* ==========================================================
   KODA | js/upload.js
   Attach photos, screenshots, PDFs and code/text files.
   Loads after app.js. Files stay in memory only, so they are
   gone after a page refresh.
   ========================================================== */

'use strict';

(() => {
  const input = document.getElementById('messageInput');
  const sendBtn = document.getElementById('sendBtn');
  const composerBox = input.parentElement;

  const MAX_FILES = 4;
  const MAX_FILE_BYTES = 8 * 1024 * 1024;
  const MAX_TEXT_BYTES = 200 * 1024;
  const MAX_REQUEST_CHARS = 14 * 1024 * 1024;
  const MAX_IMAGE_SIDE = 1600;
  const TEXT_FILE = /\.(txt|md|js|ts|jsx|tsx|html|css|json|py|java|c|h|cpp|cs|php|rb|go|rs|sql|sh|xml|yml|yaml|csv|log)$/i;

  const sent = new Map(); // message text -> Gemini parts
  let pending = [];       // files waiting to be sent: { name, part }
  let reading = 0;

  /* ---------- Buttons ---------- */
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.multiple = true;
  picker.hidden = true;

  const attachBtn = document.createElement('button');
  attachBtn.type = 'button';
  attachBtn.className = 'icon-btn';
  attachBtn.textContent = '📎';
  attachBtn.setAttribute('aria-label', 'Attach a photo or file');

  const tray = document.createElement('div');
  tray.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px';

  composerBox.prepend(attachBtn);
  composerBox.before(tray);
  document.body.append(picker);

  function refresh() {
    tray.textContent = '';

    pending.forEach((file, i) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'action-btn';
      chip.textContent = file.name + ' ✕';
      chip.setAttribute('aria-label', 'Remove ' + file.name);
      chip.addEventListener('click', () => {
        pending.splice(i, 1);
        refresh();
      });
      tray.append(chip);
    });

    if (pending.length) sendBtn.disabled = false;
    else if (!input.value.trim()) sendBtn.disabled = true;
  }

  /* ---------- Reading files ---------- */
  function toBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  // Makes big photos smaller so they send faster
  async function shrink(file) {
    try {
      const image = await createImageBitmap(file);
      const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
      return blob || file;
    } catch (err) {
      return file;
    }
  }

  async function toPart(file) {
    const isImage = /^image\/(png|jpeg|webp|heic|heif)$/.test(file.type);
    const isPdf = file.type === 'application/pdf';

    if (isImage || isPdf) {
      const blob = isImage ? await shrink(file) : file;
      if (blob.size > MAX_FILE_BYTES) throw new Error(file.name + ' is too big.');
      return {
        inlineData: {
          mimeType: blob.type || file.type,
          data: await toBase64(blob)
        }
      };
    }

    if (file.type.startsWith('text/') || TEXT_FILE.test(file.name)) {
      if (file.size > MAX_TEXT_BYTES) throw new Error(file.name + ' is too big.');
      return { text: 'File "' + file.name + '":\n' + await file.text() };
    }

    throw new Error('This file type is not supported: ' + file.name);
  }

  attachBtn.addEventListener('click', () => picker.click());

  picker.addEventListener('change', async () => {
    const files = Array.from(picker.files);
    picker.value = '';

    for (const file of files) {
      if (pending.length + reading >= MAX_FILES) {
        UI.showToast('You can attach up to ' + MAX_FILES + ' files.');
        break;
      }

      reading += 1;
      try {
        const part = await toPart(file);
        pending.push({ name: file.name, part });
      } catch (err) {
        UI.showToast(err.message || 'Could not read the file.');
      }
      reading -= 1;
      refresh();
    }
  });

  /* ---------- Sending ---------- */
  let original = null; // typed text, while a send is happening

  // Runs BEFORE app.js: adds the file names to the message
  function beforeSend(event) {
    if (event.type === 'keydown' &&
        (event.key !== 'Enter' || event.shiftKey || event.isComposing)) return;

    if (reading) {
      event.preventDefault();
      event.stopImmediatePropagation();
      UI.showToast('Please wait, the file is loading.');
      return;
    }
    if (!pending.length) return;

    original = input.value;
    const text = (original.trim() || 'What is in this file?') + '\n' +
      pending.map((file) => '📎 ' + file.name).join('\n');

    sent.set(text, pending.map((file) => file.part));
    input.value = text;
  }

  // Runs AFTER app.js: clear the files only if it was sent
  function afterSend() {
    if (original === null) return;

    if (input.value === '') pending = [];
    else input.value = original;

    original = null;
    refresh();
  }

  sendBtn.addEventListener('click', beforeSend, true);
  sendBtn.addEventListener('click', afterSend);
  input.addEventListener('keydown', beforeSend, true);
  input.addEventListener('keydown', afterSend);
  input.addEventListener('input', () => {
    if (pending.length) sendBtn.disabled = false;
  });

  /* ---------- Add the files to the Gemini request ---------- */
  const realFetch = window.fetch.bind(window);

  window.fetch = (url, options) => {
    if (!sent.size || !String(url).includes(':generateContent')) {
      return realFetch(url, options);
    }

    const body = JSON.parse(options.body);
    let used = 0;

    // Newest files first, so old ones are dropped if too large
    for (let i = body.contents.length - 1; i >= 0; i -= 1) {
      const content = body.contents[i];
      if (content.role !== 'user') continue;

      content.parts = content.parts.flatMap((part) => {
        const files = sent.get(part.text);
        if (!files) return [part];

        const size = JSON.stringify(files).length;
        if (used + size > MAX_REQUEST_CHARS) return [part];
        used += size;
        return [part, ...files];
      });
    }

    return realFetch(url, { ...options, body: JSON.stringify(body) });
  };
})();
