import { config } from './config.js';
import {
  sendTextMessage,
  sendInteractiveButtons,
} from './whatsapp.js';
import { messageStore } from './messageStore.js';
import { storage } from './storage.js';

/**
 * Main dispatcher for incoming client messages
 */
export async function handleIncomingMessage(message, senderProfile) {
  const senderPhone = message.from;
  const senderName = senderProfile?.name || 'Customer';
  const messageType = message.type;

  let textContent = '';
  let buttonId = null;

  if (messageType === 'text') {
    textContent = (message.text?.body || '').trim();
  } else if (messageType === 'interactive') {
    if (message.interactive?.type === 'button_reply') {
      buttonId = message.interactive.button_reply?.id;
      textContent = message.interactive.button_reply?.title;
    } else if (message.interactive?.type === 'list_reply') {
      buttonId = message.interactive.list_reply?.id;
      textContent = message.interactive.list_reply?.title;
    }
  } else {
    // Record media in conversation history
    storage.addMessage(senderPhone, senderName, {
      from: 'client',
      text: `[Attachment: ${messageType}]`,
      type: messageType
    });
    storage.logEvent('INFO', `Received attachment (${messageType}) from ${senderName} (${senderPhone})`);

    const settings = storage.getSettings();
    await sendTextMessage(
      senderPhone,
      `Hello ${senderName}! We received your attachment. Our team has been notified. You can reply *menu* to explore automated options.`,
      'bot',
      senderName
    );
    return;
  }

  // Record incoming client message in conversation database
  storage.addMessage(senderPhone, senderName, {
    from: 'client',
    text: textContent,
    type: 'text'
  });
  storage.logEvent('INFO', `Message received from ${senderName} (${senderPhone}): "${textContent}"`);

  // Handle Button / List selections
  if (buttonId) {
    await handleSelection(senderPhone, senderName, buttonId);
    return;
  }

  // Handle Text commands / keywords
  await handleTextQuery(senderPhone, senderName, textContent);
}

/**
 * Handle button clicks and list actions
 */
export async function handleSelection(phone, name, actionId) {
  const settings = storage.getSettings();

  switch (actionId) {
    case 'btn_services':
    case 'list_services':
      await sendTextMessage(phone, settings.servicesText, 'bot', name);
      break;

    case 'btn_hours':
    case 'list_hours':
      await sendTextMessage(phone, settings.hoursText, 'bot', name);
      break;

    case 'btn_human':
    case 'list_human':
      messageStore.setUserState(phone, { waitingForHuman: true });
      storage.setWaitingForHuman(phone, true);
      storage.logEvent('WARN', `Client ${name} (${phone}) requested a live human agent.`);
      await sendTextMessage(phone, settings.humanHandoffText, 'bot', name);
      break;

    case 'list_pricing':
      await sendTextMessage(phone, settings.pricingText, 'bot', name);
      break;

    default:
      await sendMainMenu(phone, name);
      break;
  }
}

/**
 * Handle free-form text input and keywords
 */
