import type { AiMessageItem } from '../../core/api/types';

export type ChatAttempt = { fingerprint: string; key: string };

export function getChatAttempt(
  previous: ChatAttempt | null,
  fingerprint: string,
  createKey: () => string,
): ChatAttempt {
  return previous?.fingerprint === fingerprint ? previous : { fingerprint, key: createKey() };
}

export function discardUnconfirmedTurn(messages: AiMessageItem[], question: string): AiMessageItem[] {
  const user = messages[messages.length - 2];
  const assistant = messages[messages.length - 1];
  if (user?.role !== 'user' || user.content !== question || assistant?.role !== 'assistant') {
    return messages;
  }
  return messages.slice(0, -2);
}
