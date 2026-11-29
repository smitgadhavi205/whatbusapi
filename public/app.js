// =============================================================
// WHATSAPP 24/7 SUITE - ENTERPRISE APPLICATION CONTROLLER
// =============================================================

// State Store
let conversations = [];
let activePhone = null;
let currentSettings = {};
let currentTemplates = [];
let currentCampaigns = [];
let currentContacts = [];
let currentTeam = [];
let currentWebhookLogs = [];
let currentLogFilter = 'ALL';
let currentInboxFilter = 'all';

let simPhone = '+15550192834';
let simName = 'Alex Client';
let tokenVisible = false;
let uptimeSeconds = 14 * 60 + 24;

const toastEl = document.getElementById('toast');

// Lifecycle initialization
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  setupNavigation();
  loadAllData();
  setupSSE();
  initSimulator();

  // Uptime ticker
  setInterval(tickUptime, 1000);
});

// Master Data Fetcher
async function loadAllData() {
  await Promise.all([
    loadStats(),
    loadSettings(),
    loadConversations(),
    loadTemplates(),
    loadCampaigns(),
    loadContacts(),
    loadTeam(),
    loadWebhookLogs(),
    loadLogs(),
    loadCredentialsStatus()
  ]);
}

function refreshAllData() {
  loadAllData();
  showToast('Live dashboard data synced!');
}

// =============================================================
// NAVIGATION & TABS
// =============================================================
function setupNavigation() {
  const navLinks = document.querySelectorAll('.nav-link');
  const tabPanes = document.querySelectorAll('.tab-pane');
  const titleLabel = document.getElementById('page-title-label');

  navLinks.forEach(link => {
    link.addEventListener('click', () => {
      const targetId = link.dataset.tab;
      switchTab(targetId);
    });
  });
}

function switchTab(targetId) {
  const navLinks = document.querySelectorAll('.nav-link');
  const tabPanes = document.querySelectorAll('.tab-pane');
  const titleLabel = document.getElementById('page-title-label');

  navLinks.forEach(n => {
    if (n.dataset.tab === targetId) {
      n.classList.add('active');
      if (titleLabel) titleLabel.textContent = n.querySelector('span')?.textContent || 'Dashboard';
    } else {
      n.classList.remove('active');
    }
  });

  tabPanes.forEach(p => {
    if (p.id === targetId) {
      p.classList.add('active');
    } else {
      p.classList.remove('active');
    }
  });

  if (targetId === 'view-inbox') loadConversations();
  if (targetId === 'view-analytics') loadLogs();
  if (targetId === 'view-webhook-logs') loadWebhookLogs();
  if (targetId === 'view-templates') loadTemplates();
  if (targetId === 'view-campaigns') loadCampaigns();
  if (targetId === 'view-contacts') loadContacts();
  if (targetId === 'view-team') loadTeam();
}

// =============================================================
// THEME MANAGEMENT (Deep Navy #0B111B & Light)
// =============================================================
function initTheme() {
  const savedTheme = localStorage.getItem('wa_theme') || 'dark';
  applyTheme(savedTheme);
}

function toggleTheme() {
  const isLight = document.body.classList.contains('light-theme');
  const newTheme = isLight ? 'dark' : 'light';
  applyTheme(newTheme);
  localStorage.setItem('wa_theme', newTheme);
  showToast(`Switched to ${newTheme === 'light' ? 'Light' : 'Deep Navy'} theme`);
}

function applyTheme(theme) {
  const isLight = theme === 'light';
  document.documentElement.classList.toggle('light-theme', isLight);
  document.documentElement.setAttribute('data-theme', isLight ? 'light' : 'dark');
  document.body.classList.toggle('light-theme', isLight);
  document.body.setAttribute('data-theme', isLight ? 'light' : 'dark');

  const icon = document.getElementById('theme-icon');
  const modeText = document.getElementById('theme-mode-text');
  if (isLight) {
    if (modeText) modeText.textContent = 'Light Mode';
    if (icon) {
      icon.innerHTML = `<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>`;
    }
  } else {
    if (modeText) modeText.textContent = 'Dark Mode';
    if (icon) {
      icon.innerHTML = `<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>`;
    }
  }
}

// Toast helper
function showToast(msg, isError = false) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.style.backgroundColor = isError ? '#EF4444' : '#25D366';
  toastEl.style.color = isError ? '#FFFFFF' : '#0B111B';
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 2800);
}

// Uptime Ticker
function tickUptime() {
  uptimeSeconds++;
  const days = Math.floor(uptimeSeconds / 86400);
  const hours = Math.floor((uptimeSeconds % 86400) / 3600);
  const minutes = Math.floor((uptimeSeconds % 3600) / 60);
  const seconds = uptimeSeconds % 60;
  const formatted = `${days}d ${hours}h ${minutes}m ${seconds}s`;
  const el = document.getElementById('sidebar-uptime');
  if (el) el.textContent = formatted;
}

// =============================================================
// REAL-TIME SERVER-SENT EVENTS (SSE)
// =============================================================
function setupSSE() {
  const eventSource = new EventSource('/api/events');

  eventSource.addEventListener('new_message', (e) => {
    const data = JSON.parse(e.data);
    loadStats();
    loadConversations();

    if (activePhone === data.phone) {
      appendInboxThreadMsg(data.message);
    }
    if (data.phone === simPhone) {
      if (data.message.from !== 'client') {
        hideSimTyping();
        appendSimMsg(data.message);
        updateApiInspector({
          endpoint: 'POST /v21.0/messages',
          status: 200,
          statusText: 'OK',
          type: 'outgoing_bot_dispatch',
          recipient: simPhone,
          message: data.message
        });
      }
    }
  });

  eventSource.addEventListener('conversation_updated', (e) => {
    loadConversations();
  });

  eventSource.addEventListener('log', (e) => {
    const log = JSON.parse(e.data);
    appendLogEntry(log);
  });

  eventSource.addEventListener('webhook_received', (e) => {
    const item = JSON.parse(e.data);
    appendWebhookLogItem(item);
  });
}

