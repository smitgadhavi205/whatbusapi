import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Initial default settings
const defaultSettings = {
  businessName: 'Acme Solutions',
  greetingText: 'Hello! 👋 Welcome to our 24/7 WhatsApp Assistant. How can we help you today?',
  hoursText: '🕒 *Operating Hours & Support:*\n\n• *AI & Automated Support:* 24/7, 365 days a year 🌐\n• *Human Support Desk:* Monday – Friday, 9:00 AM – 6:00 PM (UTC)\n\nLeave your message anytime and our team will get back to you promptly.',
  servicesText: '💼 *Our Services:*\n\n• 🚀 Solution Consulting & Business Workflow Automation\n• 💻 Cloud & Infrastructure (Oracle, AWS, Docker)\n• 🤖 Custom WhatsApp & Omnichannel Bots\n\nReply *agent* to request a custom consultation!',
  pricingText: '💰 *Pricing Overview:*\n\n• Starter: $49/mo (Basic 24/7 triage)\n• Pro: $149/mo (Custom flows & integrations)\n• Enterprise: Custom quote\n\nReply *agent* to discuss your custom plan!',
  humanHandoffText: '🙋‍♂️ *Human Representative Requested*\n\nThank you! Your inquiry has been forwarded to our live support desk. An agent will follow up directly here as soon as possible.',
  fallbackText: 'Thank you for reaching out! 🙏 Our 24/7 assistant received your message. You can reply *menu* to explore options, or reply *agent* to talk with a live specialist.',
  customKeywords: [
    { keyword: 'refund', reply: '💳 *Refund Policy:*\nOur team reviews all refund inquiries within 24-48 business hours. Please reply with your invoice or order number.' },
    { keyword: 'location', reply: '📍 *Office Location:*\nOur headquarters are located at 100 Innovation Way, Suite 400. We also serve clients remotely worldwide 24/7.' },
    { keyword: 'demo', reply: '🎥 *Request a Demo:*\nTo schedule a 15-minute live walkthrough, reply *agent* or leave your email address.' }
  ],
  faqs: [
    { question: 'What is the turnaround time for support?', answer: 'Our 24/7 automated triage responds in <1s. Live human agents follow up within 15 minutes during business hours.' },
    { question: 'Is client data encrypted on Oracle Cloud?', answer: 'Yes, all WhatsApp payloads are end-to-end encrypted with Meta Graph API and hosted in your dedicated OCI tenant.' },
    { question: 'Can this bot connect to our external CRM?', answer: 'Absolutely. Webhooks dispatch payload events directly to your CRM, ERP, or notification channels.' }
  ]
};

// Initial default templates
const defaultTemplates = [
  {
    id: 'tmpl_welcome_onboarding',
    name: 'welcome_onboarding',
    category: 'UTILITY',
    language: 'en_US',
    status: 'APPROVED',
    header: 'Welcome to Acme Solutions! 👋',
    body: 'Hi {{1}}, thank you for connecting with us. Your client portal is now active. Reply MENU at any time to explore services.',
    buttons: ['Explore Services', 'Talk to Agent']
  },
  {
    id: 'tmpl_appointment_reminder',
    name: 'appointment_reminder',
    category: 'UTILITY',
    language: 'en_US',
    status: 'APPROVED',
    header: 'Upcoming Consultation Reminder 📅',
    body: 'Hello {{1}}, this is a friendly reminder for your scheduled session on {{2}}. Please confirm if you can attend.',
    buttons: ['Confirm Attendance', 'Reschedule']
  },
  {
    id: 'tmpl_order_confirmation',
    name: 'order_status_update',
    category: 'UTILITY',
    language: 'en_US',
    status: 'APPROVED',
    header: 'Order Update #{{1}} 📦',
    body: 'Your recent order #{{1}} has been confirmed and is being processed by our team. Track live updates at {{2}}.',
    buttons: ['Track Order', 'Support Help']
  },
  {
    id: 'tmpl_special_offer_q4',
    name: 'enterprise_automation_offer',
    category: 'MARKETING',
    language: 'en_US',
    status: 'APPROVED',
    header: 'Scale Your Business 🚀',
    body: 'Hi {{1}}, upgrade your cloud bot infrastructure on Oracle Cloud with 20% off standard deployment fees this month.',
    buttons: ['Claim Discount', 'Learn More']
  }
];