export async function handleTextQuery(phone, name, text) {
  const lower = text.toLowerCase().trim();
  const settings = storage.getSettings();

  // Greetings & Menu triggers
  if (['hi', 'hello', 'hey', 'start', 'menu', 'help', 'options', 'hola'].includes(lower)) {
    await sendMainMenu(phone, name);
    return;
  }

  // Numeric menu selections (1, 2, 3, 4)
  if (['1', '1.', '#1'].includes(lower)) {
    await handleSelection(phone, name, 'btn_services');
    return;
  }
  if (['2', '2.', '#2'].includes(lower)) {
    await handleSelection(phone, name, 'btn_hours');
    return;
  }
  if (['3', '3.', '#3'].includes(lower)) {
    await handleSelection(phone, name, 'btn_human');
    return;
  }
  if (['4', '4.', '#4'].includes(lower)) {
    await handleSelection(phone, name, 'list_pricing');
    return;
  }

  // Check Knowledge Base FAQs
  if (Array.isArray(settings.faqs)) {
    for (const faq of settings.faqs) {
      const qLower = (faq.question || '').toLowerCase().trim();
      if (qLower && (lower.includes(qLower) || qLower.includes(lower))) {
        await sendTextMessage(phone, `*FAQ: ${faq.question}*\n\n${faq.answer}`, 'bot', name);
        return;
      }
    }
  }

  // Check custom user-defined keywords from dashboard
  if (Array.isArray(settings.customKeywords)) {
    for (const item of settings.customKeywords) {
      if (item.keyword && lower.includes(item.keyword.toLowerCase().trim())) {
        await sendTextMessage(phone, item.reply, 'bot', name);
        return;
      }
    }
  }

  // Core Keywords
  if (lower.includes('price') || lower.includes('pricing') || lower.includes('cost') || lower.includes('fee')) {
    await handleSelection(phone, name, 'list_pricing');
    return;
  }

  if (lower.includes('hour') || lower.includes('time') || lower.includes('open') || lower.includes('when')) {
    await handleSelection(phone, name, 'btn_hours');
    return;
  }

  if (lower.includes('service') || lower.includes('product') || lower.includes('what do you do')) {
    await handleSelection(phone, name, 'btn_services');
    return;
  }

  if (lower.includes('agent') || lower.includes('human') || lower.includes('support') || lower.includes('representative') || lower.includes('person')) {
    await handleSelection(phone, name, 'btn_human');
    return;
  }

  // Optional AI answering if API key is provided
  if (config.aiApiKey && config.aiProvider !== 'none') {
    const aiAnswer = await generateAiResponse(text, name);
    if (aiAnswer) {
      await sendTextMessage(phone, aiAnswer, 'bot', name);
      return;
    }
  }

  // Fallback response
  const customFallback = settings.fallbackText ? `Thank you, *${name}*! 🙏\n\n${settings.fallbackText}` : null;
  const fallback = customFallback || (`Thank you for reaching out, *${name}*! 🙏\n\n` +
    `Our 24/7 assistant received your message:\n` +
    `"${text}"\n\n` +
    `Choose an option below or reply *agent* to speak with our live team:`);

  await sendInteractiveButtons(
    phone,
    fallback,
    [
      { id: 'btn_services', title: '💼 Services' },
      { id: 'btn_hours', title: '🕒 Hours' },
      { id: 'btn_human', title: '🙋‍♂️ Talk to Human' },
    ],
    name
  );
}

/**
 * Send the main interactive menu
 */
export async function sendMainMenu(phone, name) {
  const settings = storage.getSettings();
  const greeting = `Hello *${name}*! 👋 Welcome to *${settings.businessName}* 24/7 Assistant.\n\n${settings.greetingText}`;

  const buttons = [
    { id: 'btn_services', title: '💼 Services' },
    { id: 'btn_hours', title: '🕒 Working Hours' },
    { id: 'btn_human', title: '🙋‍♂️ Talk to Human' },
  ];

  try {
    await sendInteractiveButtons(phone, greeting, buttons, name);
  } catch (err) {
    const textMenu = `${greeting}\n\n` +
      `1️⃣ Reply *1* for Services\n` +
      `2️⃣ Reply *2* for Working Hours\n` +
      `3️⃣ Reply *3* to Talk to an Agent\n` +
      `4️⃣ Reply *pricing* for Pricing Details`;
    await sendTextMessage(phone, textMenu, 'bot', name);
  }
}

/**
 * Optional AI query handler (e.g. Gemini)
 */
async function generateAiResponse(prompt, userName) {
  const settings = storage.getSettings();
  try {
    if (config.aiProvider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${config.aiApiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: `You are a polite, helpful 24/7 customer support representative for ${settings.businessName}. Respond concisely for WhatsApp (under 100 words). Customer name is ${userName}. Query: "${prompt}"`
            }]
          }]
        })
      });
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    }
  } catch (e) {
    storage.logEvent('ERROR', `AI generation error: ${e.message}`);
  }
  return null;
}
