/* ==========================================================
   KODA | js/app.js
   Events and chat logic. Loads last.
   Needs: config, storage, highlight, markdown, api, ui
   ========================================================== */

'use strict';

(() => {
  const els = UI.els;

  let chats = Store.loadChats();
  let activeId = Store.getActiveChatId();
  let model = Store.getModel();
  let pending = null; // { chatId, controller } while waiting for Gemini

  /* ---------- Helpers ---------- */
  const findChat = (id) => chats.find((chat) => chat.id === id);
  const isBusy = () => pending !== null;

  function save() {
    if (!Store.saveChats(chats)) UI.showToast(CONFIG.ERRORS.STORAGE);
  }

  function setActive(id) {
    activeId = id;
    Store.setActiveChatId(id);
  }

  function refreshHistory() {
    UI.renderHistory(chats, activeId);
  }

  function renderActive() {
    const chat = findChat(activeId);
    let messages = chat ? chat.messages : [];
    const waiting = isBusy() && pending.chatId === activeId;
    const last = messages[messages.length - 1];

    // Page was closed before the reply came: offer Retry
    if (!waiting && last && last.role === 'user') {
      messages = [...messages, { role: 'model', text: 'No reply yet.', error: true }];
    }

    UI.setTitle(chat ? chat.title : CONFIG.NEW_CHAT_TITLE);
    UI.renderMessages(messages);
    if (waiting) UI.showTyping();
    UI.updateSendButton(isBusy());
    refreshHistory();
  }

  function hasKey() {
    if (Store.getApiKey()) return true;
    UI.showToast(CONFIG.ERRORS.MISSING_KEY);
    UI.openSettings('');
    return false;
  }

  /* ---------- Ask Gemini ---------- */
  // oldReply is kept if Regenerate fails
  async function requestReply(chat, oldReply) {
    const controller = new AbortController();
    pending = { chatId: chat.id, controller };
    renderActive();

    let reply;
    let failure = '';

    try {
      const text = await Api.send({
        apiKey: Store.getApiKey(),
        model,
        messages: chat.messages,
        signal: controller.signal
      });
      reply = { role: 'model', text };
    } catch (err) {
      if (err.code === 'ABORTED') {
        reply = null;
      } else {
        failure = err.name === 'ApiError' ? err.message : CONFIG.ERRORS.UNKNOWN;
        reply = oldReply || { role: 'model', text: failure, error: true };
      }
    }

    pending = null;
    UI.hideTyping();

    // The chat may have been deleted while waiting
    if (!reply || !findChat(chat.id)) {
      UI.updateSendButton(false);
      return;
    }

    chat.messages.push(reply);
    chat.updatedAt = Date.now();
    save();
    refreshHistory();
    UI.updateSendButton(false);
    if (failure && oldReply) UI.showToast(failure);

    if (chat.id !== activeId) return;

    if (failure) renderActive();
    else UI.typeMessage(reply, chat.messages.length - 1);
  }

  function sendMessage(value) {
    const text = String(value).trim();
    if (!text) return;

    if (isBusy()) {
      UI.showToast('Please wait for the current reply.');
      return;
    }

    if (!hasKey()) {
      // Keep the text so it is not lost
      els.messageInput.value = text;
      UI.resizeInput();
      UI.updateSendButton(false);
      return;
    }

    let chat = findChat(activeId);
    if (!chat) {
      chat = Store.createChat();
      chats.push(chat);
      setActive(chat.id);
    }

    if (!chat.messages.length) chat.title = Store.makeTitle(text);
    chat.messages.push({ role: 'user', text });
    chat.updatedAt = Date.now();
    save();

    els.messageInput.value = '';
    UI.resizeInput();
    requestReply(chat);
  }

  function regenerate() {
    const chat = findChat(activeId);
    if (!chat || !chat.messages.length) return;

    if (isBusy()) {
      UI.showToast('Please wait for the current reply.');
      return;
    }
    if (!hasKey()) return;

    let oldReply = null;
    const last = chat.messages[chat.messages.length - 1];

    if (last.role === 'model') {
      chat.messages.pop();
      if (!last.error) oldReply = last;
    }

    // Not saved yet, so a page reload keeps the old reply
    requestReply(chat, oldReply);
  }

  /* ---------- Chats ---------- */
  function newChat() {
    setActive('');
    renderActive();
    UI.closeSidebar();
    els.messageInput.focus();
  }

  function openChat(id) {
    if (!findChat(id)) return;
    setActive(id);
    renderActive();
    UI.closeSidebar();
  }

  function deleteChat(id) {
    const chat = findChat(id);
    if (!chat || !window.confirm('Delete "' + chat.title + '"?')) return;

    if (isBusy() && pending.chatId === id) pending.controller.abort();

    chats = chats.filter((item) => item.id !== id);
    save();

    if (id === activeId) {
      setActive('');
      renderActive();
    } else {
      refreshHistory();
    }
  }

  /* ---------- API key ---------- */
  function saveKey() {
    const key = els.apiKeyInput.value.trim();

    if (!key) {
      UI.showToast('Paste your API key first.');
      return;
    }
    if (!Store.setApiKey(key)) {
      UI.showToast(CONFIG.ERRORS.STORAGE);
      return;
    }

    UI.setKeyStatus(true);
    UI.closeSettings();
    UI.showToast('API key saved.');
  }

  function removeKey() {
    if (!Store.removeApiKey()) {
      UI.showToast(CONFIG.ERRORS.STORAGE);
      return;
    }

    UI.setKeyStatus(false);
    UI.closeSettings();
    UI.showToast('API key removed.');
  }

  /* ---------- Events: sidebar ---------- */
  els.menuBtn.addEventListener('click', UI.openSidebar);
  els.closeSidebarBtn.addEventListener('click', UI.closeSidebar);
  els.sidebarOverlay.addEventListener('click', UI.closeSidebar);
  els.newChatBtn.addEventListener('click', newChat);

  els.historyList.addEventListener('click', (event) => {
    const item = event.target.closest('.history-item');
    if (!item) return;

    if (event.target.closest('.history-delete')) deleteChat(item.dataset.id);
    else if (event.target.closest('.history-link')) openChat(item.dataset.id);
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > CONFIG.MOBILE_BREAKPOINT) UI.closeSidebar();
  });

  /* ---------- Events: settings ---------- */
  els.settingsBtn.addEventListener('click', () => {
    UI.openSettings(Store.getApiKey());
  });
  els.closeSettingsBtn.addEventListener('click', UI.closeSettings);
  els.toggleKeyBtn.addEventListener('click', UI.toggleKey);
  els.saveKeyBtn.addEventListener('click', saveKey);
  els.removeKeyBtn.addEventListener('click', removeKey);

  els.settingsModal.addEventListener('click', (event) => {
    if (event.target === els.settingsModal) UI.closeSettings();
  });

  els.apiKeyInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      saveKey();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!els.settingsModal.hidden) UI.closeSettings();
    UI.closeSidebar();
  });

  /* ---------- Events: model ---------- */
  els.modelSelect.addEventListener('change', () => {
    model = els.modelSelect.value;
    Store.setModel(model);
  });

  /* ---------- Events: composer ---------- */
  els.messageInput.addEventListener('input', () => {
    UI.resizeInput();
    UI.updateSendButton(isBusy());
  });

  els.messageInput.addEventListener('keydown', (event) => {
    // isComposing: still typing a letter with a Nepali keyboard etc.
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    sendMessage(els.messageInput.value);
  });

  els.sendBtn.addEventListener('click', () => {
    sendMessage(els.messageInput.value);
  });

  els.welcomeScreen.addEventListener('click', (event) => {
    const card = event.target.closest('.suggestion-card');
    if (card) sendMessage(card.dataset.prompt);
  });

  /* ---------- Events: message buttons ---------- */
  els.messages.addEventListener('click', (event) => {
    const codeButton = event.target.closest('.copy-code-btn');
    if (codeButton) {
      const code = codeButton.closest('.code-block').querySelector('pre code');
      UI.copyText(code.textContent, codeButton);
      return;
    }

    const action = event.target.closest('.action-btn');
    if (!action) return;

    if (action.dataset.action === 'regenerate') {
      regenerate();
      return;
    }

    const row = action.closest('.message');
    const chat = findChat(activeId);
    const msg = chat && chat.messages[Number(row.dataset.index)];
    if (msg) UI.copyText(msg.text, action);
  });

  /* ---------- Start ---------- */
  if (!findChat(activeId)) setActive('');
  UI.fillModels(model);
  UI.setKeyStatus(Boolean(Store.getApiKey()));
  UI.resizeInput();
  renderActive();
})();