// Initial default campaigns
const defaultCampaigns = [
  {
    id: 'camp_001',
    name: 'Q4 Product Showcase',
    segment: 'All Clients',
    template: 'enterprise_automation_offer',
    sentAt: Date.now() - 86400000 * 2,
    recipients: 1240,
    delivered: 1228,
    read: 1084,
    replied: 312,
    status: 'Completed'
  },
  {
    id: 'camp_002',
    name: 'Oracle Cloud 24/7 Migration Notice',
    segment: 'Enterprise VIPs',
    template: 'welcome_onboarding',
    sentAt: Date.now() - 86400000 * 5,
    recipients: 420,
    delivered: 418,
    read: 395,
    replied: 88,
    status: 'Completed'
  }
];

// Initial default team members
const defaultTeam = [
  { id: 'team_1', name: 'Smit Gadhavi', email: 'smit@acmesolutions.com', role: 'Admin', status: 'Online', chats: 8, avatar: 'S' },
  { id: 'team_2', name: 'Priya Sharma', email: 'priya@acmesolutions.com', role: 'Support Agent', status: 'Online', chats: 14, avatar: 'P' },
  { id: 'team_3', name: 'Marcus Chen', email: 'marcus@acmesolutions.com', role: 'Manager', status: 'Away', chats: 3, avatar: 'M' }
];

// Initial state
let state = {
  stats: {
    messagesReceived: 0,
    messagesSent: 0,
    humanHandoffs: 0,
    startTime: Date.now()
  },
  conversations: {}, // phone -> { phone, name, lastMessage, lastTimestamp, unread, waitingForHuman, label, assignedAgent, notes, messages: [] }
  logs: [],
  templates: defaultTemplates,
  campaigns: defaultCampaigns,
  contacts: [],
  team: defaultTeam,
  webhookLogs: []
};

let settings = { ...defaultSettings };

// Safe Log & Webhook Payload Sanitizer - Prevents ANY Secret Leakage
export function sanitizeForLog(data) {
  if (!data || typeof data !== 'object') return data;
  if (Array.isArray(data)) return data.map(item => sanitizeForLog(item));

  const SENSITIVE_PATTERNS = [
    'token', 'verify_token', 'authorization', 'auth', 'secret', 
    'password', 'appsecret', 'whatsapptoken', 'apikey', 'key'
  ];

  const sanitized = {};
  for (const [k, v] of Object.entries(data)) {
    const normalizedKey = k.toLowerCase().replace(/[-_.]/g, '');
    const isSensitive = SENSITIVE_PATTERNS.some(p => normalizedKey.includes(p));

    if (isSensitive) {
      if (typeof v === 'string') {
        sanitized[k] = v.length > 8 ? `${v.slice(0, 3)}••••••••${v.slice(-2)}` : '••••••••';
      } else {
        sanitized[k] = '[REDACTED]';
      }
    } else if (typeof v === 'object' && v !== null) {
      sanitized[k] = sanitizeForLog(v);
    } else {
      sanitized[k] = v;
    }
  }
  return sanitized;
}

