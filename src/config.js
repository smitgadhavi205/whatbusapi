import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT, 10) || 3000,
  webhookVerifyToken: process.env.WEBHOOK_VERIFY_TOKEN || '',
  whatsappToken: process.env.WHATSAPP_TOKEN || '',
  appSecret: process.env.META_APP_SECRET || process.env.APP_SECRET || '',
  phoneNumberId: process.env.PHONE_NUMBER_ID || '',
  apiVersion: process.env.API_VERSION || 'v21.0',
  businessName: process.env.BUSINESS_NAME || 'Support Team',
  // Optional AI responder (Gemini or OpenAI API key if desired)
  aiApiKey: process.env.AI_API_KEY || '',
  aiProvider: process.env.AI_PROVIDER || 'none', // 'gemini' | 'openai' | 'none'
};

export function getPublicCredentialStatus() {
  const token = config.whatsappToken || '';
  const verifyToken = config.webhookVerifyToken || '';
  const phoneId = config.phoneNumberId || '';

  return {
    isTokenSet: Boolean(token && token !== 'EAA...'),
    tokenMasked: token && token.length > 10 ? `${token.slice(0, 4)}••••••••${token.slice(-4)}` : (token ? '••••••••' : 'Not Configured'),
    isVerifyTokenSet: Boolean(verifyToken),
    verifyTokenMasked: verifyToken && verifyToken.length > 6 ? `${verifyToken.slice(0, 2)}••••••••${verifyToken.slice(-2)}` : (verifyToken ? '••••••••' : 'Not Configured'),
    isPhoneIdSet: Boolean(phoneId),
    phoneNumberId: phoneId,
    isAppSecretSet: Boolean(config.appSecret),
    apiVersion: config.apiVersion
  };
}

export function validateConfig() {
  const missing = [];
  if (!config.whatsappToken) missing.push('WHATSAPP_TOKEN');
  if (!config.phoneNumberId) missing.push('PHONE_NUMBER_ID');
  if (!config.webhookVerifyToken) missing.push('WEBHOOK_VERIFY_TOKEN');

  if (missing.length > 0) {
    console.warn(`[WARNING] Missing environment variables: ${missing.join(', ')}`);
    console.warn('Set them in your .env file or environment before handling live traffic.');
  }
}
