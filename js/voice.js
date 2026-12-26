/* ==========================================================
   KODA | js/voice.js
   Mic typing, Listen button and hands-free voice chat.
   Uses the browser's own speech features. Loads after app.js.
   ========================================================== */

'use strict';

(() => {
  const input = document.getElementById('messageInput');
  const sendBtn = document.getElementById('sendBtn');
  const messages = document.getElementById('messages');

  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  const LANGS = [
    { code: 'ne-NP', label: 'NE' },
    { code: 'en-US', label: 'EN' },
    { code: 'hi-IN', label: 'HI' }
  ];
  let langIndex = 0;
  let mic = null; // the running recognition

  function makeButton(className, text, label) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    node.textContent = text;
    node.setAttribute('aria-label', label);
    return node;
  }

  const langBtn = makeButton('icon-btn', LANGS[0].label, 'Change voice language');
  const micBtn = makeButton('icon-btn', '🎤', 'Speak your message');
  const callBtn = makeButton('icon-btn', '🎧', 'Start voice chat');
  sendBtn.before(langBtn, micBtn, callBtn);

  function supported() {
    if (Recognition && synth) return true;
    UI.showToast('Voice does not work in this browser. Open KODA in Chrome.');
    return false;
  }

  /* ---------- Listening ---------- */
  function stopMic() {
    if (!mic) return;
    const old = mic;
    mic = null;
    micBtn.textContent = '🎤';
    old.abort();
  }

  // onText gets the words so far, onDone runs when you stop talking
  function listen(onText, onDone) {
    stopMic();
    const recognition = new Recognition();
    let heard = '';
    let problem = '';
    recognition.lang = LANGS[langIndex].code;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      if (mic !== recognition) return;
      heard = Array.from(event.results)
        .map((result) => result[0].transcript)
        .join('');
      onText(heard);
    };
    recognition.onerror = (event) => {
      problem = event.error;
    };
    recognition.onend = () => {
      if (mic !== recognition) return;
      mic = null;
      micBtn.textContent = '🎤';
      onDone(heard.trim(), problem);
    };

    try {
      recognition.start();
      mic = recognition;
    } catch (err) {
      onDone('', 'start-failed');
    }
  }

  function micProblem(problem) {
    if (problem === 'not-allowed') return 'Please allow microphone access.';
    if (!problem || problem === 'no-speech') return 'I did not hear anything.';
    return 'Voice input did not work.';
  }

  /* ---------- Speaking ---------- */
  let speechRun = 0;
  let speechTimer = 0;
  let listenBtn = null; // the Listen button that is reading now

  function stopSpeaking() {
    speechRun += 1;
    clearInterval(speechTimer);
    if (listenBtn) listenBtn.textContent = 'Listen';
    listenBtn = null;
    if (synth) synth.cancel();
  }

  // Reply text without code and emoji, cut into short pieces
  function piecesOf(bubble) {
    const copy = bubble.cloneNode(true);
    copy.querySelectorAll('.code-block').forEach((node) => node.remove());
    copy.querySelectorAll('p, li, h1, h2, h3, h4, tr, br')
      .forEach((node) => node.after(' '));
    const text = copy.textContent
      .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
    return text.match(/.{1,160}(\s|$)|.{1,160}/g) || [];
  }

  function say(bubble, onDone) {
    stopSpeaking();
    const run = speechRun;
    const pieces = piecesOf(bubble);
    const nepali = /[\u0900-\u097F]/.test(pieces.join(''));
    const voices = synth.getVoices ? synth.getVoices() : [];
    const find = (code) => voices.find((v) => v.lang.replace('_', '-').startsWith(code));
    // No Nepali voice on many phones: Hindi can read the same letters
    const voice = nepali ? find('ne') || find('hi') : find('en');

    function finish() {
      if (run !== speechRun) return;
      stopSpeaking();
      if (onDone) onDone();
    }

    if (!pieces.length) {
      finish();
      return;
    }

    pieces.forEach((piece, i) => {
      const speech = new SpeechSynthesisUtterance(piece);
      speech.lang = voice ? voice.lang : (nepali ? 'ne-NP' : 'en-US');
      if (voice) speech.voice = voice;
      if (i === pieces.length - 1) {
        speech.onend = finish;
        speech.onerror = finish;
      }
      synth.speak(speech);
    });

    // Some phones never report the end, so check it too
    let quiet = 0;
    speechTimer = setInterval(() => {
      quiet = synth.speaking || synth.pending ? 0 : quiet + 1;
      if (quiet >= 4) finish();
    }, 500);
  }

  /* ---------- Voice chat screen ---------- */
  const screen = document.createElement('div');
  screen.hidden = true;
  screen.setAttribute('role', 'dialog');
  screen.setAttribute('aria-label', 'Voice chat');
  screen.style.cssText = 'position:fixed;inset:0;z-index:1000;background:#0f0c1d;' +
    'color:#fff;flex-direction:column;align-items:center;justify-content:center;' +
    'gap:24px;padding:24px;text-align:center';

  const orb = makeButton('', '🎙️', 'Tap to speak');
  orb.style.cssText = 'width:140px;height:140px;border-radius:50%;border:0;' +
    'background:#6c4cf1;font-size:56px';
  const status = document.createElement('p');
  status.style.cssText = 'margin:0;font-size:20px';
  const caption = document.createElement('p');
  caption.style.cssText = 'margin:0;max-height:30%;overflow:auto;opacity:.75';
  const endBtn = makeButton('', 'End', 'End voice chat');
  endBtn.style.cssText = 'padding:12px 32px;border-radius:999px;border:0;' +
    'background:#e5484d;color:#fff;font-size:16px';

  screen.append(orb, status, caption, endBtn);
  document.body.append(screen);

  let calling = false;
  let replyTimer = 0;

  function show(icon, text) {
    orb.textContent = icon;
    status.textContent = text;
  }

  function hearYou() {
    if (!calling) return;
    stopSpeaking();
    caption.textContent = '';
    show('🎙️', 'Listening…');

    listen(
      (words) => { caption.textContent = words; },
      (words, problem) => {
        if (!calling) return;
        if (words) ask(words);
        else show('🎤', micProblem(problem) + ' Tap to speak.');
      }
    );
  }

  function ask(words) {
    const before = messages.querySelectorAll('.message.user').length;
    input.value = words;
    input.dispatchEvent(new Event('input'));
    sendBtn.disabled = false;
    sendBtn.click();

    // Not sent (no API key, or still busy): leave voice chat
    if (messages.querySelectorAll('.message.user').length === before) {
      endCall();
      return;
    }

    show('💭', 'Thinking…');
    replyTimer = setInterval(() => {
      const last = messages.lastElementChild;
      if (!last || !last.matches('.message.model:not(.typing-row)')) return;

      clearInterval(replyTimer);
      UI.stopTyping(); // show the whole reply now
      const bubble = last.querySelector('.bubble');
      caption.textContent = bubble.textContent;

      if (last.classList.contains('error')) {
        show('🎤', 'Something went wrong. Tap to try again.');
        return;
      }
      show('🔊', 'Speaking… tap to interrupt');
      say(bubble, hearYou);
    }, 300);
  }

  function startCall() {
    if (!supported()) return;
    stopMic();
    stopSpeaking();
    calling = true;
    screen.hidden = false;
    screen.style.display = 'flex';
    input.blur();
    hearYou();
  }

  function endCall() {
    calling = false;
    clearInterval(replyTimer);
    stopMic();
    stopSpeaking();
    screen.hidden = true;
    screen.style.display = 'none';
  }

  screen.style.display = 'none';
  callBtn.addEventListener('click', startCall);
  endBtn.addEventListener('click', endCall);
  orb.addEventListener('click', () => {
    if (status.textContent !== 'Thinking…') hearYou();
  });

  /* ---------- Mic button and language ---------- */
  micBtn.addEventListener('click', () => {
    if (!supported()) return;
    if (mic) {
      stopMic();
      return;
    }
    const before = input.value.trim();
    listen(
      (words) => {
        input.value = (before ? before + ' ' : '') + words;
        input.dispatchEvent(new Event('input'));
      },
      (words, problem) => {
        if (!words) UI.showToast(micProblem(problem));
      }
    );
    if (mic) micBtn.textContent = '⏹️';
  });

  langBtn.addEventListener('click', () => {
    stopMic();
    langIndex = (langIndex + 1) % LANGS.length;
    langBtn.textContent = LANGS[langIndex].label;
  });

  sendBtn.addEventListener('click', stopMic, true);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) stopMic();
  }, true);

  /* ---------- Listen buttons on replies ---------- */
  function addListenButtons() {
    if (!synth) return;
    messages.querySelectorAll('.message.model:not(.error)').forEach((row) => {
      const actions = row.querySelector('.message-actions');
      if (!actions || actions.querySelector('.speak-btn')) return;

      const button = makeButton('action-btn speak-btn', 'Listen', 'Listen to this reply');
      button.addEventListener('click', (event) => {
        event.stopPropagation(); // app.js must not treat it as Copy
        if (listenBtn === button) {
          stopSpeaking();
          return;
        }
        say(row.querySelector('.bubble'));
        listenBtn = button;
        button.textContent = 'Stop';
      });
      actions.append(button);
    });

    // Chat changed: stop reading the old one
    if (listenBtn && !listenBtn.isConnected) stopSpeaking();
  }

  new MutationObserver(addListenButtons)
    .observe(messages, { childList: true, subtree: true });
  addListenButtons();
})();
