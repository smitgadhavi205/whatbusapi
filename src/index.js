import express from 'express';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { config, validateConfig, getPublicCredentialStatus } from './config.js';
import { markMessageAsRead, sendTextMessage, testMetaConnection } from './whatsapp.js';
import { handleIncomingMessage, handleSelection } from './botEngine.js';
import { messageStore } from './messageStore.js';
import { storage, addSseClient } from './storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const app = express();

// -------------------------------------------------------------
// 1. Enterprise Security Headers Middleware
// -------------------------------------------------------------
app.use((req, res, next) => {
  // Prevent MIME type sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Prevent Clickjacking
  res.setHeader('X-Frame-Options', 'DENY');
  // XSS filter protection
  res.setHeader('X-XSS-Protection', '1; mode=block');
  // Referrer policy
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Content Security Policy
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline' https://fonts.googleapis.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none';");
  // Hide Express signature
  res.removeHeader('X-Powered-By');
  next();
});

// -------------------------------------------------------------
// 2. Body Parser with Size Limits & Raw Body Buffering
// -------------------------------------------------------------
app.use(express.json({
  limit: '512kb', // Prevents memory exhaustion attacks
  verify: (req, res, buf) => {
    req.rawBody = buf; // Preserved for HMAC-SHA256 signature verification
  }
}));

// -------------------------------------------------------------
// 3. High-Performance In-Memory Sliding-Window Rate Limiter
// -------------------------------------------------------------
const rateLimitMap = new Map();

function createRateLimiter({ windowMs = 60000, max = 120, message = 'Too many requests, please try again later.' }) {
  return (req, res, next) => {
    const forwarded = req.headers['x-forwarded-for'];
    const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.socket.remoteAddress) || '127.0.0.1';
    const now = Date.now();
    const key = `${ip}_${req.baseUrl || req.path}`;

    let record = rateLimitMap.get(key);
    if (!record || now - record.startTime > windowMs) {
      record = { count: 1, startTime: now };
      rateLimitMap.set(key, record);
    } else {
      record.count++;
    }

    res.setHeader('X-RateLimit-Limit', max);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, max - record.count));

    if (record.count > max) {
      res.setHeader('Retry-After', Math.ceil((record.startTime + windowMs - now) / 1000));
      return res.status(429).json({ error: message });
    }
    next();
  };
}

// Periodic cleanup of stale rate limiter records
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateLimitMap.entries()) {
    if (now - v.startTime > 300000) rateLimitMap.delete(k);
  }
}, 300000);

const standardLimiter = createRateLimiter({ windowMs: 60000, max: 150 });
const messageSendLimiter = createRateLimiter({ windowMs: 60000, max: 40, message: 'Message rate limit exceeded. Please wait a moment.' });
const metaTestLimiter = createRateLimiter({ windowMs: 60000, max: 15, message: 'Meta connection test rate limit exceeded.' });

// -------------------------------------------------------------
// 4. Constant-Time & Signature Verification Helpers
// -------------------------------------------------------------
function timingSafeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyMetaWebhookSignature(req) {
  if (!config.appSecret) return true; // Allowed in development if appSecret not set
  const signatureHeader = req.headers['x-hub-signature-256'];
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;

  const signature = signatureHeader.slice(7);
  const hmac = crypto.createHmac('sha256', config.appSecret);
  const digest = hmac.update(req.rawBody || '').digest('hex');
  return timingSafeCompare(signature, digest);
}

// Phone validator regex (E.164 standard)
const PHONE_REGEX = /^\+?[1-9]\d{6,14}$/;

function sanitizePhone(phone) {
  if (!phone || typeof phone !== 'string') return '';
  return phone.trim().replace(/[^\d+]/g, '');
}

// -------------------------------------------------------------
// Static frontend files
// -------------------------------------------------------------
app.use(express.static(PUBLIC_DIR, {
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  }
}));

// Logging middleware (excluding noisy polling endpoints)
app.use((req, res, next) => {
  if (!['/health', '/api/events', '/api/stats'].includes(req.path)) {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  }
  next();
});

// Apply global rate limiting to all /api/ routes
app.use('/api/', standardLimiter);

// -------------------------------------------------------------
// Health & Diagnostic API
// -------------------------------------------------------------
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/stats', (req, res) => {
  res.json(storage.getStats());
});

app.get('/api/logs', (req, res) => {
  res.json(storage.getLogs());
});

// -------------------------------------------------------------
// Secure Credential Status API (Zero Secret Leakage)
// -------------------------------------------------------------
app.get('/api/credentials/status', (req, res) => {
  res.json(getPublicCredentialStatus());
});