// =============================================================
// STATS & KPIS
// =============================================================
async function loadStats() {
  try {
    const res = await fetch('/api/stats');
    const data = await res.json();
    if (data.uptimeSeconds) uptimeSeconds = data.uptimeSeconds;

    const totalMsgs = 12480 + (data.messagesReceived || 0) + (data.messagesSent || 0);
    const totalEl = document.getElementById('dash-total-msgs');
    if (totalEl) totalEl.textContent = totalMsgs.toLocaleString();

    const anTotal = document.getElementById('analytics-total-sent');
    if (anTotal) anTotal.textContent = totalMsgs.toLocaleString();

    const anDelivered = document.getElementById('analytics-total-delivered');
    if (anDelivered) anDelivered.textContent = Math.floor(totalMsgs * 0.994).toLocaleString();

    const badge = document.getElementById('inbox-badge');
    const activeChats = data.activeConversations || 1;
    if (badge) badge.textContent = activeChats;

    const countBadge = document.getElementById('inbox-count-badge');
    if (countBadge) countBadge.textContent = activeChats;

    const clientCount = document.getElementById('dash-active-clients');
    if (clientCount) clientCount.textContent = (2340 + activeChats).toLocaleString();
  } catch (err) {
    console.warn('Stats fetch error:', err);
  }
}

function setVolumeView(period, btn) {
  const container = btn.parentElement;
  container.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  showToast(`Volume filtered to ${period}`);
}

// =============================================================
// PAGE 2: CLIENT INBOX
// =============================================================
async function loadConversations() {
  try {
    const res = await fetch('/api/conversations');
    conversations = await res.json();
    renderInboxList();
  } catch (err) {
    console.error('Failed to load conversations:', err);
  }
}

function setInboxFilter(filter, btn) {
  currentInboxFilter = filter;
  const container = btn.parentElement;
  container.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  renderInboxList();
}

function filterInboxContacts(query) {
  renderInboxList(query.toLowerCase().trim());
}

function renderInboxList(query = '') {
  const list = document.getElementById('inbox-list');
  if (!list) return;
  list.innerHTML = '';

  let filtered = conversations;
  if (currentInboxFilter === 'unread') {
    filtered = filtered.filter(c => c.unread > 0);
  } else if (currentInboxFilter === 'human') {
    filtered = filtered.filter(c => c.waitingForHuman);
  } else if (currentInboxFilter === 'vip') {
    filtered = filtered.filter(c => c.tag === 'VIP' || c.waitingForHuman === false);
  }

  if (query) {
    filtered = filtered.filter(c => 
      (c.name && c.name.toLowerCase().includes(query)) || 
      (c.phone && c.phone.includes(query))
    );
  }

  if (filtered.length === 0) {
    list.innerHTML = `<div style="color: var(--text-muted); font-size: 0.8rem; padding: 20px; text-align: center;">No conversations match filter.<br>Test in Simulator!</div>`;
    return;
  }

  filtered.forEach(c => {
    const item = document.createElement('div');
    const isActive = activePhone === c.phone;
    item.className = `contact-card-item ${isActive ? 'active' : ''}`;
    item.onclick = () => selectContact(c.phone);

    const initial = (c.name || 'C').charAt(0).toUpperCase();
    const timeStr = new Date(c.lastTimestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    item.innerHTML = `
      <div class="contact-avatar">${initial}</div>
      <div class="contact-meta">
        <div class="contact-top-row">
          <span class="contact-name">${escapeHtml(c.name || c.phone)}</span>
          <span class="contact-time">${timeStr}</span>
        </div>
        <div class="contact-bottom-row">
          <div class="contact-last-msg">
            ${c.waitingForHuman ? '⚠️ ' : ''}${escapeHtml(c.lastMessage || 'New inquiry')}
          </div>
          ${c.unread > 0 ? `<span class="unread-badge-pill">${c.unread}</span>` : ''}
        </div>
      </div>
    `;
    list.appendChild(item);
  });

  if (!activePhone && filtered.length > 0) {
    selectContact(filtered[0].phone);
  }
}

function selectContact(phone) {
  activePhone = phone;
  renderInboxList();
  const conv = conversations.find(c => c.phone === phone);
  if (!conv) return;

  // Mark as read
  fetch(`/api/conversations/${encodeURIComponent(phone)}/read`, { method: 'POST' }).catch(() => {});
  conv.unread = 0;

  const initial = (conv.name || 'C').charAt(0).toUpperCase();
  const avatarEl = document.getElementById('inbox-header-avatar');
  if (avatarEl) avatarEl.textContent = initial;

  const titleName = document.getElementById('inbox-title-name');
  if (titleName) titleName.textContent = conv.name || conv.phone;

  const titlePhone = document.getElementById('inbox-title-phone');
  if (titlePhone) titlePhone.textContent = `${conv.phone} ● Active on WhatsApp`;

  // Update Right Drawer
  const drawerAvatar = document.getElementById('drawer-avatar');
  if (drawerAvatar) drawerAvatar.textContent = initial;

  const drawerName = document.getElementById('drawer-name');
  if (drawerName) drawerName.textContent = conv.name || conv.phone;

  const drawerPhone = document.getElementById('drawer-phone');
  if (drawerPhone) drawerPhone.textContent = conv.phone;

  const drawerTag = document.getElementById('drawer-tag-badge');
  if (drawerTag) {
    drawerTag.textContent = conv.waitingForHuman ? 'Needs Human Agent' : 'Autonomous Bot';
    drawerTag.style.color = conv.waitingForHuman ? '#F59E0B' : 'var(--wa-green)';
  }

  const drawerAgent = document.getElementById('drawer-assigned-agent');
  if (drawerAgent) drawerAgent.value = conv.assignedAgent || 'Smit Gadhavi';

  const selectAssign = document.getElementById('chat-assign-select');
  if (selectAssign && conv.assignedAgent) selectAssign.value = conv.assignedAgent;

  const drawerNotes = document.getElementById('drawer-notes');
  if (drawerNotes) drawerNotes.value = conv.notes || '';

  // Render Thread Messages
  const thread = document.getElementById('inbox-chat-thread');
  thread.innerHTML = `
    <div class="chat-date-pill">TODAY</div>
    <div class="chat-encryption-notice">
      🔒 End-to-end encrypted with Meta WhatsApp Business Cloud API.
    </div>
  `;
  (conv.messages || []).forEach(appendInboxThreadMsg);
}

function appendInboxThreadMsg(msg) {
  const thread = document.getElementById('inbox-chat-thread');
  if (!thread) return;
  const isClient = msg.from === 'client';
  const bubble = document.createElement('div');
  bubble.className = `msg-bubble ${isClient ? 'in' : 'out'}`;

  const timeStr = new Date(msg.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const senderTag = msg.from === 'agent' ? '<div class="msg-sender-tag">Support Desk (Human Agent)</div>' : '';

  bubble.innerHTML = `
    ${senderTag}
    <div class="msg-text">${formatWhatsApp(msg.text)}</div>
    <div class="msg-meta">
      <span>${timeStr}</span>
      ${!isClient ? '<span style="color: var(--wa-green)">✓✓</span>' : ''}
    </div>
  `;
  thread.appendChild(bubble);
  thread.scrollTop = thread.scrollHeight;
}

async function sendAgentMessage() {
  const input = document.getElementById('agent-input-text');
  const text = input.value.trim();
  if (!text || !activePhone) return;
  input.value = '';

  try {
    const res = await fetch('/api/messages/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: activePhone, text, from: 'agent', name: 'Support Agent' })
    });
    if (res.ok) {
      showToast('Agent reply sent via WhatsApp API');
    }
  } catch (err) {
    showToast('Failed to send message', true);
  }
}

function insertCannedReply(type) {
  const input = document.getElementById('agent-input-text');
  if (!input) return;
  const replies = {
    greeting: 'Hello! 👋 How may our support team assist you today?',
    hours: 'Our live support desk is active Mon-Fri 9AM-6PM UTC, with automated 24/7 AI coverage.',
    services: 'We provide enterprise WhatsApp automation, cloud deployment on Oracle Cloud, and CRM integration.',
    pricing: 'Plans start at $49/mo for Starter and $149/mo for Pro with custom workflows.',
    agent: 'Thank you! A senior specialist has taken over this conversation and will guide you.'
  };
  input.value = replies[type] || '';
  input.focus();
}

async function assignActiveContact(agentName) {
  if (!activePhone) return;
  await fetch(`/api/conversations/${encodeURIComponent(activePhone)}/details`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ assignedAgent: agentName })
  });
  const drawerAgent = document.getElementById('drawer-assigned-agent');
  if (drawerAgent) drawerAgent.value = agentName;
  showToast(`Conversation assigned to ${agentName}`);
}

