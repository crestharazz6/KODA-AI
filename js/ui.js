/* ==========================================================
   KODA | js/ui.js
   Everything you see: messages, history, sidebar, settings
   popup, toast and typing effect.
   Needs: config.js, markdown.js
   ========================================================== */

'use strict';

const UI = (() => {
  const byId = (id) => document.getElementById(id);

  const els = Object.freeze({
    sidebar: byId('sidebar'),
    closeSidebarBtn: byId('closeSidebarBtn'),
    newChatBtn: byId('newChatBtn'),
    historyList: byId('historyList'),
    historyEmpty: byId('historyEmpty'),
    settingsBtn: byId('settingsBtn'),
    keyStatus: byId('keyStatus'),
    sidebarOverlay: byId('sidebarOverlay'),
    menuBtn: byId('menuBtn'),
    chatTitle: byId('chatTitle'),
    modelSelect: byId('modelSelect'),
    chatScroll: byId('chatScroll'),
    welcomeScreen: byId('welcomeScreen'),
    messages: byId('messages'),
    messageInput: byId('messageInput'),
    sendBtn: byId('sendBtn'),
    settingsModal: byId('settingsModal'),
    closeSettingsBtn: byId('closeSettingsBtn'),
    apiKeyInput: byId('apiKeyInput'),
    toggleKeyBtn: byId('toggleKeyBtn'),
    removeKeyBtn: byId('removeKeyBtn'),
    saveKeyBtn: byId('saveKeyBtn'),
    toast: byId('toast')
  });

  /* ---------- Small helpers ---------- */
  function create(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(className, text, label) {
    const node = create('button', className, text);
    node.type = 'button';
    if (label) node.setAttribute('aria-label', label);
    return node;
  }

  /* ---------- Scrolling ---------- */
  function isNearBottom() {
    const box = els.chatScroll;
    return box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  }

  function scrollToBottom() {
    els.chatScroll.scrollTop = els.chatScroll.scrollHeight;
  }

  /* ---------- Messages ---------- */
  function setWelcome(show) {
    els.welcomeScreen.hidden = !show;
    els.welcomeScreen.style.display = show ? '' : 'none';
  }

  function actionButton(action, text) {
    const node = button('action-btn', text);
    node.dataset.action = action;
    return node;
  }

  // index = position of the message inside the chat
  function createMessage(msg, index, isLast) {
    const isUser = msg.role === 'user';
    const row = create('div', 'message ' + (isUser ? 'user' : 'model'));
    row.dataset.index = String(index);

    if (isUser) {
      const bubble = create('div', 'bubble', msg.text);
      bubble.style.whiteSpace = 'pre-wrap';
      row.append(bubble);
      return row;
    }

    if (msg.error) row.classList.add('error');

    const avatar = create('div', 'avatar logo', 'K');
    avatar.setAttribute('aria-hidden', 'true');

    const body = create('div', 'message-body');
    const bubble = create('div', 'bubble');

    if (msg.error) bubble.textContent = msg.text;
    else bubble.innerHTML = Markdown.render(msg.text); // safe HTML

    const actions = create('div', 'message-actions');
    if (!msg.error) actions.append(actionButton('copy', 'Copy'));
    // Only the newest reply can be made again
    if (isLast) {
      actions.append(actionButton('regenerate', msg.error ? 'Retry' : 'Regenerate'));
    }

    body.append(bubble, actions);
    row.append(avatar, body);
    return row;
  }

  function renderMessages(messages) {
    stopTyping();
    els.messages.textContent = '';
    setWelcome(messages.length === 0);

    messages.forEach((msg, index) => {
      els.messages.append(createMessage(msg, index, index === messages.length - 1));
    });

    if (messages.length) scrollToBottom();
    else els.chatScroll.scrollTop = 0;
  }

  // Adds one message without redrawing the others
  function addMessage(msg, index) {
    els.messages.querySelectorAll('[data-action="regenerate"]')
      .forEach((node) => node.remove());

    setWelcome(false);
    const row = createMessage(msg, index, true);
    els.messages.append(row);
    scrollToBottom();
    return row;
  }

  /* ---------- 3 dot indicator ---------- */
  function showTyping() {
    hideTyping();
    setWelcome(false);

    const row = create('div', 'message model typing-row');
    const avatar = create('div', 'avatar logo', 'K');
    avatar.setAttribute('aria-hidden', 'true');

    const body = create('div', 'message-body');
    const dots = create('div', 'typing');
    dots.setAttribute('aria-label', 'KODA is typing');
    dots.append(create('span'), create('span'), create('span'));

    body.append(dots);
    row.append(avatar, body);
    els.messages.append(row);
    scrollToBottom();
  }

  function hideTyping() {
    const row = els.messages.querySelector('.typing-row');
    if (row) row.remove();
  }

  /* ---------- Typing effect ---------- */
  let finishTyping = null;

  // Shows the whole reply at once if typing is running
  function stopTyping() {
    if (finishTyping) finishTyping();
  }

  function typeMessage(msg, index) {
    stopTyping();

    const row = addMessage(msg, index);
    if (msg.error) return Promise.resolve();

    const bubble = row.querySelector('.bubble');
    const actions = row.querySelector('.message-actions');
    const chars = Array.from(msg.text);
    const step = Math.max(
      CONFIG.TYPING_CHARS_PER_STEP,
      Math.ceil(chars.length / CONFIG.TYPING_MAX_STEPS)
    );
    let shown = 0;
    let typed = '';
    let timer = 0;

    bubble.classList.add('is-typing');
    bubble.textContent = '';
    actions.hidden = true;
    actions.style.display = 'none';

    return new Promise((resolve) => {
      function finish() {
        clearTimeout(timer);
        finishTyping = null;
        const follow = isNearBottom();
        bubble.innerHTML = Markdown.render(msg.text);
        bubble.classList.remove('is-typing');
        actions.hidden = false;
        actions.style.display = '';
        if (follow) scrollToBottom();
        resolve();
      }

      function tick() {
        typed += chars.slice(shown, shown + step).join('');
        shown += step;

        if (shown >= chars.length) {
          finish();
          return;
        }

        const follow = isNearBottom(); // do not pull the user down
        bubble.innerHTML = Markdown.render(typed);
        if (follow) scrollToBottom();
        timer = setTimeout(tick, CONFIG.TYPING_INTERVAL_MS);
      }

      finishTyping = finish;
      tick();
    });
  }

  /* ---------- History ---------- */
  function renderHistory(chats, activeId) {
    els.historyList.textContent = '';
    const list = [...chats].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    list.forEach((chat) => {
      const item = create('li', 'history-item');
      item.dataset.id = chat.id;

      const open = button('history-link', chat.title);
      if (chat.id === activeId) {
        item.classList.add('active');
        open.setAttribute('aria-current', 'true');
      }

      const remove = button('history-delete', '✕', 'Delete chat: ' + chat.title);
      item.append(open, remove);
      els.historyList.append(item);
    });

    els.historyEmpty.hidden = list.length > 0;
    els.historyEmpty.style.display = list.length > 0 ? 'none' : '';
  }

  function setTitle(title) {
    els.chatTitle.textContent = title || CONFIG.NEW_CHAT_TITLE;
  }

  /* ---------- Model selector ---------- */
  function fillModels(selected) {
    els.modelSelect.textContent = '';

    CONFIG.MODELS.forEach((model) => {
      const option = create('option', '', model.label);
      option.value = model.id;
      els.modelSelect.append(option);
    });

    els.modelSelect.value = selected;
  }

  /* ---------- Text box ---------- */
  function resizeInput() {
    const box = els.messageInput;
    box.style.height = 'auto';
    if (!box.scrollHeight) return;

    const border = box.offsetHeight - box.clientHeight;
    const height = box.scrollHeight + border;
    box.style.height = Math.min(height, CONFIG.MAX_INPUT_HEIGHT) + 'px';
    box.style.overflowY = height > CONFIG.MAX_INPUT_HEIGHT ? 'auto' : 'hidden';
  }

  function updateSendButton(busy) {
    els.sendBtn.disabled = busy || !els.messageInput.value.trim();
  }

  /* ---------- Mobile sidebar ---------- */
  function openSidebar() {
    els.sidebar.classList.add('open');
    els.sidebarOverlay.hidden = false;
    els.menuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    els.sidebar.classList.remove('open');
    els.sidebarOverlay.hidden = true;
    els.menuBtn.setAttribute('aria-expanded', 'false');
  }

  /* ---------- Settings popup ---------- */
  function setKeyStatus(hasKey) {
    els.keyStatus.textContent = hasKey ? 'Key saved' : 'No key';
    els.keyStatus.classList.toggle('is-set', hasKey);
  }

  function hideKey() {
    els.apiKeyInput.type = 'password';
  }

  function openSettings(savedKey) {
    closeSidebar();
    hideKey();
    els.apiKeyInput.value = savedKey || '';
    els.removeKeyBtn.disabled = !savedKey;
    els.settingsModal.hidden = false;
    els.apiKeyInput.focus();
  }

  function closeSettings() {
    els.settingsModal.hidden = true;
    els.apiKeyInput.value = '';
    hideKey();
  }

  function toggleKey() {
    els.apiKeyInput.type =
      els.apiKeyInput.type === 'password' ? 'text' : 'password';
  }

  /* ---------- Toast ---------- */
  let toastTimer = 0;

  function showToast(text) {
    clearTimeout(toastTimer);
    els.toast.textContent = text;
    els.toast.classList.add('show');
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('show');
    }, CONFIG.TOAST_DURATION_MS);
  }

  /* ---------- Copy ---------- */
  function copyWithTextarea(text) {
    const area = create('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();

    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (err) {
      ok = false;
    }
    area.remove();
    return ok;
  }

  async function copyText(text, sourceButton) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch (err) {
      ok = copyWithTextarea(text);
    }

    if (!ok) {
      showToast('Could not copy.');
      return false;
    }

    if (sourceButton) {
      sourceButton.textContent = 'Copied!';
      setTimeout(() => {
        sourceButton.textContent = 'Copy';
      }, CONFIG.COPIED_LABEL_MS);
    }
    return true;
  }

  return Object.freeze({
    els,
    renderMessages,
    addMessage,
    showTyping,
    hideTyping,
    typeMessage,
    stopTyping,
    scrollToBottom,
    renderHistory,
    setTitle,
    fillModels,
    resizeInput,
    updateSendButton,
    openSidebar,
    closeSidebar,
    setKeyStatus,
    openSettings,
    closeSettings,
    toggleKey,
    showToast,
    copyText
  });
})();
