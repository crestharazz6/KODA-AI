/* ==========================================================
   KODA | js/storage.js
   Saves chats, API key and selected model in localStorage.
   Needs: config.js

   Chat shape:
   { id, title, createdAt, updatedAt,
     messages: [ { role: 'user' | 'model', text, error } ] }
   ========================================================== */

'use strict';

const Store = (() => {
  const KEYS = CONFIG.STORAGE_KEYS;

  /* ---------- Safe read / write ---------- */
  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (err) {
      return false;
    }
  }

  function remove(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch (err) {
      return false;
    }
  }

  /* ---------- Chats ---------- */
  function isValidMessage(msg) {
    return Boolean(msg) &&
      (msg.role === 'user' || msg.role === 'model') &&
      typeof msg.text === 'string';
  }

  function isValidChat(chat) {
    return Boolean(chat) &&
      typeof chat.id === 'string' &&
      typeof chat.title === 'string' &&
      Array.isArray(chat.messages);
  }

  function loadChats() {
    try {
      const data = JSON.parse(read(KEYS.CHATS) || '[]');
      if (!Array.isArray(data)) return [];

      return data.filter(isValidChat).map((chat) => ({
        ...chat,
        messages: chat.messages.filter(isValidMessage)
      }));
    } catch (err) {
      return [];
    }
  }

  // Keeps the newest chats. If storage is full, drops the oldest
  // ones until it fits. Returns false if nothing could be saved.
  function saveChats(chats) {
    const list = [...chats]
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, CONFIG.MAX_CHATS);

    while (list.length > 0) {
      if (write(KEYS.CHATS, JSON.stringify(list))) return true;
      if (list.length === 1) return false;
      list.pop();
    }

    return write(KEYS.CHATS, '[]');
  }

  function createId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function createChat() {
    const now = Date.now();
    return {
      id: createId(),
      title: CONFIG.NEW_CHAT_TITLE,
      createdAt: now,
      updatedAt: now,
      messages: []
    };
  }

  function makeTitle(text) {
    const clean = String(text).replace(/\s+/g, ' ').trim();
    if (!clean) return CONFIG.NEW_CHAT_TITLE;

    const chars = Array.from(clean); // does not cut emoji in half
    if (chars.length <= CONFIG.MAX_TITLE_LENGTH) return clean;

    return chars.slice(0, CONFIG.MAX_TITLE_LENGTH).join('').trim() + '…';
  }

  /* ---------- Active chat ---------- */
  function getActiveChatId() {
    return read(KEYS.ACTIVE_CHAT) || '';
  }

  function setActiveChatId(id) {
    return id ? write(KEYS.ACTIVE_CHAT, id) : remove(KEYS.ACTIVE_CHAT);
  }

  /* ---------- API key ---------- */
  function getApiKey() {
    return read(KEYS.API_KEY) || '';
  }

  function setApiKey(key) {
    const clean = String(key).trim();
    return clean ? write(KEYS.API_KEY, clean) : false;
  }

  function removeApiKey() {
    return remove(KEYS.API_KEY);
  }

  /* ---------- Selected model ---------- */
  function isKnownModel(id) {
    return CONFIG.MODELS.some((model) => model.id === id);
  }

  function getModel() {
    const saved = read(KEYS.MODEL);
    return isKnownModel(saved) ? saved : CONFIG.DEFAULT_MODEL;
  }

  function setModel(id) {
    return isKnownModel(id) ? write(KEYS.MODEL, id) : false;
  }

  return Object.freeze({
    loadChats,
    saveChats,
    createChat,
    makeTitle,
    getActiveChatId,
    setActiveChatId,
    getApiKey,
    setApiKey,
    removeApiKey,
    getModel,
    setModel
  });
})();