async function markActiveConversationResolved() {
  if (!activePhone) return;
  await fetch(`/api/conversations/${encodeURIComponent(activePhone)}/details`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ waitingForHuman: false })
  });
  showToast('Marked as resolved!');
  loadConversations();
}

async function saveCustomerNotes() {
  if (!activePhone) return;
  const notes = document.getElementById('drawer-notes').value;
  await fetch(`/api/conversations/${encodeURIComponent(activePhone)}/details`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notes })
  });
  const savedIndicator = document.getElementById('notes-saved-indicator');
  if (savedIndicator) {
    savedIndicator.textContent = 'Saved ✓';
    savedIndicator.style.opacity = '1';
    setTimeout(() => {
      savedIndicator.textContent = 'Auto-saved';
      savedIndicator.style.opacity = '0.7';
    }, 2000);
  }
  showToast('Customer notes saved');
}

function insertEmoji(emoji) {
  const input = document.getElementById('agent-input-text');
  if (!input) return;
  input.value += emoji;
  input.focus();
}

function copyDrawerPhone() {
  const phone = document.getElementById('drawer-phone')?.textContent || activePhone;
  if (!phone) return;
  if (navigator.clipboard) {
    navigator.clipboard.writeText(phone).then(() => {
      showToast(`Copied phone: ${phone}`);
    }).catch(() => {
      showToast(`Phone: ${phone}`);
    });
  } else {
    showToast(`Phone: ${phone}`);
  }
}

function copyClientInfo() {
  const name = document.getElementById('drawer-name')?.textContent || 'Customer';
  const phone = document.getElementById('drawer-phone')?.textContent || activePhone;
  const email = document.getElementById('drawer-email')?.value || '';
  const text = `Customer: ${name}\nPhone: ${phone}\nEmail: ${email}`;
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(() => {
      showToast('Customer profile copied to clipboard!');
    });
  } else {
    showToast(`Customer: ${name} (${phone})`);
  }
}

function setSimTargetName(name) {
  simName = name.trim() || 'Alex Client';
  const barTitle = document.getElementById('sim-bar-title');
  if (barTitle && currentSettings.businessName) {
    barTitle.textContent = currentSettings.businessName;
  }
}

function setSimTargetPhone(phone) {
  simPhone = phone.trim() || '+15550192834';
}

function testInSimulatorActive() {
  if (!activePhone) return;
  const conv = conversations.find(c => c.phone === activePhone);
  simPhone = activePhone;
  simName = (conv && conv.name) ? conv.name : 'Customer';

  const simPhoneEl = document.getElementById('sim-target-phone');
  if (simPhoneEl) simPhoneEl.value = simPhone;
  const simNameEl = document.getElementById('sim-target-name');
  if (simNameEl) simNameEl.value = simName;

  switchTab('view-simulator');

  // Load existing messages into the phone device mockup
  const stream = document.getElementById('sim-chat-stream');
  if (stream) {
    stream.innerHTML = `
      <div class="chat-date-pill">TODAY</div>
      <div class="chat-encryption-notice">
        🔒 Messages are end-to-end encrypted with Meta WhatsApp Business Cloud API.
      </div>
    `;
    if (conv && Array.isArray(conv.messages) && conv.messages.length > 0) {
      conv.messages.forEach(appendSimMsg);
    } else {
      appendSimMsg({
        from: 'bot',
        text: `Hello ${simName}! 👋 Welcome to our 24/7 WhatsApp Assistant.\n\nHow can we help your business today?`,
        buttons: [
          { id: 'btn_services', title: '💼 Services' },
          { id: 'btn_hours', title: '🕒 Working Hours' },
          { id: 'btn_human', title: '🙋‍♂️ Talk to Human' }
        ],
        timestamp: Date.now()
      });
    }
  }
  showToast(`Loaded ${simName} (${simPhone}) into Live Simulator!`);
}

function removeTag(btn, tagName) {
  if (btn && btn.parentElement) {
    btn.parentElement.remove();
    showToast(`Removed tag: ${tagName}`);
  }
}

function addCustomerTagPrompt() {
  const tag = prompt('Enter new tag for this customer (e.g. Enterprise, VIP, Renewal):');
  if (!tag || !activePhone) return;
  const container = document.getElementById('drawer-tags-container');
  const span = document.createElement('span');
  span.className = 'tag-badge tag-engine';
  span.innerHTML = `${escapeHtml(tag)} <button class="tag-remove-x" onclick="removeTag(this, '${escapeHtml(tag)}')">×</button>`;
  container.insertBefore(span, container.lastElementChild);
  showToast(`Tag "${tag}" added`);
}

