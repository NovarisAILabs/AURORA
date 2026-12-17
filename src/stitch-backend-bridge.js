import React from "react";
import { createRoot } from "react-dom/client";
import { prepareAuroraChatUIResponse } from "./core/aurora-chat-ui-response-algorithm.js";
import { AuroraVisualProtocolBlock } from "./components/AuroraVisualResponse.jsx";
import "./components/AuroraVisualResponse.css";
import { resolveAuroraApiUrl } from './lib/aurora-api-config.js';

const API_ORIGIN = String(import.meta.env.VITE_AURORA_API_BASE_URL || 'https://aurora-api.schoolershubit5.workers.dev').trim().replace(/\/$/, '');
const API = (path) => resolveAuroraApiUrl(path, { baseUrl: API_ORIGIN });
const THREADS_KEY = 'aurora.stitch.threads.v1';
const MAX_THREADS = 40;
const MAX_MESSAGES = 20;
const PROVIDER_ALIASES = { claude: 'anthropic', grok: 'xai' };
const PROVIDER_LABELS = { auto: 'Auto-Route', openai: 'GPT', gemini: 'Gemini', anthropic: 'Claude', xai: 'Grok', groq: 'Groq', openrouter: 'OpenRouter' };
const $ = (id) => document.getElementById(id);
const state = { threads: readThreads(), activeId: null, messages: [], provider: 'auto', providers: [], health: null, controller: null, attachments: [], isStreaming: false, selectedVoice: 'Nova', searchController: null };
const visualRoots = new WeakMap();
function mountVisualBlocks(container, blocks = []) {
  if (!container) return;
  const previous = visualRoots.get(container) || [];
  previous.forEach((root) => { try { root.unmount(); } catch {} });
  container.replaceChildren();
  const roots = [];
  for (const block of Array.isArray(blocks) ? blocks.slice(0, 12) : []) {
    const host = document.createElement('div');
    host.className = 'aurora-live-visual-block min-w-0';
    container.appendChild(host);
    const root = createRoot(host);
    root.render(React.createElement(AuroraVisualProtocolBlock, { data: block }));
    roots.push(root);
  }
  visualRoots.set(container, roots);
}

