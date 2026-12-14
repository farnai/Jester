import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import { ApiClientError } from '../../core/api/client';
import { useAuth } from '../../core/auth/useAuth';
import { trackEvent } from '../../core/analytics/analytics';
import { WalletModal } from '../wallet/WalletModal';
import { useWallet } from '../wallet/useWallet';
import { JesterCrest } from './JesterCrest';
import { discardUnconfirmedTurn, getChatAttempt, type ChatAttempt } from './chatRecovery';
import type {
  AiDailyContextInput,
  AiMessageItem,
  AiQuotaResponse,
  AiSurfaceContextInput,
} from '../../core/api/types';
import './jester-ai.css';

interface JesterAiChatPanelProps {
  initialContext?: AiDailyContextInput | null;
  surfaceContext?: AiSurfaceContextInput | null;
  onClose?: () => void;
  onBackToList?: () => void;
  expandHref?: string;
  compact?: boolean;
  title?: string;
}

function getStorageKey(userId?: string | null) {
  return userId ? `jester_ai_conv_${userId}` : 'jester_ai_conv_anon';
}

function readStoredConvId(key: string): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(key) || window.sessionStorage.getItem(key);
}

function writeStoredConvId(key: string, val: string | null) {
  if (typeof window === 'undefined') return;
  if (val) {
    window.localStorage.setItem(key, val);
    window.sessionStorage.setItem(key, val);
  } else {
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
  }
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildStarterChips(
  daily?: AiDailyContextInput | null,
  surface?: AiSurfaceContextInput | null
): string[] {
  if (surface?.surface === 'compare' || surface?.surface === 'person_profile') {
    const who = surface.target_name ? `${surface.target_name}-თან` : 'ჩვენს შორის';
    return [
      `რას ხედავ ${who} კომუნიკაციაში ყველაზე ზუსტად?`,
      'სად შეიძლება გავიჭედოთ ურთიერთობაში?',
      'რა კითხვით დავიწყო საუბარი უხერხულობის გარეშე?',
    ];
  }
  if (surface?.surface === 'me') {
    return [
      'ჩემი ხასიათის მთავარი ძლიერი მხარე რა არის?',
      'ურთიერთობებში რა მახეს ვუბრუნდები ხოლმე?',
      'რა გარემო ან ადამიანები მიხდება ყველაზე მეტად?',
    ];
  }
  if (daily?.label) {
    return [
      `დღის ენერგია (${daily.label}) — რაში მეშლება ხელი დღეს?`,
      'რა მახეს დავუფრთხე დღევანდელ განწყობაზე?',
      'ჩემი ხასიათის მიხედვით ერთი ზუსტი რჩევა მომეცი.',
    ];
  }
  return [
    'ჩემი ყველაზე აბსურდული თავის მართლება რა არის?',
    'დღეს რა თვისება მეხმარება და რა მაფერხებს?',
    'მითხარი ის სიმართლე, რასაც თავს ვარიდებ.',
  ];
}

export const JesterAiChatPanel: React.FC<JesterAiChatPanelProps> = ({
  initialContext,
  surfaceContext,
  onClose,
  onBackToList,
  expandHref,
  compact = false,
  title = 'ჰკითხე ჯესტერს',
}) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { wallet } = useWallet();
  const storageKey = getStorageKey(user?.id);

  const [conversationId, setConversationId] = useState<string | null>(() => readStoredConvId(storageKey));

  useEffect(() => {
    setConversationId(readStoredConvId(storageKey));
    setMessages([]);
  }, [storageKey]);

  const starterPrompt = initialContext?.label
    ? `დღის ენერგია: ${initialContext.label} — რას მირჩევ დღეს ამ განწყობაზე?`
    : surfaceContext?.surface === 'compare' && surfaceContext.target_name
      ? `${surfaceContext.target_name}-თან ჩვენი დინამიკა გამიშიფრე მოკლედ.`
      : '';

  const [inputText, setInputText] = useState<string>(starterPrompt);
  const [messages, setMessages] = useState<AiMessageItem[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [wasStopped, setWasStopped] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quotaOverride, setQuotaOverride] = useState<Partial<AiQuotaResponse> | null>(null);
  const [walletOpen, setWalletOpen] = useState(false);
  const pendingAttemptRef = useRef<ChatAttempt | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (starterPrompt && messages.length === 0 && !inputText.trim()) {
      setInputText(starterPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [starterPrompt]);

  const quotaQuery = useQuery({
    queryKey: ['ai-quota', user?.id],
    queryFn: API.ai.getQuota,
    enabled: !!user,
    retry: false,
  });

  const historyQuery = useQuery({
    queryKey: ['ai-conversation', user?.id, conversationId],
    queryFn: () => API.ai.getConversation(conversationId!),
    enabled: !!user && !!conversationId && !isStreaming,
    retry: false,
  });

  useEffect(() => {
    if (historyQuery.data?.messages && historyQuery.data.messages.length > 0 && !isStreaming) {
      setMessages(historyQuery.data.messages);
    }
  }, [historyQuery.data, isStreaming]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length, messages[messages.length - 1]?.content]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const activeQuota: Partial<AiQuotaResponse> | undefined = quotaOverride || quotaQuery.data;
  const remaining = activeQuota?.remaining_free_questions;
  const giftAvailable = Boolean(activeQuota?.gift_available);
  const giftClaimed = Boolean(activeQuota?.gift_claimed);
  const promoGiftEnabled = activeQuota?.promo_gift_enabled ?? true;
  const isPaid = Boolean(activeQuota?.is_paid_user);
  const walletBalance = activeQuota?.wallet_balance ?? wallet?.balance ?? 0;
  const packStarsCost = activeQuota?.pack_stars_cost ?? 5;
  const packQuestionsAmount = activeQuota?.pack_questions_amount ?? 5;
  const isExhausted = !isPaid && remaining === 0;

  const starterChips = useMemo(
    () => buildStarterChips(initialContext, surfaceContext),
    [initialContext, surfaceContext]
  );

  const sendMutation = useMutation({
    mutationFn: async (payload: { message: string; idempotencyKey: string }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setErrorMsg(null);
      setWasStopped(false);
      setIsStreaming(true);
      setMessages((prev) => [
        ...prev,
        { role: 'user', content: payload.message },
        { role: 'assistant', content: '' },
      ]);
      setInputText('');

      let doneResponse: {
        conversation_id: string;
        response: string;
        usage?: AiQuotaResponse | any;
      } | null = null;

      try {
        await API.ai.streamChat(
          {
            message: payload.message,
            conversation_id: conversationId || undefined,
            idempotency_key: payload.idempotencyKey,
            daily_context: initialContext || undefined,
            surface_context: surfaceContext || undefined,
          },
          {
            onMeta: (meta) => {
              if (meta.conversation_id) {
                setConversationId(meta.conversation_id);
                writeStoredConvId(storageKey, meta.conversation_id);
              }
            },
            onDelta: (delta) => {
              setMessages((prev) => {
                if (prev.length === 0) return prev;
                const copy = [...prev];
                const last = copy[copy.length - 1];
                if (last.role === 'assistant') {
                  copy[copy.length - 1] = { ...last, content: last.content + delta };
                }
                return copy;
              });
            },
            onDone: (res) => {
              doneResponse = res;
              if (res.conversation_id) {
                setConversationId(res.conversation_id);
                writeStoredConvId(storageKey, res.conversation_id);
              }
              setMessages((prev) => {
                if (prev.length === 0) return prev;
                const copy = [...prev];
                copy[copy.length - 1] = { role: 'assistant', content: res.response };
                return copy;
              });
            },
          },
          controller.signal
        );
      } catch (err) {
        // Until the terminal event confirms persistence, the pair is only optimistic.
        setMessages((prev) => discardUnconfirmedTurn(prev, payload.message));
        setInputText((curr) => curr || payload.message);
        if (controller.signal.aborted) {
          setWasStopped(true);
          throw new DOMException('Cancelled', 'AbortError');
        }
        throw err;
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setIsStreaming(false);
      }

      return doneResponse;
    },
    onSuccess: (res: any) => {
      pendingAttemptRef.current = null;
      if (!res) return;
      trackEvent('jester_ai_question_sent', {
        remaining: res.usage?.remaining_free_questions ?? -1,
      });
      if (res.usage) {
        const nextUsage = {
          remaining_free_questions: res.usage.remaining_free_questions,
          is_paid_user: res.usage.is_paid_user,
          gift_available: res.usage.gift_available,
          gift_claimed: res.usage.gift_claimed,
          paid_credits: res.usage.paid_credits,
          promo_gift_enabled: res.usage.promo_gift_enabled,
        };
        setQuotaOverride((prev) => ({
          ...(prev || {}),
          ...nextUsage,
        }));
        queryClient.setQueryData(['ai-quota', user?.id], (curr: Record<string, unknown> | undefined) => ({
          ...(curr || {}),
          ...nextUsage,
        }));
      }
      void queryClient.invalidateQueries({ queryKey: ['ai-quota', user?.id] });
    },
    onError: (err: unknown) => {
      if (err instanceof DOMException && err.name === 'AbortError') {
        void queryClient.invalidateQueries({ queryKey: ['ai-quota', user?.id] });
        return;
      }
      if (err instanceof ApiClientError && err.statusCode === 402) {
        const body = err.data || {};
        setQuotaOverride((prev) => ({
          ...(prev || {}),
          remaining_free_questions: body.remaining_free_questions ?? 0,
          gift_available: Boolean(body.gift_available),
          gift_claimed: Boolean(body.gift_claimed),
          promo_gift_enabled: body.promo_gift_enabled ?? true,
          is_paid_user: false,
        }));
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

  const unlockPackMutation = useMutation({
    mutationFn: async () => {
      return API.ai.unlockPack(createIdempotencyKey());
    },
    onSuccess: (res) => {
      trackEvent('jester_ai_pack_unlocked', { stars_spent: res.stars_spent ?? packStarsCost });
      setErrorMsg(null);
      setQuotaOverride(res);
      void queryClient.invalidateQueries({ queryKey: ['ai-quota', user?.id] });
      void queryClient.invalidateQueries({ queryKey: ['wallet-me'] });
      void queryClient.invalidateQueries({ queryKey: ['wallet-transactions'] });
    },
    onError: (err: unknown) => {
      setErrorMsg(err instanceof Error ? err.message : 'პაკეტის გახსნა ვერ მოხერხდა.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || sendMutation.isPending || isStreaming) return;
    const fingerprint = JSON.stringify([storageKey, trimmed, initialContext ?? null, surfaceContext ?? null]);
    const attempt = getChatAttempt(pendingAttemptRef.current, fingerprint, createIdempotencyKey);
    pendingAttemptRef.current = attempt;
    sendMutation.mutate({ message: trimmed, idempotencyKey: attempt.key });
  };

  const handleNewConversation = () => {
    if (isStreaming) return;
    abortRef.current?.abort();
    pendingAttemptRef.current = null;
    setConversationId(null);
    writeStoredConvId(storageKey, null);
    setMessages([]);
    setWasStopped(false);
    setErrorMsg(null);
  };

  return (
    <div className={`jester-ai-panel ${compact ? 'is-compact' : ''}`} data-clarity-mask="true" lang="ka">
      <div className="jester-ai-header">
        <div className="jester-ai-header-identity">
          {onBackToList && (
            <button
              type="button"
              className="jester-ai-icon-btn"
              onClick={onBackToList}
              aria-label="საუბრების სიაზე დაბრუნება"
              title="ყველა საუბარი"
            >
              ←
            </button>
          )}
          <JesterCrest size={compact ? 34 : 40} />
          <div className="jester-ai-header-copy">
            <h3 className="jester-ai-title">{title}</h3>
            <p className="jester-ai-subtitle">შენი პირადი მასხარა</p>
          </div>
        </div>

        <div className="jester-ai-header-actions">
          {typeof remaining === 'number' && (
            <span className="jester-ai-quota-pill">
              {isPaid ? '✦ ულიმიტო' : `დარჩა ${remaining}`}
            </span>
          )}
          {messages.length > 0 && (
            <button
              type="button"
              className="jester-ai-icon-btn"
              onClick={handleNewConversation}
              disabled={isStreaming}
              title="ახალი დიალოგი"
              aria-label="ახალი დიალოგის დაწყება"
            >
              ↺
            </button>
          )}
          {expandHref && (
            <Link
              to={expandHref}
              onClick={onClose}
              className="jester-ai-icon-btn"
              title="სრულ ეკრანზე გახსნა"
              aria-label="სრულ ეკრანზე გახსნა"
            >
              ⤢
            </Link>
          )}
          {onClose && (
            <button
              type="button"
              className="jester-ai-icon-btn"
              onClick={onClose}
              aria-label="დახურვა"
              title="ჩაკეცვა"
            >
              —
            </button>
          )}
        </div>
      </div>

      {(initialContext?.label || surfaceContext?.title) && (
        <div className="jester-ai-context-chip">
          <strong>
            {surfaceContext?.surface === 'compare' || surfaceContext?.surface === 'person_profile'
              ? `პროფილისა და შეწყობის კონტექსტი${surfaceContext.target_name ? ` · ${surfaceContext.target_name}` : ''}`
              : surfaceContext?.surface === 'me'
                ? 'პირადი პორტრეტის კონტექსტი'
                : `დღის ენერგია${initialContext?.date ? ` · ${initialContext.date}` : ''}`}
          </strong>
          <span>{surfaceContext?.title || initialContext?.label}</span>
        </div>
      )}

      <div className="jester-ai-messages" ref={listRef} role="log" aria-live="polite">
        {conversationId && historyQuery.isPending && !isStreaming && messages.length === 0 ? (
          <p className="jester-ai-empty" role="status">საუბარი იტვირთება…</p>
        ) : conversationId && historyQuery.isError && !isStreaming && messages.length === 0 ? (
          <div className="jester-ai-empty-wrap">
            <p className="jester-ai-empty" role="alert">საუბრის ისტორია ვერ ჩაიტვირთა.</p>
            <button type="button" className="jester-ai-starter-chip" onClick={() => void historyQuery.refetch()}>
              თავიდან ცდა
            </button>
          </div>
        ) : messages.length === 0 ? (
          <div className="jester-ai-empty-wrap">
            <p className="jester-ai-empty">
              რა გინდა დღეს უკეთ გაიგო საკუთარ თავზე ან შენს ურთიერთობებზე?
            </p>
            <div className="jester-ai-starter-chips">
              {starterChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="jester-ai-starter-chip"
                  onClick={() => setInputText(chip)}
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, idx) => {
            const isActiveStreamBubble = isStreaming && idx === messages.length - 1 && m.role === 'assistant';
            return (
              <div
                key={`${idx}-${m.role}`}
                className={`jester-ai-msg ${m.role === 'user' ? 'is-user' : 'is-assistant'} ${
                  isActiveStreamBubble ? 'is-streaming' : ''
                }`}
              >
                {m.role === 'assistant' && (
                  <div className="jester-ai-msg-role">
                    <JesterCrest size={18} />
                    <span>JESTER</span>
                  </div>
                )}
                <div className="jester-ai-msg-body">
                  {m.content || (isActiveStreamBubble ? 'ჯესტერი აყალიბებს პასუხს…' : '')}
                </div>
              </div>
            );
          })
        )}
      </div>

      {isExhausted && promoGiftEnabled && giftAvailable && !giftClaimed && (
        <div className="jester-ai-gift-banner" role="region" aria-label="საჩუქარი კითხვები">
          <p>
            სამი უფასო კითხვა ამოიწურა, მაგრამ აქციით კიდევ +{activeQuota?.gift_questions_amount ?? 5}{' '}
            საჩუქარი კითხვა გელოდება.
          </p>
          <button
            type="button"
            className="home-btn home-btn-primary"
            disabled={claimGiftMutation.isPending}
            onClick={() => claimGiftMutation.mutate()}
          >
            {claimGiftMutation.isPending
              ? 'აქტიურდება…'
              : `+${activeQuota?.gift_questions_amount ?? 5} საჩუქარი · აქტივაცია`}
          </button>
        </div>
      )}

      {isExhausted && (
        <div className="jester-ai-wallet-banner" role="region" aria-label="ვარსკვლავებით გაგრძელება">
          <div className="jester-ai-wallet-row">
            <strong>საუბრის გაგრძელება ვარსკვლავებით</strong>
            <span className="jester-ai-stars-chip">✦ {walletBalance}</span>
          </div>
          <p>
            გახსენი +{packQuestionsAmount} კითხვის პაკეტი ({packStarsCost} ✦). ფასი ტესტირების რეჟიმშია.
          </p>
          {walletBalance >= packStarsCost ? (
            <button
              type="button"
              className="home-btn home-btn-primary"
              disabled={unlockPackMutation.isPending}
              onClick={() => unlockPackMutation.mutate()}
            >
              {unlockPackMutation.isPending
                ? 'იხსნება…'
                : `გახსენი +${packQuestionsAmount} კითხვა · ${packStarsCost} ✦`}
            </button>
          ) : (
            <button
              type="button"
              className="home-btn home-btn-secondary"
              onClick={() => setWalletOpen(true)}
            >
              შეავსე ვარსკვლავები (საჭიროა {packStarsCost} ✦)
            </button>
          )}
        </div>
      )}

      {wasStopped && (
        <p className="jester-ai-stop-status" role="status">პასუხი შეწყდა. კითხვა შენახულია ველში.</p>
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
          aria-label="ჰკითხე ჯესტერს"
          rows={2}
          maxLength={2000}
          disabled={sendMutation.isPending || isStreaming || isExhausted}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              handleSubmit(e);
            }
          }}
        />
        {isStreaming ? (
          <button
            key="stop"
            type="button"
            className="jester-ai-send-btn"
            onClick={() => abortRef.current?.abort()}
            aria-label="პასუხის შეწყვეტა"
            title="პასუხის შეწყვეტა"
          >
            <span aria-hidden="true">■</span>
          </button>
        ) : (
          <button
            key="send"
            type="submit"
            className="jester-ai-send-btn"
            disabled={!inputText.trim() || sendMutation.isPending || isExhausted}
            aria-label="გაგზავნა"
          >
            <span aria-hidden="true">→</span>
          </button>
        )}
      </form>

      <p className="jester-ai-privacy-foot">
        დაბადების თარიღი და ზუსტი კოორდინატები AI-ს არ გადაეცემა.
      </p>

      <WalletModal isOpen={walletOpen} onClose={() => setWalletOpen(false)} />
    </div>
  );
};