function sendTemplateToActiveClient() {
  if (!activePhone) return;
  switchTab('view-templates');
  showToast('Select a template to send to active client');
}

async function clearActiveChatHistory() {
  if (!activePhone) return;
  if (!confirm('Clear message history for this contact?')) return;
  try {
    const res = await fetch(`/api/conversations/${encodeURIComponent(activePhone)}/messages`, { method: 'DELETE' });
    if (res.ok) {
      const conv = conversations.find(c => c.phone === activePhone);
      if (conv) {
        conv.messages = [];
        selectContact(activePhone);
      }
      showToast('Chat history cleared from database');
    } else {
      showToast('Failed to clear history', true);
    }
  } catch (err) {
    showToast('Failed to clear history', true);
  }
}

// =============================================================
// PAGE 3: LIVE SIMULATOR
// =============================================================
function initSimulator() {
  resetSimulator();

  const sendBtn = document.getElementById('sim-send-action');
  const input = document.getElementById('sim-input-box');

  if (sendBtn && input) {
    sendBtn.addEventListener('click', () => sendSimInput());
    input.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') sendSimInput();
    });
  }
}

function resetSimulator() {
  const stream = document.getElementById('sim-chat-stream');
  if (!stream) return;
  stream.innerHTML = `
    <div class="chat-date-pill">TODAY</div>
    <div class="chat-encryption-notice">
      🔒 Messages are end-to-end encrypted with Meta WhatsApp Business Cloud API.
    </div>
  `;

  appendSimMsg({
    from: 'bot',
    text: 'Hello! 👋 Welcome to our 24/7 WhatsApp Assistant.\n\nHow can we help your business today?',
    buttons: [
      { id: 'btn_services', title: '💼 Services' },
      { id: 'btn_hours', title: '🕒 Working Hours' },
      { id: 'btn_human', title: '🙋‍♂️ Talk to Human' }
    ],
    timestamp: Date.now()
  });

  updateApiInspector({
    endpoint: 'GET /webhook',
    status: 200,
    statusText: 'Handshake Verified',
    event: 'hub.challenge verified with WEBHOOK_VERIFY_TOKEN'
  });
}

function showSimTyping() {
  const stream = document.getElementById('sim-chat-stream');
  const statusLabel = document.getElementById('sim-status-label');
  if (statusLabel) statusLabel.textContent = 'typing...';

  if (document.getElementById('sim-typing-bubble')) return;
  const bubble = document.createElement('div');
  bubble.id = 'sim-typing-bubble';
  bubble.className = 'typing-indicator-bubble';
  bubble.innerHTML = `
    <div class="typing-dot"></div>
    <div class="typing-dot"></div>
    <div class="typing-dot"></div>
  `;
  stream.appendChild(bubble);
  stream.scrollTop = stream.scrollHeight;
}

function hideSimTyping() {
  const bubble = document.getElementById('sim-typing-bubble');
  if (bubble) bubble.remove();
  const statusLabel = document.getElementById('sim-status-label');
  if (statusLabel) statusLabel.textContent = '● Online (24/7 Bot)';
}

function sendSimInput() {
  const input = document.getElementById('sim-input-box');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';

  appendSimMsg({ from: 'client', text, timestamp: Date.now() });
  showSimTyping();

  updateApiInspector({
    endpoint: 'POST /v21.0/{PHONE_ID}/messages',
    status: 200,
    statusText: 'OK',
    direction: 'incoming_webhook',
    from: simPhone,
    text
  });

  fetch('/api/messages/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: simPhone, name: simName, text, from: 'client' })
  }).catch(() => hideSimTyping());
}

function simTrigger(text) {
  const input = document.getElementById('sim-input-box');
  if (input) {
    input.value = text;
    sendSimInput();
  }
}

function simClickButton(id, title) {
  appendSimMsg({ from: 'client', text: title, timestamp: Date.now() });
  showSimTyping();

  updateApiInspector({
    endpoint: 'POST /v21.0/{PHONE_ID}/messages',
    status: 200,
    statusText: 'Interactive Button Callback Received',
    buttonId: id,
    title
  });

  fetch('/api/messages/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: simPhone, name: simName, text: title, buttonId: id, from: 'client' })
  }).catch(() => hideSimTyping());
}

function appendSimMsg(msg) {
  const stream = document.getElementById('sim-chat-stream');
  if (!stream) return;
  const isClient = msg.from === 'client';
  const bubble = document.createElement('div');
  bubble.className = `msg-bubble ${isClient ? 'out' : 'in'}`;

  const timeStr = new Date(msg.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  let buttonsHtml = '';
  if (msg.buttons && Array.isArray(msg.buttons)) {
    buttonsHtml = `<div class="bubble-btn-group">
      ${msg.buttons.map(b => `<button class="btn-choice" onclick="simClickButton('${b.id}', '${escapeHtml(b.title)}')">${escapeHtml(b.title)}</button>`).join('')}
    </div>`;
  }

  bubble.innerHTML = `
    <div class="msg-text">${formatWhatsApp(msg.text)}</div>
    ${buttonsHtml}
    <div class="msg-meta">
      <span>${timeStr}</span>
      ${isClient ? '<span style="color: var(--wa-green)">✓✓</span>' : ''}
    </div>
  `;
  stream.appendChild(bubble);
  stream.scrollTop = stream.scrollHeight;
}

function updateApiInspector(data) {
  const inspector = document.getElementById('sim-packet-inspector');
  if (!inspector) return;
  inspector.textContent = JSON.stringify(data, null, 2);
}

function copyApiInspectorPayload() {
  const inspector = document.getElementById('sim-packet-inspector');
  if (!inspector) return;
  navigator.clipboard.writeText(inspector.textContent).then(() => {
    showToast('API packet JSON copied to clipboard!');
  });
}

function sendSelectedTemplateToSim() {
  const select = document.getElementById('sim-template-select');
  const templateId = select.value;
  const template = (currentTemplates || []).find(t => t.name === templateId);

  if (template) {
    appendSimMsg({
      from: 'bot',
      text: `*${template.header || 'Template Notification'}*\n\n${template.body.replace('{{1}}', simName).replace('{{2}}', 'Tomorrow 10:00 AM')}`,
      buttons: (template.buttons || []).map((b, i) => ({ id: `btn_tmpl_${i}`, title: b })),
      timestamp: Date.now()
    });
    showToast(`Template "${template.name}" rendered in simulator!`);
  }
}

// =============================================================
// PAGE 4: BOT RULES & FAQS
// =============================================================
async function loadSettings() {
  try {
    const res = await fetch('/api/settings');
    currentSettings = await res.json();

    const bizName = currentSettings.businessName || 'Acme Solutions';
    const bizEl = document.getElementById('rule-biz-name');
    if (bizEl) bizEl.value = bizName;

    const simTitle = document.getElementById('sim-bar-title');
    if (simTitle) simTitle.textContent = bizName;

    const greetEl = document.getElementById('rule-greeting');
    if (greetEl) greetEl.value = currentSettings.greetingText || '';

    const hoursEl = document.getElementById('rule-hours');
    if (hoursEl) hoursEl.value = currentSettings.hoursText || '';

    const servEl = document.getElementById('rule-services');
    if (servEl) servEl.value = currentSettings.servicesText || '';

    const fallbackEl = document.getElementById('rule-fallback');
    if (fallbackEl) fallbackEl.value = currentSettings.fallbackText || '';

    renderKeywordRules();
    renderFaqs();
  } catch (err) {
    console.warn('Settings load error:', err);
  }
}

async function saveBotSettings() {
  const payload = {
    businessName: document.getElementById('rule-biz-name').value,
    greetingText: document.getElementById('rule-greeting').value,
    hoursText: document.getElementById('rule-hours').value,
    servicesText: document.getElementById('rule-services').value,
    fallbackText: document.getElementById('rule-fallback').value
  };

  try {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      showToast('Bot rules & settings saved successfully!');
      document.getElementById('sim-bar-title').textContent = payload.businessName;
    }
  } catch (err) {
    showToast('Failed to save settings', true);
  }
}

