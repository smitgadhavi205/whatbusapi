/**
 * MessageStore: Tracks processed message IDs to prevent duplicate responses
 * (Meta Cloud API retries webhooks if the response takes > 5-15s),
 * and tracks simple conversation states per phone number.
 */
class MessageStore {
  constructor(ttlMs = 10 * 60 * 1000) {
    this.processedMessageIds = new Map(); // id -> timestamp
    this.userStates = new Map(); // phone -> { lastSeen: Date, step: string }
    this.ttlMs = ttlMs;

    // Periodic cleanup of stale IDs every 5 minutes
    setInterval(() => this.cleanup(), 5 * 60 * 1000).unref();
  }

  isDuplicate(messageId) {
    if (!messageId) return false;
    const now = Date.now();
    if (this.processedMessageIds.has(messageId)) {
      return true;
    }
    this.processedMessageIds.set(messageId, now);
    return false;
  }

  getUserState(phone) {
    return this.userStates.get(phone) || null;
  }

  setUserState(phone, state) {
    this.userStates.set(phone, {
      ...state,
      lastSeen: Date.now(),
    });
  }

  clearUserState(phone) {
    this.userStates.delete(phone);
  }

  cleanup() {
    const cutoff = Date.now() - this.ttlMs;
    for (const [id, time] of this.processedMessageIds.entries()) {
      if (time < cutoff) {
        this.processedMessageIds.delete(id);
      }
    }
  }
}

export const messageStore = new MessageStore();