// Load persistent data
try {
  if (fs.existsSync(DB_FILE)) {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    state = { ...state, ...parsed };
    if (!state.templates || state.templates.length === 0) state.templates = defaultTemplates;
    if (!state.campaigns || state.campaigns.length === 0) state.campaigns = defaultCampaigns;
    if (!state.team || state.team.length === 0) state.team = defaultTeam;
    if (!state.webhookLogs) state.webhookLogs = [];
    
    // Security Scrub: ensure any historical stored logs are scrubbed of raw secrets
    state.webhookLogs = (state.webhookLogs || []).map(entry => sanitizeForLog(entry));
    state.logs = (state.logs || []).map(entry => ({
      ...entry,
      details: entry.details ? sanitizeForLog(entry.details) : null
    }));

    if (!state.contacts || state.contacts.length === 0) {
      // Sync contacts from existing conversations
      state.contacts = Object.values(state.conversations || {}).map(c => ({
        phone: c.phone,
        name: c.name || 'Client',
        email: `${(c.name || 'client').toLowerCase().replace(/\s+/g, '.')}@example.com`,
        tag: c.waitingForHuman ? 'Support' : 'VIP',
        assignedAgent: 'Smit Gadhavi',
        lastActive: c.lastTimestamp || Date.now(),
        totalMessages: c.messages ? c.messages.length : 1
      }));
      if (state.contacts.length === 0) {
        state.contacts = [
          { phone: '+15550192834', name: 'Alex Client', email: 'alex.client@company.com', tag: 'VIP', assignedAgent: 'Smit Gadhavi', lastActive: Date.now() - 3600000, totalMessages: 18 },
          { phone: '+15559821477', name: 'Elena Rostova', email: 'elena@rostovatech.io', tag: 'Enterprise', assignedAgent: 'Priya Sharma', lastActive: Date.now() - 7200000, totalMessages: 24 },
          { phone: '+442079460912', name: 'David Miller', email: 'david@finserve.co.uk', tag: 'Lead', assignedAgent: 'Smit Gadhavi', lastActive: Date.now() - 86400000, totalMessages: 7 }
        ];
      }
    }
  }
} catch (e) {
  console.warn('Failed to load db.json, using defaults:', e.message);
}

try {
  if (fs.existsSync(SETTINGS_FILE)) {
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    settings = { ...defaultSettings, ...parsed };
  }
} catch (e) {
  console.warn('Failed to load settings.json, using defaults:', e.message);
}

// Save debounce with atomic write
let saveTimeout = null;
function persist() {
  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    try {
      const dbContent = JSON.stringify(state, null, 2);
      const settingsContent = JSON.stringify(settings, null, 2);

      try {
        const dbTmp = `${DB_FILE}.tmp`;
        fs.writeFileSync(dbTmp, dbContent, 'utf-8');
        try {
          fs.renameSync(dbTmp, DB_FILE);
        } catch {
          fs.copyFileSync(dbTmp, DB_FILE);
          try { fs.unlinkSync(dbTmp); } catch {}
        }
      } catch {
        fs.writeFileSync(DB_FILE, dbContent, 'utf-8');
      }

      try {
        const settingsTmp = `${SETTINGS_FILE}.tmp`;
        fs.writeFileSync(settingsTmp, settingsContent, 'utf-8');
        try {
          fs.renameSync(settingsTmp, SETTINGS_FILE);
        } catch {
          fs.copyFileSync(settingsTmp, SETTINGS_FILE);
          try { fs.unlinkSync(settingsTmp); } catch {}
        }
      } catch {
        fs.writeFileSync(SETTINGS_FILE, settingsContent, 'utf-8');
      }
    } catch (e) {
      console.error('Failed to persist database:', e.message);
    }
  }, 500);
}

// Real-time Event Broadcasters (Server-Sent Events)
const sseClients = new Set();

export function addSseClient(res) {
  sseClients.add(res);
  res.on('close', () => sseClients.delete(res));
}