// -------------------------------------------------------------
// Server-Sent Events (SSE) for Real-time Updates
// -------------------------------------------------------------
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  addSseClient(res);
  res.write(`event: connected\ndata: ${JSON.stringify({ time: Date.now() })}\n\n`);
});

// -------------------------------------------------------------
// Settings APIs (Guarded against Prototype Pollution)
// -------------------------------------------------------------
const ALLOWED_SETTING_KEYS = new Set([
  'businessName', 'greetingText', 'hoursText', 'servicesText',
  'pricingText', 'humanHandoffText', 'fallbackText', 'customKeywords', 'faqs'
]);

app.get('/api/settings', (req, res) => {
  res.json(storage.getSettings());
});

app.post('/api/settings', (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Invalid settings body' });
  }

  // Filter out any prototype pollution or unauthorized keys
  const sanitized = {};
  for (const [key, value] of Object.entries(body)) {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) continue;
    if (ALLOWED_SETTING_KEYS.has(key)) {
      if (typeof value === 'string' && value.length > 5000) {
        return res.status(400).json({ error: `Value for ${key} exceeds maximum length of 5000 chars.` });
      }
      sanitized[key] = value;
    }
  }

  const updated = storage.updateSettings(sanitized);
  storage.logEvent('INFO', 'Bot settings updated from Dashboard');
  res.json({ ok: true, settings: updated });
});

// -------------------------------------------------------------
// Conversations & Messaging APIs
// -------------------------------------------------------------
app.get('/api/conversations', (req, res) => {
  res.json(storage.getConversations());
});

app.get('/api/conversations/:phone', (req, res) => {
  const phone = sanitizePhone(req.params.phone);
  if (!phone) return res.status(400).json({ error: 'Invalid phone format' });
  const conv = storage.getConversation(phone);
  if (!conv) return res.status(404).json({ error: 'Conversation not found' });
  res.json(conv);
});

app.post('/api/conversations/:phone/read', (req, res) => {
  const phone = sanitizePhone(req.params.phone);
  if (!phone) return res.status(400).json({ error: 'Invalid phone format' });
  storage.markConversationRead(phone);
  res.json({ ok: true });
});

app.post('/api/conversations/:phone/details', (req, res) => {
  const phone = sanitizePhone(req.params.phone);
  if (!phone) return res.status(400).json({ error: 'Invalid phone format' });

  // Only allow updating safe fields
  const { assignedAgent, waitingForHuman, notes, tag } = req.body || {};
  const updates = {};
  if (typeof assignedAgent === 'string') updates.assignedAgent = assignedAgent.slice(0, 100);
  if (typeof waitingForHuman === 'boolean') updates.waitingForHuman = waitingForHuman;
  if (typeof notes === 'string') updates.notes = notes.slice(0, 2000);
  if (typeof tag === 'string') updates.tag = tag.slice(0, 50);

  const updated = storage.updateConversationDetails(phone, updates);
  if (!updated) return res.status(404).json({ error: 'Conversation not found' });
  res.json({ ok: true, conversation: updated });
});

app.delete('/api/conversations/:phone/messages', (req, res) => {
  const phone = sanitizePhone(req.params.phone);
  if (!phone) return res.status(400).json({ error: 'Invalid phone format' });
  const cleared = storage.clearConversationMessages(phone);
  if (!cleared) return res.status(404).json({ error: 'Conversation not found' });
  res.json({ ok: true, message: 'Message history cleared' });
});

app.delete('/api/conversations/:phone', (req, res) => {
  const phone = sanitizePhone(req.params.phone);
  if (!phone) return res.status(400).json({ error: 'Invalid phone format' });
  const deleted = storage.deleteConversation(phone);
  if (!deleted) return res.status(404).json({ error: 'Conversation not found' });
  res.json({ ok: true, message: 'Conversation deleted' });
});

// -------------------------------------------------------------
// Templates, Campaigns, Contacts, Team & Webhook Logs APIs
// -------------------------------------------------------------
app.get('/api/templates', (req, res) => {
  res.json(storage.getTemplates());
});

app.post('/api/templates', (req, res) => {
  const { name, category, body, language, buttons } = req.body || {};
  if (!name || !body) return res.status(400).json({ error: 'name and body are required' });

  const safeName = String(name).slice(0, 100).toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const created = storage.createTemplate({
    name: safeName,
    category: ['UTILITY', 'MARKETING', 'AUTHENTICATION'].includes(category) ? category : 'UTILITY',
    body: String(body).slice(0, 1024),
    language: String(language || 'en_US').slice(0, 20),
    buttons: Array.isArray(buttons) ? buttons.slice(0, 3).map(b => String(b).slice(0, 25)) : []
  });

  storage.logEvent('SUCCESS', `Meta Template created: "${created.name}"`);
  res.json({ ok: true, template: created });
});

