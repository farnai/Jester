import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import { ApiClientError } from '../../core/api/client';
import { useAuth } from '../../core/auth/useAuth';
import { trackEvent } from '../../core/analytics/analytics';
import type { AiDailyContextInput, AiMessageItem, AiQuotaResponse } from '../../core/api/types';
import './jester-ai.css';

interface JesterAiChatPanelProps {
  initialContext?: AiDailyContextInput | null;
  onClose?: () => void;
  title?: string;
}

function getStorageKey(userId?: string | null) {
  return userId ? `jester_ai_conv_${userId}` : 'jester_ai_conv_anon';
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const JesterAiChatPanel: React.FC<JesterAiChatPanelProps> = ({
  initialContext,
  onClose,
  title = 'ჰკითხე ჯესტერს',
}) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const storageKey = getStorageKey(user?.id);

  const [conversationId, setConversationId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.sessionStorage.getItem(storageKey);
  });

  const starterPrompt = initialContext?.label
    ? `დღის ენერგია: ${initialContext.label} — რას მირჩევ დღეს ამ განწყობაზე?`
    : '';

  const [inputText, setInputText] = useState<string>(starterPrompt);
  const [messages, setMessages] = useState<AiMessageItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quotaOverride, setQuotaOverride] = useState<Partial<AiQuotaResponse> | null>(null);
  const pendingKeyRef = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const quotaQuery = useQuery({
    queryKey: ['ai-quota', user?.id],
    queryFn: API.ai.getQuota,
    enabled: !!user,
    retry: false,
  });

  const historyQuery = useQuery({
    queryKey: ['ai-conversation', conversationId],
    queryFn: () => API.ai.getConversation(conversationId!),
    enabled: !!user && !!conversationId,
    retry: false,
  });

  useEffect(() => {
    if (historyQuery.data?.messages && historyQuery.data.messages.length > 0) {
      setMessages(historyQuery.data.messages);
    }
  }, [historyQuery.data]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  const activeQuota: Partial<AiQuotaResponse> | undefined = quotaOverride || quotaQuery.data;
  const remaining = activeQuota?.remaining_free_questions;
  const giftAvailable = Boolean(activeQuota?.gift_available);
  const giftClaimed = Boolean(activeQuota?.gift_claimed);
  const isPaid = Boolean(activeQuota?.is_paid_user);
  const isExhausted = !isPaid && remaining === 0;

  const sendMutation = useMutation({
    mutationFn: async (payload: { message: string; idempotencyKey: string }) => {
      return API.ai.chat({
        message: payload.message,
        conversation_id: conversationId || undefined,
        idempotency_key: payload.idempotencyKey,
        daily_context: initialContext || undefined,
      });
    },
    onSuccess: (res, vars) => {
      trackEvent('jester_ai_question_sent', {
        remaining: res.usage?.remaining_free_questions ?? -1,
      });
      setErrorMsg(null);
      pendingKeyRef.current = null;
      if (res.conversation_id) {
        setConversationId(res.conversation_id);
        if (typeof window !== 'undefined') {
          window.sessionStorage.setItem(storageKey, res.conversation_id);
        }
      }
      setMessages((prev) => [
        ...prev,
        { role: 'user', content: vars.message },
        { role: 'assistant', content: res.response },
      ]);
      setInputText('');
      if (res.usage) {
        setQuotaOverride({
          remaining_free_questions: res.usage.remaining_free_questions,
          is_paid_user: res.usage.is_paid_user,
          gift_available: res.usage.gift_available,
          gift_claimed: res.usage.gift_claimed,
        });
      }
      void queryClient.invalidateQueries({ queryKey: ['ai-quota', user?.id] });
    },
    onError: (err: unknown) => {
      if (err instanceof ApiClientError && err.statusCode === 402) {
        const body = err.data || {};
        setQuotaOverride({
          remaining_free_questions: body.remaining_free_questions ?? 0,
          gift_available: Boolean(body.gift_available),
          gift_claimed: Boolean(body.gift_claimed),
          is_paid_user: false,
        });
        setErrorMsg(null);
        return;
      }
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'JesterAI-სთან დაკავშირება ვერ მოხერხდა.';
      setErrorMsg(message);
    },
  });

  const claimGiftMutation = useMutation({
    mutationFn: API.ai.claimGift,
    onSuccess: (res) => {
      trackEvent('jester_ai_gift_claimed', { gift_amount: res.gift_questions_amount });
      setErrorMsg(null);
      setQuotaOverride(res);
      void queryClient.invalidateQueries({ queryKey: ['ai-quota', user?.id] });
    },
    onError: (err: unknown) => {
      setErrorMsg(err instanceof Error ? err.message : 'საჩუქრის გააქტიურება ვერ მოხერხდა.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || sendMutation.isPending) return;
    if (!pendingKeyRef.current) {
      pendingKeyRef.current = createIdempotencyKey();
    }
    sendMutation.mutate({ message: trimmed, idempotencyKey: pendingKeyRef.current });
  };

  return (
    <div className="jester-ai-panel" data-clarity-mask="true" lang="ka">
      <div className="jester-ai-header">
        <div>
          <h3 className="jester-ai-title">{title}</h3>
          <p className="jester-ai-subtitle">
            პირადი ასისტენტი მხოლოდ უსაფრთხო სიმბოლური კონტექსტით
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {typeof remaining === 'number' && (
            <span className="jester-ai-quota-pill">
              {isPaid ? '✦ ულიმიტო' : `დარჩა ${remaining} კითხვა`}
            </span>
          )}
          {onClose && (
            <button
              type="button"
              className="home-modal-close-btn"
              onClick={onClose}
              aria-label="დახურვა"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {initialContext?.label && (
        <div className="jester-ai-context-chip">
          <strong>დღის ენერგიის კონტექსტი{initialContext.date ? ` · ${initialContext.date}` : ''}</strong>
          <span>{initialContext.label}</span>
        </div>
      )}

      <div className="jester-ai-messages" ref={listRef} role="log" aria-live="polite">
        {messages.length === 0 ? (
          <p className="jester-ai-empty">
            დაუსვი ჯესტერს კითხვა დღევანდელ განწყობაზე ან საკუთარ თავზე. საუბარი დაცულია და პირადი
            დაბადების კოორდინატები AI-ს არ გადაეცემა.
          </p>
        ) : (
          messages.map((m, idx) => (
            <div
              key={`${idx}-${m.role}`}
              className={`jester-ai-msg ${m.role === 'user' ? 'is-user' : 'is-assistant'}`}
            >
              {m.content}
            </div>
          ))
        )}
      </div>

      {isExhausted && giftAvailable && !giftClaimed && (
        <div className="jester-ai-gift-banner" role="region" aria-label="საჩუქარი კითხვები">
          <p>
            სამი კითხვა უკვე ამოწურე, მაგრამ მეფის მასხარა ასე ადვილად არ ქრება — კიდევ 5 საჩუქარი
            კითხვა შენია.
          </p>
          <button
            type="button"
            className="home-btn home-btn-primary"
            disabled={claimGiftMutation.isPending}
            onClick={() => claimGiftMutation.mutate()}
          >
            {claimGiftMutation.isPending ? 'აქტიურდება…' : '+5 საჩუქარი · მიიღე 5 საჩუქარი კითხვა'}
          </button>
        </div>
      )}

      {isExhausted && (!giftAvailable || giftClaimed) && (
        <div className="jester-ai-gift-banner" role="status">
          <p>
            უფასო კითხვების ლიმიტი ამოწურულია (3 საწყისი + 5 საჩუქარი). დამატებითი პაკეტები
            გაშვების შემდეგ გაიხსნება („მალე“).
          </p>
        </div>
      )}

      {errorMsg && (
        <p className="jester-ai-error" role="alert">
          {errorMsg}
        </p>
      )}

      <form className="jester-ai-composer" onSubmit={handleSubmit}>
        <textarea
          className="jester-ai-textarea"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="ჰკითხე ჯესტერს…"
          maxLength={2000}
          disabled={sendMutation.isPending || isExhausted}
          aria-label="კითხვა ჯესტერისთვის"
        />
        <button
          type="submit"
          className="home-btn home-btn-primary"
          disabled={sendMutation.isPending || !inputText.trim() || isExhausted}
        >
          {sendMutation.isPending ? 'ფიქრობს…' : 'გაგზავნა'}
        </button>
      </form>

      <p className="jester-ai-privacy-foot">
        ✓ დაბადების თარიღი, ზუსტი დრო, კოორდინატები და პირადი მიმოწერა AI-ს არ გადაეცემა.
      </p>
    </div>
  );
};