function readThreads() {
  try { const value = JSON.parse(localStorage.getItem(THREADS_KEY) || '[]'); return Array.isArray(value) ? value.filter((t) => t && typeof t.id === 'string' && Array.isArray(t.messages)).slice(0, MAX_THREADS) : []; }
  catch { return []; }
}
function persistThreads() { try { localStorage.setItem(THREADS_KEY, JSON.stringify(state.threads.slice(0, MAX_THREADS))); } catch { /* Storage may be unavailable. */ } }
function makeId() { return globalThis.crypto?.randomUUID?.() || 'thread-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8); }
function escapeHtml(value) { return String(value ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
function markdown(value) {
  return escapeHtml(value).split('\n').map((line) => {
    if (/^###\s/.test(line)) return '<h3 class="font-semibold text-base mt-3">' + line.replace(/^###\s/, '') + '</h3>';
    if (/^##\s/.test(line)) return '<h2 class="font-semibold text-lg mt-3">' + line.replace(/^##\s/, '') + '</h2>';
    if (/^#\s/.test(line)) return '<h1 class="font-semibold text-xl mt-3">' + line.replace(/^#\s/, '') + '</h1>';
    if (/^\s*[-*]\s+/.test(line)) return '<li class="ml-5 list-disc">' + line.replace(/^\s*[-*]\s+/, '') + '</li>';
    if (/^\s*\d+\.\s+/.test(line)) return '<li class="ml-5 list-decimal">' + line.replace(/^\s*\d+\.\s+/, '') + '</li>';
    return line ? '<p class="leading-relaxed">' + line.replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold">$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-sm">$1</code>') + '</p>' : '';
  }).join('');
}
function setBusy(busy) {
  state.isStreaming = busy;
  $('send-btn')?.setAttribute('aria-label', busy ? 'Stop generating' : 'Send message');
  $('send-icon')?.classList.toggle('hidden', busy);
  $('stop-icon')?.classList.toggle('hidden', !busy);
}
function setStatus(message, error = false) {
  const status = $('voice-status');
  if (!status) return;
  status.hidden = !message; status.textContent = message || '';
  status.classList.toggle('text-light-error', error); status.classList.toggle('dark:text-dark-error', error);
}
function scrollToBottom() { const feed = $('chat-feed'); if (feed) feed.scrollTop = feed.scrollHeight; }
function revealChat() { $('welcome-screen')?.setAttribute('hidden', ''); $('messages-container')?.removeAttribute('hidden'); }
function appendUserMessage(content) {
  const item = document.createElement('div'); item.className = 'flex justify-end';
  const bubble = document.createElement('div');
  bubble.className = 'max-w-[82%] rounded-2xl bg-light-surface-container-high dark:bg-[#2F2F2F] text-light-on-surface dark:text-white px-4 py-2.5 text-body-lg leading-relaxed whitespace-pre-wrap break-words';
  bubble.textContent = content; item.appendChild(bubble); $('messages-container').appendChild(item);
}
function appendAssistantMessage() {
  const item = document.createElement('div'); item.className = 'flex items-start gap-3.5 group';
  item.innerHTML = `<div class="w-7 h-7 rounded-full bg-light-surface-container dark:bg-[#2F2F2F] border border-light-outline-variant dark:border-white/10 flex items-center justify-center shrink-0 mt-0.5"><i data-lucide="orbit" class="w-3.5 h-3.5 text-light-primary dark:text-dark-primary"></i></div><div class="flex-1 min-w-0 flex flex-col gap-3"><div class="thinking-pill inline-flex items-center gap-gutter-xs text-label-sm text-light-primary dark:text-dark-primary"><i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i><span>Connecting to AURORA…</span></div><div class="markdown-body text-[15.5px] leading-7 text-light-on-surface dark:text-dark-on-surface flex flex-col gap-2.5"></div><div class="aurora-visual-blocks flex flex-col gap-3"></div><div class="reply-actions flex items-center flex-wrap gap-1 pt-1 text-light-on-surface-variant dark:text-white/55"><button type="button" class="reply-copy-btn inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-light-surface-container-high dark:hover:bg-white/10 text-xs" title="Copy response"><i data-lucide="copy" class="w-3.5 h-3.5"></i><span>Copy</span></button><span class="provider-meta text-xs"></span></div></div>`;
  const body = item.querySelector('.markdown-body'), visuals = item.querySelector('.aurora-visual-blocks'), pill = item.querySelector('.thinking-pill');
  item.querySelector('.reply-copy-btn')?.addEventListener('click', () => navigator.clipboard?.writeText(body?.innerText || '').catch(() => {}));
  $('messages-container').appendChild(item);
  if (window.lucide?.createIcons) window.lucide.createIcons({ nodes: [item] });
  return { item, body, visuals, pill, meta: item.querySelector('.provider-meta') };
}
function ensureThread() {
  if (state.activeId) return state.threads.find((t) => t.id === state.activeId);
  const thread = { id: makeId(), title: 'New chat', updatedAt: Date.now(), messages: [] };
  state.activeId = thread.id; state.threads.unshift(thread); return thread;
}
function saveTurn(userText, result) {
  const thread = ensureThread(); thread.messages = state.messages.slice(-MAX_MESSAGES).map(({ image, document, media, ...message }) => message); thread.updatedAt = Date.now();
  if (thread.title === 'New chat') thread.title = userText.slice(0, 54) || 'New chat';
  thread.lastProvider = result?.provider || ''; persistThreads(); renderHistory();
}
function renderHistory() {
  const nav = $('history-nav'); if (!nav) return;
  const query = String($('history-search')?.value || '').trim().toLowerCase();
  const visibleThreads = state.threads.filter((t) => !query || t.title.toLowerCase().includes(query) || t.messages.some((m) => String(m.content || '').toLowerCase().includes(query)));
  if (!visibleThreads.length) { nav.innerHTML = '<p class="px-2 py-3 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">' + (query ? 'No matching conversations.' : 'Your conversations will appear here.') + '</p>'; return; }
  nav.innerHTML = visibleThreads.slice(0, MAX_THREADS).map((t) => `<div class="group flex items-center justify-between gap-1 px-gutter-sm py-1.5 rounded-md hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors"><button type="button" data-aurora-thread="${escapeHtml(t.id)}" class="flex-1 min-w-0 text-left flex items-center gap-gutter-sm text-body-md text-light-on-surface dark:text-dark-on-surface"><i data-lucide="message-square" class="w-3.5 h-3.5 shrink-0"></i><span class="truncate">${escapeHtml(t.title)}</span></button><button type="button" data-aurora-delete="${escapeHtml(t.id)}" aria-label="Delete conversation" class="hidden group-hover:flex p-1 text-light-on-surface-variant hover:text-light-error"><i data-lucide="trash-2" class="w-3 h-3"></i></button></div>`).join('');
  if (window.lucide?.createIcons) window.lucide.createIcons({ nodes: [nav] });
}
function loadThread(id) {
  const t = state.threads.find((item) => item.id === id); if (!t) return;
  state.activeId = t.id; state.messages = t.messages.slice(-MAX_MESSAGES);
  $('messages-container').innerHTML = ''; revealChat();
  for (const m of state.messages) {
    if (m.role === 'user') appendUserMessage(m.content);
    else { const row = appendAssistantMessage(); row.pill?.remove(); row.body.innerHTML = markdown(m.content); mountVisualBlocks(row.visuals, m.visualBlocks || []); row.meta.textContent = m.provider ? '· ' + (PROVIDER_LABELS[m.provider] || m.provider) : ''; }
  }
  scrollToBottom();
}
function currentProvider() { return state.provider === 'auto' ? undefined : (PROVIDER_ALIASES[state.provider] || state.provider); }
function readFileAsBase64(file) {
  return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || '').split(',')[1] || ''); reader.onerror = () => reject(new Error('Could not read the selected file.')); reader.readAsDataURL(file); });
}
async function collectAttachment() {
  const file = $('file-upload-input')?.files?.[0]; if (!file) return null;
  const mime = file.type || '';
  const kind = mime === 'application/pdf' ? 'document' : mime.startsWith('image/') ? 'image' : (mime.startsWith('audio/') || mime.startsWith('video/')) ? 'media' : '';
  if (!kind) throw new Error('Choose a PDF, image, audio or video file.');
  const limit = { document: 6_500_000, image: 4_500_000, media: 3_600_000 }[kind];
  if (file.size > limit) throw new Error('This attachment is larger than AURORA allows.');
  const data = await readFileAsBase64(file); state.attachments = [{ [kind]: { mimeType: mime, data } }];
  return { name: file.name, kind };
}
async function requestChat(messages, signal, onDelta = () => {}) {
  const style = ({ concise: 'concise', balanced: 'warm', detailed: 'teacher' })[$('settings-response-style')?.value || 'balanced'] || 'warm';
  const language = String($('settings-language')?.value || 'en-US');
  const payload = { messages: messages.slice(-MAX_MESSAGES), stream: true, profile: { assistantStyle: style, language }, ...(currentProvider() ? { preferredProvider: currentProvider() } : {}) };
  const response = await fetch(API('/api/chat'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal });
  const type = response.headers.get('content-type') || '';
  if (!response.ok) { const failure = await response.json().catch(() => ({})); throw new Error(failure.error || failure.message || 'AURORA could not complete this request (' + response.status + ').'); }
  if (!response.body || !type.includes('ndjson')) { const data = await response.json().catch(() => ({})); if (!data.reply) throw new Error(data.error || 'AURORA returned an empty response.'); onDelta(data.reply, data.reply); return data; }
  const reader = response.body.getReader(), decoder = new TextDecoder(); let buffer = '', full = '', meta = {};
  while (true) {
    const part = await reader.read(); if (part.done) break;
    buffer += decoder.decode(part.value, { stream: true }); const lines = buffer.split(/\r?\n/); buffer = lines.pop() || '';
    for (const line of lines) { if (!line.trim()) continue; let event; try { event = JSON.parse(line); } catch { continue; }
      if (event.type === 'delta' && typeof event.text === 'string') { full += event.text; onDelta(event.text, full); }
      else if (event.type === 'done') meta = event;
      else if (event.type === 'error') throw new Error(event.error || 'The response stream failed.');
    }
  }
  if (buffer.trim()) { const event = JSON.parse(buffer); if (event.type === 'done') meta = event; else if (event.type === 'error') throw new Error(event.error || 'The response stream failed.'); if (event.type === 'delta' && typeof event.text === 'string') { full += event.text; onDelta(event.text, full); } }
  if (!full.trim()) throw new Error('AURORA returned an empty response.');
  return { ...meta, reply: full };
}
async function sendPrompt(promptText) {
  const clean = String(promptText || '').trim(); if (!clean || state.isStreaming) return;
  const composer = $('composer-input');
  if (composer) { composer.value = ''; composer.dispatchEvent(new Event('input', { bubbles: true })); }
  revealChat(); appendUserMessage(clean);
  const attachment = state.attachments[0] || null; state.attachments = [];
  const fileInput = $('file-upload-input'); if (fileInput) fileInput.value = '';
  const chips = $('attachments-row'); if (chips) { chips.innerHTML = ''; chips.hidden = true; }
  const userMessage = { role: 'user', content: clean, ...(attachment || {}) }; state.messages.push(userMessage);
  ensureThread();
  const assistant = appendAssistantMessage(), controller = new AbortController(); state.controller = controller;
  setBusy(true); setStatus('AURORA is thinking…'); let full = '';
  try {
    const result = await requestChat(state.messages, controller.signal, (_delta, accumulated) => { full = accumulated; assistant.body.innerHTML = markdown(full); scrollToBottom(); });
    const prepared = prepareAuroraChatUIResponse(result.reply);
    assistant.body.innerHTML = markdown(prepared.text);
    mountVisualBlocks(assistant.visuals, prepared.visualBlocks);
    state.messages.push({ role: 'assistant', content: prepared.text, visualBlocks: prepared.visualBlocks, provider: result.provider || '' });
    assistant.pill?.remove(); assistant.meta.textContent = result.provider ? '· ' + (PROVIDER_LABELS[result.provider] || result.provider) : '';
    saveTurn(clean, result);
  } catch (error) {
    assistant.pill?.remove();
    if (error?.name === 'AbortError') assistant.body.textContent = full || 'Generation stopped.';
    else { assistant.body.textContent = error?.message || 'AURORA is temporarily unavailable. Please try again.'; assistant.body.classList.add('text-light-error', 'dark:text-dark-error'); }
  } finally { state.controller = null; setBusy(false); setStatus(''); scrollToBottom(); }
}
function stopGeneration() { state.controller?.abort(); }
function newChat() {
  state.controller?.abort(); state.activeId = null; state.messages = [];
  $('messages-container').innerHTML = ''; $('messages-container').setAttribute('hidden', '');
  $('welcome-screen')?.removeAttribute('hidden'); $('artifact-drawer')?.setAttribute('hidden', ''); $('drawer-toggle-btn')?.setAttribute('hidden', '');
}
function selectProvider(provider) {
  state.provider = provider; const label = PROVIDER_LABELS[provider] || provider;
  if ($('sidebar-model-label')) $('sidebar-model-label').textContent = label;
  if ($('header-model-name')) $('header-model-name').textContent = label;
  $('sidebar-model-menu')?.setAttribute('hidden', ''); $('sidebar-model-btn')?.setAttribute('aria-expanded', 'false');
}
async function loadProviderCatalog() {
  try {
    const response = await fetch(API('/api/providers'), { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Provider catalogue unavailable');
    const data = await response.json(); state.providers = Array.isArray(data.providers) ? data.providers : [];
    const configured = new Set(state.providers.filter((p) => p.configured).map((p) => p.id));
    document.querySelectorAll('.provider-option[data-provider]').forEach((button) => {
      const alias = PROVIDER_ALIASES[button.dataset.provider] || button.dataset.provider;
      const enabled = button.dataset.provider === 'auto' || configured.has(alias);
      button.disabled = !enabled; button.classList.toggle('opacity-40', !enabled); button.setAttribute('aria-disabled', String(!enabled));
    });
    document.querySelectorAll('#settings-providers-list [data-toggle-provider]').forEach((button) => {
      const alias = PROVIDER_ALIASES[button.dataset.toggleProvider] || button.dataset.toggleProvider;
      const enabled = configured.has(alias);
      button.disabled = true;
      button.setAttribute('aria-disabled', 'true');
      button.title = enabled ? 'Configured on AURORA server; provider credentials are managed server-side' : 'Not configured on the AURORA server';
      const badge = button.closest('.rounded-xl')?.querySelector('span.rounded-full');
      if (badge) {
        badge.textContent = enabled ? 'Configured on Worker' : 'Not configured';
        badge.className = enabled
          ? 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-light-success-container/70 dark:bg-dark-success-container/50 text-light-on-success-container dark:text-dark-on-success-container'
          : 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant';
      }
    });
  } catch (error) { setStatus('Backend connection unavailable', true); console.warn('[AURORA] Provider catalogue could not be loaded:', error); }
}
function handleFileSelection() {
  collectAttachment().then((file) => {
    if (!file) return; const row = $('attachments-row'); if (!row) return;
    row.hidden = false;
    row.innerHTML = '<span class="inline-flex items-center gap-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high px-3 py-1 text-xs">' + escapeHtml(file.name) + '<button type="button" id="aurora-remove-attachment" aria-label="Remove attachment">×</button></span>';
    $('aurora-remove-attachment')?.addEventListener('click', () => { state.attachments = []; if ($('file-upload-input')) $('file-upload-input').value = ''; row.innerHTML = ''; row.hidden = true; });
  }).catch((error) => setStatus(error.message, true));
}
function downloadExport(filename, content, mime) {
  const blob = new Blob([content], { type: mime + ';charset=utf-8' });
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
}
let speechRecognition = null;
function startSpeechInput(event) {
  event.preventDefault(); event.stopImmediatePropagation();
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) { setStatus('Speech input is not supported in this browser. You can type your message instead.', true); return; }
  if (speechRecognition) { speechRecognition.stop(); speechRecognition = null; return; }
  const recognition = new Speech(); speechRecognition = recognition;
  recognition.lang = navigator.language || 'en-US'; recognition.interimResults = true; recognition.continuous = false;
  setStatus('Listening… speak your message.');
  $('voice-btn')?.classList.add('text-light-primary', 'dark:text-dark-primary');
  recognition.onresult = (resultEvent) => {
    const text = Array.from(resultEvent.results).map((result) => result[0]?.transcript || '').join('');
    if ($('composer-input')) { $('composer-input').value = text; $('composer-input').dispatchEvent(new Event('input', { bubbles: true })); }
  };
  recognition.onerror = (errorEvent) => setStatus(errorEvent.error === 'not-allowed' ? 'Microphone permission was not granted.' : 'Speech input stopped. You can type your message instead.', true);
  recognition.onend = () => { speechRecognition = null; $('voice-btn')?.classList.remove('text-light-primary', 'dark:text-dark-primary'); setStatus(''); };
  try { recognition.start(); } catch { speechRecognition = null; setStatus('Could not start speech input. Try again or type your message.', true); }
}
function syncPluginAvailability(health) {
  const integrations = health?.integrations || {}, mcp = integrations.remoteMcp || {};
  const connectors = Array.isArray(mcp.connectors) ? mcp.connectors : [];
  const ready = (id) => connectors.some((item) => item.id === id && item.configured);
  const availability = {
    p1: true,
    p2: false,
    p3: false,
    p4: Boolean(integrations.adminCodeEditing),
    p5: Boolean(mcp.cloudflareBrowserRun?.configured || ready('playwright')),
    p6: Boolean(integrations.imageGeneration),
    p7: true,
    p8: false
  };
  document.querySelectorAll('[data-toggle-plugin]').forEach((button) => {
    const enabled = Boolean(availability[button.dataset.togglePlugin]);
    button.disabled = true;
    button.setAttribute('aria-checked', String(enabled));
    button.setAttribute('aria-disabled', 'true');
    button.title = enabled ? 'Available in this build; availability is controlled by the AURORA Worker.' : 'Not available from the current AURORA Worker configuration.';
    button.classList.toggle('opacity-50', !enabled);
    const thumb = button.querySelector('span');
    if (thumb) thumb.className = 'inline-block h-4 w-4 transform rounded-full bg-light-on-primary dark:bg-dark-on-primary transition-transform ' + (enabled ? 'translate-x-6' : 'translate-x-1');
    button.classList.toggle('bg-light-primary', enabled); button.classList.toggle('dark:bg-dark-primary', enabled);
  });
  const count = Object.values(availability).filter(Boolean).length;
  if ($('active-plugins-count')) $('active-plugins-count').textContent = count + ' Available Tools';
  if ($('sidebar-plugin-badge')) $('sidebar-plugin-badge').textContent = String(count);
  if ($('composer-plugins-count')) $('composer-plugins-count').textContent = count + ' tools';
}

function safeExternalUrl(value) {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; }
  catch { return ''; }
}
async function runExploreSearch() {
  const query = String($('explore-search')?.value || '').trim();
  if (query.length < 2) return;
  state.searchController?.abort();
  const controller = new AbortController(); state.searchController = controller;
  const grid = $('explore-templates-grid'); if (!grid) return;
  let panel = $('aurora-live-search-results');
  if (!panel) { panel = document.createElement('section'); panel.id = 'aurora-live-search-results'; panel.className = 'col-span-full flex flex-col gap-3'; grid.prepend(panel); }
  panel.replaceChildren();
  const heading = document.createElement('h3'); heading.className = 'font-title text-title-md'; heading.textContent = 'Live web results'; panel.appendChild(heading);
  const status = document.createElement('p'); status.className = 'text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'; status.textContent = 'Searching AURORA research…'; panel.appendChild(status);
  try {
    const response = await fetch(API('/api/search'), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, context: state.messages.slice(-4).map((message) => message.content || '').join(' ') }),
      signal: controller.signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Live search is unavailable.');
    const results = Array.isArray(data.results) ? data.results : [];
    panel.replaceChildren(heading);
    if (!results.length) { status.textContent = 'No live results were returned.'; panel.appendChild(status); return; }
    for (const result of results.slice(0, 8)) {
      const card = document.createElement('article'); card.className = 'rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-2';
      const title = document.createElement('h4'); title.className = 'font-medium'; title.textContent = String(result.title || 'Untitled result'); card.appendChild(title);
      const snippet = document.createElement('p'); snippet.className = 'text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'; snippet.textContent = String(result.snippet || result.text || ''); card.appendChild(snippet);
      const url = safeExternalUrl(result.url || result.link || '');
      if (url) { const link = document.createElement('a'); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.className = 'text-sm text-light-primary dark:text-dark-primary underline underline-offset-2'; link.textContent = result.domain || new URL(url).hostname; card.appendChild(link); }
      panel.appendChild(card);
    }
    if (data.source) { const source = document.createElement('p'); source.className = 'text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant'; source.textContent = 'Source: ' + String(data.source); panel.appendChild(source); }
  } catch (error) {
    if (error?.name !== 'AbortError') status.textContent = error?.message || 'Live search could not be completed.';
  } finally { if (state.searchController === controller) state.searchController = null; }
}
function renderLocalMemory() {
  const list = $('memory-list'); if (!list) return;
  list.replaceChildren();
  const heading = document.createElement('p'); heading.className = 'text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'; heading.textContent = 'Saved conversation history on this device'; list.appendChild(heading);
  if (!state.threads.length) { const empty = document.createElement('p'); empty.textContent = 'No conversations have been saved on this device yet.'; list.appendChild(empty); return; }
  for (const thread of state.threads.slice(0, 12)) { const item = document.createElement('div'); item.className = 'rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-3 py-2'; item.textContent = thread.title || 'Untitled conversation'; list.appendChild(item); }
}
let speechSynthesisVoice = null;
function chooseSpeechVoice(name) {
  state.selectedVoice = name;
  const voices = window.speechSynthesis?.getVoices?.() || [];
  const patterns = { Nova: /female|samantha|aria|jenny|zira/i, Orion: /male|daniel|david|guy|alex/i, Lyra: /female|samantha|aria|jenny|zira/i, Atlas: /male|daniel|david|guy|alex/i };
  speechSynthesisVoice = voices.find((voice) => patterns[name]?.test(voice.name)) || voices.find((voice) => voice.lang?.toLowerCase().startsWith((navigator.language || 'en').slice(0, 2).toLowerCase())) || voices[0] || null;
}
function speakIfEnabled(value) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance || !$('settings-panel-voice')?.querySelector('input[type=checkbox]')?.checked) return;
  const clean = String(value || '').replace(/```[\s\S]*?```/g, 'Code block omitted.').replace(/https?:\/\/\S+/g, 'link').slice(0, 3500);
  if (!clean.trim()) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.rate = Number($('speech-speed-slider')?.value || 1);
  if (speechSynthesisVoice) utterance.voice = speechSynthesisVoice;
  window.speechSynthesis.speak(utterance);
}