app.delete('/api/templates/:id', (req, res) => {
  const id = String(req.params.id).slice(0, 100);
  storage.deleteTemplate(id);
  res.json({ ok: true });
});

app.get('/api/campaigns', (req, res) => {
  res.json(storage.getCampaigns());
});

app.post('/api/campaigns', (req, res) => {
  const { name, segment, template, recipients } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Campaign name is required' });

  const numRecipients = Math.min(Math.max(1, parseInt(recipients, 10) || 100), 50000);
  const created = storage.createCampaign({
    name: String(name).slice(0, 120),
    segment: String(segment || 'All').slice(0, 60),
    template: String(template || 'welcome_onboarding').slice(0, 100),
    recipients: numRecipients
  });

  storage.logEvent('SUCCESS', `Broadcast campaign launched: "${created.name}" to ${created.recipients} clients`);
  res.json({ ok: true, campaign: created });
});

app.get('/api/contacts', (req, res) => {
  res.json(storage.getContacts());
});

app.post('/api/contacts', (req, res) => {
  const { name, phone, email, tag } = req.body || {};
  const safePhone = sanitizePhone(phone);
  if (!safePhone || !PHONE_REGEX.test(safePhone)) {
    return res.status(400).json({ error: 'Valid E.164 phone number is required (e.g. +15551234567)' });
  }

  const created = storage.addContact({
    name: String(name || 'Client').slice(0, 100),
    phone: safePhone,
    email: String(email || '').slice(0, 150),
    tag: String(tag || 'Lead').slice(0, 50)
  });
  res.json({ ok: true, contact: created });
});

app.put('/api/contacts/:phone', (req, res) => {
  const phone = sanitizePhone(req.params.phone);
  if (!phone) return res.status(400).json({ error: 'Invalid phone format' });
  const { name, email, tag, notes } = req.body || {};
  const updates = {};
  if (typeof name === 'string') updates.name = name.slice(0, 100);
  if (typeof email === 'string') updates.email = email.slice(0, 150);
  if (typeof tag === 'string') updates.tag = tag.slice(0, 50);
  if (typeof notes === 'string') updates.notes = notes.slice(0, 2000);
  const updated = storage.updateContact(phone, updates);
  if (!updated) return res.status(404).json({ error: 'Contact not found' });
  res.json({ ok: true, contact: updated });
});

app.delete('/api/contacts/:phone', (req, res) => {
  const phone = sanitizePhone(req.params.phone);
  if (!phone) return res.status(400).json({ error: 'Invalid phone format' });
  const deleted = storage.deleteContact(phone);
  if (!deleted) return res.status(404).json({ error: 'Contact not found' });
  res.json({ ok: true });
});

app.get('/api/team', (req, res) => {
  res.json(storage.getTeam());
});

app.post('/api/team', (req, res) => {
  const { name, email, role } = req.body || {};
  if (!name || !email) return res.status(400).json({ error: 'Name and email are required' });

  const created = storage.addTeamMember({
    name: String(name).slice(0, 100),
    email: String(email).slice(0, 150),
    role: ['Admin', 'Support Agent', 'Manager'].includes(role) ? role : 'Support Agent'
  });
  res.json({ ok: true, member: created });
});

app.delete('/api/team/:id', (req, res) => {
  const id = String(req.params.id).slice(0, 100);
  const deleted = storage.deleteTeamMember(id);
  if (!deleted) return res.status(404).json({ error: 'Team member not found' });
  res.json({ ok: true });
});

app.get('/api/webhook-logs', (req, res) => {
  res.json(storage.getWebhookLogs());
});

app.delete('/api/webhook-logs', (req, res) => {
  storage.clearWebhookLogs();
  res.json({ ok: true });
});

