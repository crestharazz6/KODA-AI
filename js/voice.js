/* ==========================================================
   KODA | js/voice.js
   Speak to type (mic button) and listen to replies.
   Uses the browser's own speech features. Loads after app.js.
   ========================================================== */

'use strict';

(() => {
  const input = document.getElementById('messageInput');
  const sendBtn = document.getElementById('sendBtn');
  const messages = document.getElementById('messages');

  function toast(text) {
    UI.showToast(text);
  }

  function makeButton(className, text, label) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    node.textContent = text;
    node.setAttribute('aria-label', label);
    return node;
  }

  /* ---------- Speak to type ---------- */
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const LANGS = [
    { code: 'ne-NP', label: 'NE' },
    { code: 'en-US', label: 'EN' },
    { code: 'hi-IN', label: 'HI' }
  ];

  if (Recognition) {
    let langIndex = 0;
    let active = null; // the running recognition

    const langBtn = makeButton('icon-btn', LANGS[0].label, 'Change voice language');
    const micBtn = makeButton('icon-btn', '🎤', 'Speak your message');
    sendBtn.before(langBtn, micBtn);

    const showIdle = () => {
      active = null;
      micBtn.textContent = '🎤';
    };

    const stopMic = () => {
      if (!active) return;
      const old = active;
      showIdle();
      old.abort();
    };

    const startMic = () => {
      const recognition = new Recognition();
      const before = input.value.trim();
      recognition.lang = LANGS[langIndex].code;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        if (active !== recognition) return;
        const heard = Array.from(event.results)
          .map((result) => result[0].transcript)
          .join('');
        input.value = (before ? before + ' ' : '') + heard;
        input.dispatchEvent(new Event('input'));
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed') toast('Please allow microphone access.');
        else if (event.error === 'no-speech') toast('I did not hear anything.');
        else if (event.error !== 'aborted') toast('Voice input did not work.');
      };

      recognition.onend = () => {
        if (active === recognition) showIdle();
      };

      try {
        recognition.start();
        active = recognition;
        micBtn.textContent = '⏹️';
      } catch (err) {
        toast('Voice input did not work.');
      }
    };

    micBtn.addEventListener('click', () => (active ? stopMic() : startMic()));

    langBtn.addEventListener('click', () => {
      stopMic();
      langIndex = (langIndex + 1) % LANGS.length;
      langBtn.textContent = LANGS[langIndex].label;
    });

    // Stop listening when the message is sent
    sendBtn.addEventListener('click', stopMic, true);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) stopMic();
    }, true);
  }

  /* ---------- Listen to replies ---------- */
  if (!('speechSynthesis' in window)) return;

  let speaking = null; // the button that is reading now

  function stopSpeaking() {
    if (!speaking) return;
    speaking.textContent = 'Listen';
    speaking = null;
    window.speechSynthesis.cancel();
  }

  // Reply text without code blocks, cut into short pieces
  function piecesOf(bubble) {
    const copy = bubble.cloneNode(true);
    copy.querySelectorAll('.code-block').forEach((node) => node.remove());
    copy.querySelectorAll('p, li, h1, h2, h3, h4, tr, br')
      .forEach((node) => node.after(' '));
    const text = copy.textContent.replace(/\s+/g, ' ').trim();
    return text.match(/.{1,160}(\s|$)|.{1,160}/g) || [];
  }

  function speak(button, bubble) {
    stopSpeaking();
    const pieces = piecesOf(bubble);
    if (!pieces.length) return;

    // Devanagari letters: Nepali voice. Otherwise English.
    const lang = /[\u0900-\u097F]/.test(pieces.join('')) ? 'ne-NP' : 'en-US';
    speaking = button;
    button.textContent = 'Stop';

    pieces.forEach((piece, i) => {
      const speech = new SpeechSynthesisUtterance(piece);
      speech.lang = lang;
      if (i === pieces.length - 1) {
        speech.onend = () => {
          if (speaking === button) stopSpeaking();
        };
      }
      window.speechSynthesis.speak(speech);
    });
  }

  function addListenButtons() {
    messages.querySelectorAll('.message.model:not(.error)').forEach((row) => {
      const actions = row.querySelector('.message-actions');
      if (!actions || actions.querySelector('.speak-btn')) return;

      const button = makeButton('action-btn speak-btn', 'Listen', 'Listen to this reply');
      button.addEventListener('click', (event) => {
        event.stopPropagation(); // app.js must not treat it as Copy
        if (speaking === button) stopSpeaking();
        else speak(button, row.querySelector('.bubble'));
      });
      actions.append(button);
    });

    // Chat changed: stop reading the old one
    if (speaking && !speaking.isConnected) stopSpeaking();
  }

  new MutationObserver(addListenButtons)
    .observe(messages, { childList: true, subtree: true });
  addListenButtons();
})();