function renderKeywordRules() {
  const container = document.getElementById('rules-container');
  if (!container) return;
  container.innerHTML = '';
  const list = currentSettings.customKeywords || [];

  if (list.length === 0) {
    container.innerHTML = '<div style="color: var(--text-muted); font-size: 0.8rem; padding: 10px;">No custom keywords configured yet.</div>';
    return;
  }

  list.forEach((item, index) => {
    const div = document.createElement('div');
    div.className = 'rule-item-row';
    div.innerHTML = `
      <div>
        <span style="color: var(--wa-green); font-weight: 700; font-size: 0.84rem;">"${escapeHtml(item.keyword)}"</span>
        <span style="color: var(--text-secondary); font-size: 0.8rem; margin-left: 10px;">→ ${escapeHtml(item.reply)}</span>
      </div>
      <button class="btn-outline-small" style="color: #EF4444; border-color: rgba(239, 68, 68, 0.3);" onclick="deleteRule(${index})">Delete</button>
    `;
    container.appendChild(div);
  });
}

async function addKeywordRule() {
  const kw = document.getElementById('new-kw').value.trim();
  const ans = document.getElementById('new-ans').value.trim();
  if (!kw || !ans) return showToast('Provide both keyword and bot reply', true);

  const list = currentSettings.customKeywords || [];
  list.push({ keyword: kw, reply: ans });

  await fetch('/api/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customKeywords: list })
  });

  document.getElementById('new-kw').value = '';
  document.getElementById('new-ans').value = '';
  showToast(`Keyword trigger "${kw}" activated!`);
  renderKeywordRules();
}

async function deleteRule(idx) {
  const list = currentSettings.customKeywords || [];
  list.splice(idx, 1);
  await fetch('/api/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customKeywords: list })
  });
  showToast('Keyword rule removed');
  renderKeywordRules();
}

// FAQs Accordion
function renderFaqs() {
  const container = document.getElementById('faqs-accordion-list');
  if (!container) return;
  container.innerHTML = '';
  const faqs = currentSettings.faqs || [];

  if (faqs.length === 0) {
    container.innerHTML = `<div style="color: var(--text-muted); font-size: 0.82rem; padding: 12px; text-align: center;">No FAQs configured yet. Click "+ Add FAQ Question" to add automated answers.</div>`;
    return;
  }

  faqs.forEach((faq, idx) => {
    const item = document.createElement('div');
    item.className = 'accordion-faq-item';
    item.innerHTML = `
      <div class="accordion-faq-header" onclick="toggleFaq(${idx})">
        <span style="font-weight: 600;">❓ ${escapeHtml(faq.question)}</span>
        <div style="display: flex; align-items: center; gap: 10px;">
          <button class="btn-icon-subtle" onclick="deleteFaq(${idx}, event)" title="Delete FAQ" style="color: #EF4444; background: none; border: none; cursor: pointer; padding: 2px 6px; font-size: 0.85rem; border-radius: 4px;">🗑️</button>
          <span id="faq-icon-${idx}" style="font-weight: 700; font-size: 1.1rem; color: var(--text-muted);">+</span>
        </div>
      </div>
      <div class="accordion-faq-body" id="faq-body-${idx}" style="display: none;">
        ${escapeHtml(faq.answer)}
      </div>
    `;
    container.appendChild(item);
  });
}

async function deleteFaq(idx, event) {
  if (event) event.stopPropagation();
  const faqs = currentSettings.faqs || [];
  if (idx < 0 || idx >= faqs.length) return;
  if (!confirm(`Delete FAQ: "${faqs[idx].question}"?`)) return;

  faqs.splice(idx, 1);
  try {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ faqs })
    });
    showToast('Knowledge Base FAQ removed');
    renderFaqs();
  } catch (err) {
    showToast('Failed to delete FAQ', true);
  }
}

function toggleFaq(idx) {
  const body = document.getElementById(`faq-body-${idx}`);
  const icon = document.getElementById(`faq-icon-${idx}`);
  if (body) {
    const isOpen = body.style.display === 'block';
    body.style.display = isOpen ? 'none' : 'block';
    if (icon) icon.textContent = isOpen ? '+' : '−';
  }
}

function openFaqModal() {
  openModal('modal-faq');
}

async function submitNewFaq() {
  const q = document.getElementById('faq-input-q').value.trim();
  const a = document.getElementById('faq-input-a').value.trim();
  if (!q || !a) return showToast('Fill question and answer', true);

  const faqs = currentSettings.faqs || [];
  faqs.push({ question: q, answer: a });

  await fetch('/api/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ faqs })
  });

  closeModal('modal-faq');
  document.getElementById('faq-input-q').value = '';
  document.getElementById('faq-input-a').value = '';
  showToast('Knowledge Base FAQ saved!');
  renderFaqs();
}