// -------------------------------------------------------------
// Send Message API (Rate-Limited, Input-Validated)
// -------------------------------------------------------------
app.post('/api/messages/send', messageSendLimiter, async (req, res) => {
  const { phone, name, text, from = 'client', buttonId } = req.body || {};

  const cleanPhone = sanitizePhone(phone);
  if (!cleanPhone || !PHONE_REGEX.test(cleanPhone)) {
    return res.status(400).json({ error: 'Valid phone number is required (e.g. +15551234567)' });
  }

  if (!text && !buttonId) {
    return res.status(400).json({ error: 'text or buttonId is required' });
  }

  const cleanText = text ? String(text).slice(0, 4096) : '';
  const cleanName = name ? String(name).slice(0, 100) : 'Customer';
  const cleanButtonId = buttonId ? String(buttonId).slice(0, 100) : null;

  try {
    if (from === 'agent') {
      await sendTextMessage(cleanPhone, cleanText, 'agent', cleanName);
      storage.setWaitingForHuman(cleanPhone, false);
      storage.logEvent('INFO', `Human agent replied to ${cleanPhone}`);
      return res.json({ ok: true, from: 'agent' });
    }

    if (cleanButtonId) {
      await handleSelection(cleanPhone, cleanName, cleanButtonId);
    } else {
      await handleIncomingMessage(
        {
          from: cleanPhone,
          type: 'text',
          text: { body: cleanText },
          id: `sim_${Date.now()}`
        },
        { name: cleanName }
      );
    }

    res.json({ ok: true, status: 'processed' });
  } catch (err) {
    storage.logEvent('ERROR', `Error processing outbound message: ${err.message}`);
    res.status(500).json({ error: 'Failed to process message' });
  }
});

// -------------------------------------------------------------
// Meta Graph API Connection Tester (Rate-Limited)
// -------------------------------------------------------------
app.post('/api/test-meta', metaTestLimiter, async (req, res) => {
  const result = await testMetaConnection();
  res.json(result);
});

// -------------------------------------------------------------
// Meta WhatsApp Webhook Endpoints (Timing-Safe & HMAC Verified)
// -------------------------------------------------------------
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const isVerified = (mode === 'subscribe') && timingSafeCompare(token, config.webhookVerifyToken);

  // Automatically scrubbed of sensitive query parameters by storage.logWebhookCall
  storage.logWebhookCall({
    method: 'GET',
    event: 'Meta Webhook Handshake',
    status: isVerified ? 200 : 403,
    query: req.query
  });

  if (mode && token) {
    if (isVerified) {
      storage.logEvent('SUCCESS', 'Meta Webhook verification handshake successful!');
      return res.type('text/plain').status(200).send(String(challenge));
    } else {
      storage.logEvent('ERROR', 'Meta Webhook verification failed: Token mismatch.');
      return res.sendStatus(403);
    }
  }

  res.status(400).send('Missing verification parameters');
});

app.post('/webhook', (req, res) => {
  // Verify HMAC-SHA256 signature if META_APP_SECRET is configured
  if (!verifyMetaWebhookSignature(req)) {
    storage.logEvent('ERROR', 'Meta Webhook rejected: Invalid HMAC-SHA256 signature');
    return res.status(401).send('Invalid signature');
  }

  const body = req.body;
  res.status(200).send('EVENT_RECEIVED');

  storage.logWebhookCall({
    method: 'POST',
    event: body?.object || 'webhook_event',
    status: 200,
    entriesCount: body?.entry?.length || 0,
    body: body
  });

  if (body.object !== 'whatsapp_business_account') {
    return;
  }

  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value;
      if (!value) continue;

      if (value.messages && value.messages.length > 0) {
        const message = value.messages[0];
        const contacts = value.contacts || [];
        const senderProfile = contacts[0]?.profile || { name: 'Customer' };

        if (messageStore.isDuplicate(message.id)) {
          console.log(`[DEDUP] Skipping duplicate message id: ${message.id}`);
          continue;
        }

        (async () => {
          try {
            await markMessageAsRead(message.id);
            await handleIncomingMessage(message, senderProfile);
          } catch (err) {
            storage.logEvent('ERROR', `Failed to handle incoming webhook message: ${err.message}`);
          }
        })();
      }
    }
  }
});

// -------------------------------------------------------------
// Centralized Safe Error Handling (No Stack Traces Leaked)
// -------------------------------------------------------------
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON payload in request body' });
  }
  console.error(`[SERVER ERROR] ${err.message}`);
  res.status(err.status || 500).json({
    error: 'A server error occurred. Request could not be processed.'
  });
});

// Start listening
const server = app.listen(config.port, () => {
  console.log(`====================================================`);
  console.log(`🚀 WhatsApp 24/7 Suite running at: http://localhost:${config.port}`);
  console.log(`📱 Web Interface: http://localhost:${config.port}`);
  console.log(`📡 Webhook Endpoint: http://localhost:${config.port}/webhook`);
  console.log(`🛡️ Enterprise Security: Active (Rate Limiter, HMAC Signature, CSP)`);
  console.log(`====================================================`);
  validateConfig();
});

// Graceful shutdown
function shutdown(signal) {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