export function broadcastEvent(type, data) {
  const payload = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

export const storage = {
  getStats() {
    return {
      ...state.stats,
      uptimeSeconds: Math.floor((Date.now() - state.stats.startTime) / 1000),
      activeConversations: Object.keys(state.conversations).length
    };
  },

  getSettings() {
    return settings;
  },

  updateSettings(newSettings) {
    settings = { ...settings, ...newSettings };
    persist();
    broadcastEvent('settings_updated', settings);
    return settings;
  },

  getConversations() {
    return Object.values(state.conversations).sort((a, b) => b.lastTimestamp - a.lastTimestamp);
  },

  getConversation(phone) {
    return state.conversations[phone] || null;
  },

  addMessage(phone, name, { from, text, buttons, type = 'text', status = 'delivered' }) {
    if (!state.conversations[phone]) {
      state.conversations[phone] = {
        phone,
        name: name || phone,
        lastMessage: text,
        lastTimestamp: Date.now(),
        unread: 0,
        waitingForHuman: false,
        messages: []
      };
    }

    const conv = state.conversations[phone];
    if (name && (!conv.name || conv.name === phone)) {
      conv.name = name;
    }

    const msgObj = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      from, // 'client' | 'bot' | 'agent'
      text,
      buttons,
      type,
      timestamp: Date.now(),
      status
    };

    conv.messages.push(msgObj);
    conv.lastMessage = text;
    conv.lastTimestamp = Date.now();

    if (from === 'client') {
      conv.unread += 1;
      state.stats.messagesReceived += 1;
    } else {
      state.stats.messagesSent += 1;
    }

    // Keep message history under reasonable limit (last 100 per user)
    if (conv.messages.length > 100) {
      conv.messages = conv.messages.slice(-100);
    }

    persist();
    broadcastEvent('new_message', { phone, message: msgObj, conversation: conv });
    return msgObj;
  },

  setWaitingForHuman(phone, isWaiting) {
    if (state.conversations[phone]) {
      state.conversations[phone].waitingForHuman = isWaiting;
      if (isWaiting) {
        state.stats.humanHandoffs += 1;
      }
      persist();
      broadcastEvent('conversation_updated', state.conversations[phone]);
    }
  },

  markConversationRead(phone) {
    if (state.conversations[phone]) {
      state.conversations[phone].unread = 0;
      persist();
      broadcastEvent('conversation_updated', state.conversations[phone]);
    }
  },

  logEvent(type, message, details = null) {
    const logItem = {
      id: Date.now(),
      time: new Date().toLocaleTimeString(),
      type, // 'INFO' | 'SUCCESS' | 'WARN' | 'ERROR'
      message,
      details: details ? sanitizeForLog(details) : null
    };
    state.logs.unshift(logItem);
    if (state.logs.length > 200) {
      state.logs = state.logs.slice(0, 200);
    }
    broadcastEvent('log', logItem);
    persist();
  },

  getLogs() {
    return state.logs;
  },

  updateConversationDetails(phone, updates) {
    if (state.conversations[phone]) {
      state.conversations[phone] = { ...state.conversations[phone], ...updates };
      persist();
      broadcastEvent('conversation_updated', state.conversations[phone]);
      return state.conversations[phone];
    }
    return null;
  },

  clearConversationMessages(phone) {
    if (!state.conversations || !state.conversations[phone]) return false;
    state.conversations[phone].messages = [];
    state.conversations[phone].lastMessage = 'Chat history cleared';
    state.conversations[phone].unread = 0;
    persist();
    broadcastEvent('conversation_updated', state.conversations[phone]);
    return true;
  },

  deleteConversation(phone) {
    if (!state.conversations || !state.conversations[phone]) return false;
    delete state.conversations[phone];
    persist();
    broadcastEvent('conversation_deleted', { phone });
    return true;
  },

  getTemplates() {
    return state.templates || defaultTemplates;
  },

  createTemplate(template) {
    if (!state.templates) state.templates = [...defaultTemplates];
    const newTmpl = {
      id: `tmpl_${Date.now()}`,
      status: 'APPROVED',
      ...template
    };
    state.templates.unshift(newTmpl);
    persist();
    broadcastEvent('templates_updated', state.templates);
    return newTmpl;
  },

  deleteTemplate(id) {
    if (!state.templates) return;
    state.templates = state.templates.filter(t => t.id !== id && t.name !== id);
    persist();
    broadcastEvent('templates_updated', state.templates);
  },

  getCampaigns() {
    return state.campaigns || defaultCampaigns;
  },

  createCampaign(campaign) {
    if (!state.campaigns) state.campaigns = [...defaultCampaigns];
    const newCamp = {
      id: `camp_${Date.now()}`,
      sentAt: Date.now(),
      status: 'Completed',
      delivered: Math.floor(campaign.recipients * 0.98),
      read: Math.floor(campaign.recipients * 0.84),
      replied: Math.floor(campaign.recipients * 0.22),
      ...campaign
    };
    state.campaigns.unshift(newCamp);
    state.stats.messagesSent += newCamp.delivered || campaign.recipients;
    persist();
    broadcastEvent('campaigns_updated', state.campaigns);
    return newCamp;
  },

  getContacts() {
    return state.contacts || [];
  },

  addContact(contact) {
    if (!state.contacts) state.contacts = [];
    const existingIndex = state.contacts.findIndex(c => c.phone === contact.phone);
    if (existingIndex !== -1) {
      state.contacts[existingIndex] = {
        ...state.contacts[existingIndex],
        ...contact,
        lastActive: Date.now()
      };
      persist();
      broadcastEvent('contacts_updated', state.contacts);
      return state.contacts[existingIndex];
    }

    const newContact = {
      phone: contact.phone,
      name: contact.name || 'Client',
      email: contact.email || `${contact.phone.replace(/[^0-9]/g, '')}@client.com`,
      tag: contact.tag || 'Lead',
      assignedAgent: contact.assignedAgent || 'Smit Gadhavi',
      lastActive: Date.now(),
      totalMessages: 1
    };
    state.contacts.unshift(newContact);
    persist();
    broadcastEvent('contacts_updated', state.contacts);
    return newContact;
  },

  updateContact(phone, updates) {
    if (!state.contacts) return null;
    const index = state.contacts.findIndex(c => c.phone === phone);
    if (index !== -1) {
      state.contacts[index] = { ...state.contacts[index], ...updates };
      persist();
      broadcastEvent('contacts_updated', state.contacts);
      return state.contacts[index];
    }
    return null;
  },

  deleteContact(phone) {
    if (!state.contacts) return false;
    const initialLen = state.contacts.length;
    state.contacts = state.contacts.filter(c => c.phone !== phone);
    if (state.contacts.length !== initialLen) {
      persist();
      broadcastEvent('contacts_updated', state.contacts);
      return true;
    }
    return false;
  },

  getTeam() {
    return state.team || defaultTeam;
  },

  addTeamMember(member) {
    if (!state.team) state.team = [...defaultTeam];
    const newMember = {
      id: `team_${Date.now()}`,
      status: 'Online',
      chats: 0,
      avatar: (member.name || 'U').charAt(0).toUpperCase(),
      ...member
    };
    state.team.push(newMember);
    persist();
    broadcastEvent('team_updated', state.team);
    return newMember;
  },

  deleteTeamMember(id) {
    if (!state.team) return false;
    const initialLen = state.team.length;
    state.team = state.team.filter(m => m.id !== id && m.email !== id);
    if (state.team.length !== initialLen) {
      persist();
      broadcastEvent('team_updated', state.team);
      return true;
    }
    return false;
  },

  logWebhookCall(entry) {
    if (!state.webhookLogs) state.webhookLogs = [];
    const sanitizedEntry = sanitizeForLog(entry);
    const item = {
      id: `wh_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: Date.now(),
      time: new Date().toLocaleTimeString(),
      ...sanitizedEntry
    };
    state.webhookLogs.unshift(item);
    if (state.webhookLogs.length > 100) {
      state.webhookLogs = state.webhookLogs.slice(0, 100);
    }
    persist();
    broadcastEvent('webhook_received', item);
    return item;
  },

  getWebhookLogs() {
    return state.webhookLogs || [];
  },

  clearWebhookLogs() {
    state.webhookLogs = [];
    persist();
    broadcastEvent('webhook_logs_cleared', {});
  }
};