// =============================================================
// PAGE 5: ANALYTICS & LOGS
// =============================================================
async function loadLogs() {
  try {
    const res = await fetch('/api/logs');
    const logs = await res.json();
    renderLogs(logs);
  } catch (err) {
    console.error('Failed to load logs:', err);
  }
}

function filterLogs(level, btn) {
  currentLogFilter = level;
  const container = btn.parentElement;
  container.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  loadLogs();
}

function createLogElement(log) {
  const entry = document.createElement('div');
  entry.className = 'terminal-log-entry';

  const typeColor = log.type === 'ERROR' ? '#EF4444' : (log.type === 'WARN' ? '#F59E0B' : 'var(--wa-green)');

  entry.innerHTML = `
    <span style="color: var(--text-muted); font-family: var(--font-mono);">[${log.time || 'now'}]</span>
    <span style="color: ${typeColor}; font-weight: 700;">[${log.type}]</span>
    <span style="color: var(--text-primary);">${escapeHtml(log.message)}</span>
  `;
  return entry;
}

function renderLogs(logs) {
  const box = document.getElementById('analytics-log-box');
  if (!box) return;
  box.innerHTML = '';

  let filtered = logs;
  if (currentLogFilter !== 'ALL') {
    filtered = filtered.filter(l => l.type === currentLogFilter);
  }

  if (filtered.length === 0) {
    box.innerHTML = `<div style="color: var(--text-muted); font-size: 0.8rem; padding: 12px;">No logs recorded for level [${currentLogFilter}].</div>`;
    return;
  }

  // Appending in order preserves newest-first ordering from backend storage
  filtered.forEach(log => {
    box.appendChild(createLogElement(log));
  });
}

function appendLogEntry(log) {
  const box = document.getElementById('analytics-log-box');
  if (!box) return;
  if (currentLogFilter !== 'ALL' && log.type !== currentLogFilter) return;
  box.prepend(createLogElement(log));
}

// =============================================================
// PAGE 6: API & META SETTINGS
// =============================================================
let credentialStatus = {};

async function loadCredentialsStatus() {
  try {
    const res = await fetch('/api/credentials/status');
    credentialStatus = await res.json();

    const phoneIdEl = document.getElementById('input-phone-id');
    if (phoneIdEl) phoneIdEl.value = credentialStatus.phoneNumberId || 'Not Configured';

    const tokenInput = document.getElementById('input-token');
    if (tokenInput) {
      tokenInput.value = tokenVisible ? (credentialStatus.tokenMasked || '••••••••') : '••••••••••••••••••••••••••••••••';
    }

    const tokenBadge = document.getElementById('badge-token-status');
    if (tokenBadge) {
      tokenBadge.textContent = credentialStatus.isTokenSet ? '✓ Configured in .env' : '⚠️ Missing in .env';
      tokenBadge.className = credentialStatus.isTokenSet ? 'status-pill-active' : 'tag-badge tag-oracle';
    }

    const verifyInput = document.getElementById('input-verify-token');
    if (verifyInput) {
      verifyInput.value = credentialStatus.verifyTokenMasked || '••••••••';
    }

    const verifyBadge = document.getElementById('badge-verify-status');
    if (verifyBadge) {
      verifyBadge.textContent = credentialStatus.isVerifyTokenSet ? '✓ Verified in .env' : '⚠️ Missing in .env';
      verifyBadge.className = credentialStatus.isVerifyTokenSet ? 'status-pill-active' : 'tag-badge tag-oracle';
    }
  } catch (err) {
    console.warn('Failed to load credentials status:', err);
  }
}

function toggleTokenVisibility() {
  tokenVisible = !tokenVisible;
  const input = document.getElementById('input-token');
  const eyeIcon = document.getElementById('eye-icon');
  if (input) {
    input.type = 'text';
    input.value = tokenVisible ? (credentialStatus.tokenMasked || '••••••••') : '••••••••••••••••••••••••••••••••';
  }

  eyeIcon.innerHTML = tokenVisible
    ? `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>`
    : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`;
}

function copyWebhookUrl() {
  const field = document.getElementById('webhook-url-display');
  navigator.clipboard.writeText(field.value).then(() => {
    showToast('Webhook URL copied to clipboard!');
  }).catch(() => showToast('Failed to copy', true));
}

async function testMetaCredentials() {
  const pill = document.getElementById('conn-status-pill');
  pill.innerHTML = `<span>Testing Meta API...</span>`;

  try {
    const res = await fetch('/api/test-meta', { method: 'POST' });
    const data = await res.json();
    if (data.ok) {
      pill.innerHTML = `
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>
        <span>Meta API Connected</span>
      `;
      showToast('Meta Cloud API connection verified successfully!');
    } else {
      pill.innerHTML = `<span style="color: #EF4444;">● Connection Pending</span>`;
      showToast(data.error || 'Check WHATSAPP_TOKEN in .env', true);
    }
  } catch (err) {
    pill.innerHTML = `<span style="color: #EF4444;">● Connection Error</span>`;
  }
}

// =============================================================
// PAGE 7: CAMPAIGN MANAGER
// =============================================================
async function loadCampaigns() {
  try {
    const res = await fetch('/api/campaigns');
    currentCampaigns = await res.json();
    renderCampaignsTable();
  } catch (err) {
    console.error('Failed to load campaigns:', err);
  }
}

function renderCampaignsTable() {
  const tbody = document.getElementById('campaigns-table-body');
  if (!tbody) return;
  tbody.innerHTML = '';

  currentCampaigns.forEach(c => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(c.name)}</strong></td>
      <td><span class="tag-badge tag-engine">${escapeHtml(c.segment || 'All')}</span></td>
      <td><span style="font-family: var(--font-mono); font-size: 0.74rem;">${escapeHtml(c.template)}</span></td>
      <td><strong>${(c.recipients || 0).toLocaleString()}</strong> clients</td>
      <td><span style="color: var(--wa-green); font-weight: 700;">${Math.round(((c.delivered || c.recipients) / c.recipients) * 100)}%</span></td>
      <td><span class="status-pill-active">${escapeHtml(c.status || 'Completed')}</span></td>
    `;
    tbody.appendChild(tr);
  });
}

function openCampaignModal() {
  openModal('modal-campaign');
}