function install() {
  $('composer-form')?.addEventListener('submit', (event) => {
    if (state.controller) { event.preventDefault(); event.stopImmediatePropagation(); stopGeneration(); }
  }, true);
  $('send-btn')?.addEventListener('click', () => { if (state.controller) stopGeneration(); }, true);
  $('new-chat-btn')?.addEventListener('click', newChat, true);
  $('file-upload-input')?.addEventListener('change', handleFileSelection, true);
  $('history-search')?.addEventListener('input', renderHistory);
  $('clear-history-btn')?.addEventListener('click', (event) => {
    event.preventDefault(); event.stopImmediatePropagation();
    state.threads = []; state.activeId = null; state.messages = [];
    persistThreads(); renderHistory();
    $('messages-container')?.replaceChildren(); $('messages-container')?.setAttribute('hidden', '');
    $('welcome-screen')?.removeAttribute('hidden');
    setStatus('Conversation history cleared.');
  }, true);
  $('export-json-btn')?.addEventListener('click', () => downloadExport('aurora-conversations.json', JSON.stringify(state.threads, null, 2), 'application/json'));
  $('export-md-btn')?.addEventListener('click', () => downloadExport('aurora-conversations.md', state.threads.map((t) => '# ' + t.title + '\\n\\n' + t.messages.map((m) => '**' + (m.role === 'assistant' ? 'AURORA' : 'You') + ':**\\n\\n' + String(m.content || '')).join('\\n\\n')).join('\\n\\n---\\n\\n'), 'text/markdown'));
  $('voice-btn')?.addEventListener('click', startSpeechInput, true);
  $('explore-search')?.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); runExploreSearch(); } });
  $('siri-quick-ask-form')?.addEventListener('submit', async (event) => { event.preventDefault(); const input = $('siri-quick-ask-input'), query = String(input?.value || '').trim(); if (!query) return; if (input) input.value = ''; const status = $('siri-orb-status'); if (status) status.textContent = 'AURORA Ambient · Sending to live chat…'; $('siri-orb-trigger')?.setAttribute('data-orb-state', 'thinking'); await sendPrompt(query); if (status) status.textContent = 'AURORA Ambient · Request completed'; $('siri-orb-trigger')?.setAttribute('data-orb-state', 'idle'); });
  $('speech-speed-slider')?.addEventListener('input', (event) => { if ($('speech-speed-val')) $('speech-speed-val').textContent = Number(event.target.value).toFixed(2).replace(/0$/, '') + 'x'; });
  document.querySelectorAll('.voice-card[data-voice]').forEach((button) => button.addEventListener('click', () => { chooseSpeechVoice(button.dataset.voice); document.querySelectorAll('.voice-card').forEach((card) => { card.classList.remove('border-light-primary', 'dark:border-dark-primary', 'bg-light-primary/10', 'dark:bg-dark-primary/10'); card.classList.add('border-light-outline-variant', 'dark:border-dark-outline-variant', 'bg-light-surface-container-low', 'dark:bg-dark-surface-container-low'); }); button.classList.add('border-light-primary', 'dark:border-dark-primary', 'bg-light-primary/10', 'dark:bg-dark-primary/10'); setStatus('Device speech voice selected: ' + button.dataset.voice); }));
  if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = () => chooseSpeechVoice(state.selectedVoice);
  $('open-memory-modal-btn')?.addEventListener('click', renderLocalMemory, true);
  $('mcp-form')?.addEventListener('submit', (event) => { event.preventDefault(); event.stopImmediatePropagation(); let note = $('aurora-mcp-server-note'); if (!note) { note = document.createElement('p'); note.id = 'aurora-mcp-server-note'; note.className = 'text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'; $('mcp-form')?.appendChild(note); } note.textContent = 'Custom MCP registration is managed by the AURORA Worker configuration. This form cannot register a server yet, so no connection has been created.'; }, true);
  $('open-mcp-modal-btn')?.addEventListener('click', () => { let note = $('aurora-mcp-server-note'); if (!note) { note = document.createElement('p'); note.id = 'aurora-mcp-server-note'; note.className = 'text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'; $('mcp-form')?.appendChild(note); } note.textContent = 'Configured MCP connectors are read from the AURORA Worker. Custom server registration is not available in this build.'; }, true);
  document.addEventListener('click', (event) => { if (event.target.closest('.plugin-toggle-btn')) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
  $('history-nav')?.addEventListener('click', (event) => {
    const open = event.target.closest('[data-aurora-thread]'), remove = event.target.closest('[data-aurora-delete]');
    if (open) loadThread(open.dataset.auroraThread);
    if (remove) { state.threads = state.threads.filter((t) => t.id !== remove.dataset.auroraDelete); if (state.activeId === remove.dataset.auroraDelete) newChat(); persistThreads(); renderHistory(); }
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('.provider-option[data-provider]');
    if (button && !button.disabled) selectProvider(button.dataset.provider);
  }, true);
  renderHistory(); loadProviderCatalog();
  chooseSpeechVoice(state.selectedVoice);
  const pluginGrid = $('plugins-grid'); if (pluginGrid && window.MutationObserver) new MutationObserver(() => { if (state.health?.ok) syncPluginAvailability(state.health); }).observe(pluginGrid, { childList: true, subtree: true });
  fetch(API('/api/health')).then((r) => r.ok ? r.json() : null).then((health) => { if (health?.ok) { state.health = health; document.documentElement.dataset.auroraBackend = 'connected'; syncPluginAvailability(health); } }).catch(() => { document.documentElement.dataset.auroraBackend = 'unavailable'; });
}
window.__AURORA_BACKEND_BRIDGE__ = { sendPrompt, stopGeneration, newChat, selectProvider };
install();
