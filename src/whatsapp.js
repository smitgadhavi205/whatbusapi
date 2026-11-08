import { config } from './config.js';
import { storage } from './storage.js';

const BASE_URL = `https://graph.facebook.com/${config.apiVersion}`;

/**
 * Check if live WhatsApp API credentials are configured
 */
export function isWhatsAppConfigured() {
  return Boolean(config.whatsappToken && config.whatsappToken !== 'EAA...' && config.phoneNumberId);
}

/**
 * Low-level API caller to Meta Graph API
 */
async function callWhatsAppApi(endpoint, payload) {
  if (!isWhatsAppConfigured()) {
    storage.logEvent('WARN', 'Live WhatsApp API call skipped (token or phone ID not configured). Message recorded locally in dashboard.', payload);
    return { messaging_product: 'whatsapp', contacts: [{ input: payload.to, wa_id: payload.to }], messages: [{ id: 'simulated_' + Date.now() }] };
  }

  const url = `${BASE_URL}/${config.phoneNumberId}/${endpoint}`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.whatsappToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    if (!response.ok) {
      const errMsg = data?.error?.message || JSON.stringify(data);
      storage.logEvent('ERROR', `WhatsApp API Error (${response.status}): ${errMsg}`);
      throw new Error(`WhatsApp API Error (${response.status}): ${errMsg}`);
    }

    storage.logEvent('SUCCESS', `Message sent via Meta API to ${payload.to}`);
    return data;
  } catch (err) {
    storage.logEvent('ERROR', `Network failure calling Meta API: ${err.message}`);
    throw err;
  }
}

/**
 * Mark an incoming message as read (shows blue double checkmark)
 */
export async function markMessageAsRead(messageId) {
  try {
    if (!isWhatsAppConfigured()) return;
    return await callWhatsAppApi('messages', {
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: messageId,
    });
  } catch (err) {
    console.error(`Failed to mark message ${messageId} as read:`, err.message);
  }
}

/**
 * Send a plain text message
 */
export async function sendTextMessage(to, text, from = 'bot', name = '') {
  storage.addMessage(to, name, {
    from,
    text,
    type: 'text'
  });

  return await callWhatsAppApi('messages', {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'text',
    text: { preview_url: true, body: text },
  });
}

/**
 * Send an interactive quick-reply button message (up to 3 buttons)
 * buttons format: [{ id: 'btn_1', title: 'Option 1' }, ...]
 */
export async function sendInteractiveButtons(to, bodyText, buttons, name = '') {
  storage.addMessage(to, name, {
    from: 'bot',
    text: bodyText,
    buttons,
    type: 'interactive'
  });

  const formattedButtons = buttons.slice(0, 3).map((btn) => ({
    type: 'reply',
    reply: {
      id: btn.id,
      title: btn.title.slice(0, 20),
    },
  }));

  return await callWhatsAppApi('messages', {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'interactive',
    interactive: {
      type: 'button',
      body: { text: bodyText },
      action: {
        buttons: formattedButtons,
      },
    },
  });
}

/**
 * Test credentials against Meta Graph API
 */
export async function testMetaConnection() {
  if (!config.whatsappToken || !config.phoneNumberId) {
    return { ok: false, message: 'WhatsApp Token or Phone Number ID is missing in configuration.' };
  }

  try {
    const url = `${BASE_URL}/${config.phoneNumberId}?fields=verified_name,display_phone_number,quality_rating`;
    const res = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${config.whatsappToken}`,
      }
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error?.message || 'Meta API returned an error.' };
    }
    return {
      ok: true,
      verifiedName: data.verified_name || 'N/A',
      phoneNumber: data.display_phone_number || 'N/A',
      qualityRating: data.quality_rating || 'UNKNOWN'
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