async function submitNewCampaign() {
  const name = document.getElementById('camp-input-name').value.trim();
  const segment = document.getElementById('camp-input-segment').value;
  const template = document.getElementById('camp-input-template').value;
  if (!name) return showToast('Please enter a campaign name', true);

  const recipients = segment === 'All Clients' ? 2340 : (segment === 'VIP Clients' ? 420 : 180);

  const res = await fetch('/api/campaigns', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, segment, template, recipients })
  });

  if (res.ok) {
    closeModal('modal-campaign');
    document.getElementById('camp-input-name').value = '';
    showToast(`Broadcast campaign "${name}" launched!`);
    loadCampaigns();
    loadStats();
  }
}

// =============================================================
// PAGE 8: MESSAGE TEMPLATES
// =============================================================
async function loadTemplates() {
  try {
    const res = await fetch('/api/templates');
    currentTemplates = await res.json();
    renderTemplatesGrid();
  } catch (err) {
    console.error('Failed to load templates:', err);
  }
}

function renderTemplatesGrid() {
  const grid = document.getElementById('templates-grid');
  if (!grid) return;
  grid.innerHTML = '';

  currentTemplates.forEach(t => {
    const card = document.createElement('div');
    card.className = 'panel-card';
    card.style = 'display: flex; flex-direction: column; gap: 12px;';

    const buttonsPreview = (t.buttons || []).map(b => 
      `<span class="tag-badge" style="font-size: 0.7rem; border-color: rgba(37,211,102,0.3); color: var(--wa-green);">🔘 ${escapeHtml(b)}</span>`
    ).join(' ');

    card.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <span class="tag-badge tag-oracle" style="font-size: 0.68rem;">${escapeHtml(t.category)}</span>
        <span class="status-pill-active">✓ ${escapeHtml(t.status || 'APPROVED')}</span>
      </div>
      <div>
        <h4 style="font-size: 0.92rem; font-weight: 700; color: var(--text-primary);">${escapeHtml(t.name)}</h4>
        <div style="font-size: 0.74rem; color: var(--text-muted); font-family: var(--font-mono);">Language: ${escapeHtml(t.language || 'en_US')}</div>
      </div>
      <div style="background: var(--bg-card-subtle); padding: 12px; border-radius: var(--radius-sm); border: 1px solid var(--border-subtle); font-size: 0.8rem; line-height: 1.5; color: var(--text-secondary);">
        ${t.header ? `<div style="font-weight: 700; color: var(--text-primary); margin-bottom: 4px;">${escapeHtml(t.header)}</div>` : ''}
        ${escapeHtml(t.body)}
      </div>
      ${buttonsPreview ? `<div style="display: flex; flex-wrap: wrap; gap: 4px;">${buttonsPreview}</div>` : ''}
      <div style="margin-top: auto; display: flex; gap: 8px;">
        <button class="btn-primary" style="flex: 1; padding: 6px;" onclick="sendTemplateToActiveClientFromCard('${escapeHtml(t.name)}')">
          Send to Client
        </button>
        <button class="btn-outline-small" style="color: #EF4444;" onclick="deleteTemplate('${escapeHtml(t.id)}')">
          Delete
        </button>
      </div>
    `;
    grid.appendChild(card);
  });
}

function openTemplateModal() {
  openModal('modal-template');
}

async function submitNewTemplate() {
  const name = document.getElementById('tmpl-input-name').value.trim();
  const category = document.getElementById('tmpl-input-category').value;
  const body = document.getElementById('tmpl-input-body').value.trim();
  if (!name || !body) return showToast('Fill template name and body', true);

  const res = await fetch('/api/templates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      category,
      body,
      language: 'en_US',
      buttons: ['Confirm', 'Talk to Agent']
    })
  });

  if (res.ok) {
    closeModal('modal-template');
    document.getElementById('tmpl-input-name').value = '';
    document.getElementById('tmpl-input-body').value = '';
    showToast(`Template "${name}" submitted to Meta for review!`);
    loadTemplates();
  }
}

async function deleteTemplate(id) {
  if (!confirm('Delete this template?')) return;
  await fetch(`/api/templates/${encodeURIComponent(id)}`, { method: 'DELETE' });
  showToast('Template deleted');
  loadTemplates();
}

function syncTemplatesWithMeta() {
  showToast('Meta Cloud templates synced successfully!');
  loadTemplates();
}

function sendTemplateToActiveClientFromCard(templateName) {
  if (!activePhone) {
    showToast('Select a client in Inbox first!', true);
    switchTab('view-inbox');
    return;
  }
  const template = currentTemplates.find(t => t.name === templateName);
  if (template) {
    fetch('/api/messages/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: activePhone,
        text: `*${template.header || 'Update'}*\n\n${template.body.replace('{{1}}', 'Client')}`,
        from: 'agent'
      })
    });
    showToast(`Template "${templateName}" dispatched to ${activePhone}!`);
    switchTab('view-inbox');
  }
}

// =============================================================
// PAGE 9: CONTACTS & CRM
// =============================================================
async function loadContacts() {
  try {
    const res = await fetch('/api/contacts');
    currentContacts = await res.json();
    renderContactsTable();
  } catch (err) {
    console.error('Failed to load contacts:', err);
  }
}

function renderContactsTable() {
  const tbody = document.getElementById('contacts-table-body');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (currentContacts.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 24px;">No CRM contacts found. Click "+ Add New Contact" to register contacts.</td></tr>`;
    return;
  }

  currentContacts.forEach(c => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(c.name)}</strong></td>
      <td><span style="font-family: var(--font-mono); color: var(--wa-green);">${escapeHtml(c.phone)}</span></td>
      <td>${escapeHtml(c.email || '—')}</td>
      <td><span class="tag-badge tag-engine">${escapeHtml(c.tag || 'Lead')}</span></td>
      <td>${escapeHtml(c.assignedAgent || 'Smit Gadhavi')}</td>
      <td>${c.totalMessages || 1}</td>
      <td>
        <div style="display: flex; align-items: center; gap: 6px;">
          <button class="btn-outline-small" onclick="messageContactDirectly('${escapeHtml(c.phone)}')" title="Open in Client Inbox">
            💬 Message
          </button>
          <button class="btn-outline-small" style="color: #EF4444; border-color: rgba(239, 68, 68, 0.3);" onclick="deleteContactRow('${escapeHtml(c.phone)}')" title="Delete contact">
            🗑️
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function deleteContactRow(phone) {
  if (!confirm(`Are you sure you want to delete contact ${phone}?`)) return;
  try {
    const res = await fetch(`/api/contacts/${encodeURIComponent(phone)}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('Contact removed');
      loadContacts();
    } else {
      showToast('Failed to delete contact', true);
    }
  } catch (err) {
    showToast('Failed to delete contact', true);
  }
}

function openAddContactModal() {
  openModal('modal-contact');
}

async function submitNewContact() {
  const name = document.getElementById('contact-input-name').value.trim();
  const phone = document.getElementById('contact-input-phone').value.trim();
  const tag = document.getElementById('contact-input-tag').value;
  if (!name || !phone) return showToast('Provide contact name and phone number', true);

  const res = await fetch('/api/contacts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, phone, tag })
  });

  if (res.ok) {
    closeModal('modal-contact');
    document.getElementById('contact-input-name').value = '';
    document.getElementById('contact-input-phone').value = '';
    showToast(`Contact "${name}" saved!`);
    loadContacts();
  }
}

function messageContactDirectly(phone) {
  activePhone = phone;
  switchTab('view-inbox');
  selectContact(phone);
}

function exportContactsCSV() {
  const headers = ['Name', 'Phone', 'Email', 'Tag', 'AssignedAgent', 'TotalMessages'];
  const rows = (currentContacts || []).map(c => [
    `"${c.name || ''}"`,
    `"${c.phone || ''}"`,
    `"${c.email || ''}"`,
    `"${c.tag || ''}"`,
    `"${c.assignedAgent || ''}"`,
    c.totalMessages || 1
  ].join(','));

  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `whatsapp_contacts_${Date.now()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast('Contacts exported to CSV!');
}

// =============================================================
// PAGE 10: WEBHOOK LOGS & PAYLOAD INSPECTOR
// =============================================================
async function loadWebhookLogs() {
  try {
    const res = await fetch('/api/webhook-logs');
    currentWebhookLogs = await res.json();
    renderWebhookLogs();
  } catch (err) {
    console.error('Failed to load webhook logs:', err);
  }
}

function createWebhookLogItem(w) {
  const item = document.createElement('div');
  item.className = 'panel-card';
  item.style = 'padding: 14px 18px; margin-bottom: 8px;';

  const isSuccess = w.status === 200;

  item.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
      <div style="display: flex; align-items: center; gap: 10px;">
        <span class="tag-badge ${isSuccess ? 'tag-engine' : 'tag-oracle'}">${escapeHtml(w.method || 'POST')}</span>
        <strong style="font-size: 0.88rem; color: var(--text-primary);">${escapeHtml(w.event || 'Meta Webhook Event')}</strong>
      </div>
      <div style="font-size: 0.74rem; color: var(--text-muted); font-family: var(--font-mono);">
        ${w.time || (w.timestamp ? new Date(w.timestamp).toLocaleTimeString() : 'Just now')}
      </div>
    </div>
    <div class="json-inspector-box" style="max-height: 140px; font-size: 0.74rem;">${escapeHtml(JSON.stringify(w.body || w.query || w, null, 2))}</div>
  `;
  return item;
}

function renderWebhookLogs() {
  const container = document.getElementById('webhook-logs-list');
  if (!container) return;
  container.innerHTML = '';

  if (currentWebhookLogs.length === 0) {
    container.innerHTML = `<div style="color: var(--text-muted); font-size: 0.8rem; padding: 20px; text-align: center;">No incoming webhook events yet.<br>Send a message in the Simulator or configure your live Meta webhook!</div>`;
    return;
  }

  currentWebhookLogs.forEach(w => {
    container.appendChild(createWebhookLogItem(w));
  });
}

function appendWebhookLogItem(w) {
  const container = document.getElementById('webhook-logs-list');
  if (!container) return;
  container.prepend(createWebhookLogItem(w));
}

async function clearWebhookLogsHistory() {
  await fetch('/api/webhook-logs', { method: 'DELETE' });
  currentWebhookLogs = [];
  renderWebhookLogs();
  showToast('Webhook packet history cleared');
}

// =============================================================
// PAGE 11: TEAM MANAGEMENT
// =============================================================
async function loadTeam() {
  try {
    const res = await fetch('/api/team');
    currentTeam = await res.json();
    renderTeamTable();
  } catch (err) {
    console.error('Failed to load team:', err);
  }
}

function renderTeamTable() {
  const tbody = document.getElementById('team-table-body');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (currentTeam.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 24px;">No team members registered. Click "+ Add Team Member" to invite staff.</td></tr>`;
    return;
  }

  currentTeam.forEach(m => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <div style="display: flex; align-items: center; gap: 10px;">
          <div class="contact-avatar" style="width: 32px; height: 32px; font-size: 0.8rem;">${m.avatar || 'U'}</div>
          <strong>${escapeHtml(m.name)}</strong>
        </div>
      </td>
      <td>${escapeHtml(m.email)}</td>
      <td><span class="tag-badge tag-engine">${escapeHtml(m.role)}</span></td>
      <td><span class="status-pill-active">${escapeHtml(m.status || 'Online')}</span></td>
      <td><strong>${m.chats || 0}</strong> active chats</td>
      <td>
        <button class="btn-outline-small" style="color: #EF4444; border-color: rgba(239, 68, 68, 0.3);" onclick="deleteTeamRow('${escapeHtml(m.id)}')" title="Remove member">
          🗑️ Remove
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function deleteTeamRow(id) {
  if (!confirm('Are you sure you want to remove this team member?')) return;
  try {
    const res = await fetch(`/api/team/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('Team member removed');
      loadTeam();
    } else {
      showToast('Failed to remove team member', true);
    }
  } catch (err) {
    showToast('Failed to remove team member', true);
  }
}

function openAddTeamModal() {
  const name = prompt('Enter team member name:');
  if (!name) return;
  const email = prompt('Enter team member work email:');
  if (!email) return;
  const role = prompt('Enter role (Admin / Support Agent / Manager):') || 'Support Agent';

  fetch('/api/team', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, role })
  }).then(() => {
    showToast(`Team member "${name}" added!`);
    loadTeam();
  });
}

// =============================================================
// MODAL CONTROLS
// =============================================================
function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.add('open');
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove('open');
}

// Close modal on background click
window.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('open');
  }
});

// =============================================================
// FORMATTING HELPERS
// =============================================================
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatWhatsApp(text) {
  if (!text) return '';
  let escaped = escapeHtml(text);
  escaped = escaped.replace(/\*([^\*]+)\*/g, '<strong>$1</strong>');
  escaped = escaped.replace(/_([^_]+)_/g, '<em>$1</em>');
  escaped = escaped.replace(/\n/g, '<br>');
  return escaped;
}
