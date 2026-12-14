import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import { useAuth } from '../../core/auth/useAuth';
import { ProfileImage } from '../../shared/ui/ProfileImage';
import { formatGeorgianTimestamp } from '../../shared/ui/birthDateUtils';
import { formatShortName } from '../../shared/utils/profileFormatting';
import { JesterCrest } from '../ai/JesterCrest';
import { JesterAiChatPanel } from '../ai/JesterAiChatPanel';
import { ConversationRoom } from '../chat/ChatPage';
import '../chat/messaging.css';
import '../ai/jester-ai.css';

export function MessagesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [searchText, setSearchText] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [openingFriendId, setOpeningFriendId] = useState<string | null>(null);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 960 : true
  );

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 960);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const inbox = useQuery({
    queryKey: ['conversations', user?.id],
    queryFn: API.conversations.list,
    retry: 1,
    networkMode: 'always',
  });

  const quota = useQuery({
    queryKey: ['ai-quota', user?.id],
    queryFn: API.ai.getQuota,
    enabled: !!user,
    retry: false,
    staleTime: 30_000,
  });

  const connections = useQuery({
    queryKey: ['connections'],
    queryFn: API.connections.list,
    enabled: !!user && pickerOpen,
    staleTime: 30_000,
  });

  const sortedConversations = [...(inbox.data || [])].sort(
    (a, b) => new Date(b.last_activity_at).getTime() - new Date(a.last_activity_at).getTime()
  );

  const queryNorm = searchText.trim().toLowerCase();
  const filteredConversations = sortedConversations.filter((item) => {
    if (!queryNorm) return true;
    const hay = `${item.other_display_name || ''} ${item.last_message?.body || ''}`.toLowerCase();
    return hay.includes(queryNorm);
  });

  const acceptedFriends = (connections.data || []).filter((c) => c.status === 'accepted');

  const requestedConv = params.get('c') || '';
  const selectedThread =
    requestedConv === 'jester'
      ? 'jester'
      : sortedConversations.some((c) => c.id === requestedConv)
        ? requestedConv
        : sortedConversations[0]?.id || 'jester';

  const selectConversation = (target: string) => {
    if (!isDesktop) {
      navigate(target === 'jester' ? '/ai' : `/chat/${target}`);
      return;
    }
    const next = new URLSearchParams(params);
    next.set('c', target);
    setParams(next, { replace: true });
  };

  const handleStartWithFriend = async (friendUserId: string) => {
    if (openingFriendId) return;
    setOpeningFriendId(friendUserId);
    try {
      const conv = await API.conversations.createOrGetDirect(friendUserId);
      setPickerOpen(false);
      await inbox.refetch();
      if (isDesktop) {
        const next = new URLSearchParams(params);
        next.set('c', conv.id);
        setParams(next, { replace: true });
      } else {
        navigate(`/chat/${conv.id}`);
      }
    } finally {
      setOpeningFriendId(null);
    }
  };

  const jesterSubtitle =
    typeof quota.data?.remaining_free_questions === 'number'
      ? `პირადი მასხარა · დარჩა ${quota.data.remaining_free_questions}`
      : 'პირადი მასხარა · მზადაა დიალოგისთვის';

  return (
    <div className="messaging-page is-messenger" lang="ka">
      <div className="messenger-shell">
        <aside className="messenger-sidebar" aria-label="საუბრების სია">
          <header className="messenger-side-head">
            <div>
              <h1>საუბრები</h1>
              <p>ჯესტერი და პირადი მიმოწერები</p>
            </div>
            <button
              type="button"
              className="messenger-new-btn"
              aria-expanded={pickerOpen}
              onClick={() => setPickerOpen((open) => !open)}
            >
              {pickerOpen ? '×' : '+ ახალი'}
            </button>
          </header>

          {pickerOpen && (
            <div className="messenger-friend-picker" role="region" aria-label="აირჩიე მეგობარი საუბრისთვის">
              <div className="messenger-picker-head">
                <strong>დაიწყე საუბარი მეგობართან</strong>
                <Link to="/connections">ყველა →</Link>
              </div>
              {connections.isPending ? (
                <p role="status">მეგობრები იტვირთება…</p>
              ) : acceptedFriends.length === 0 ? (
                <p>
                  ჯერ არცერთი მიღებული კავშირი არ გაქვს.{' '}
                  <Link to="/discover">აღმოაჩინე ადამიანები →</Link>
                </p>
              ) : (
                <div className="messenger-picker-list">
                  {acceptedFriends.map((c) => {
                    const target = c.user_a_id === user?.id ? c.user_b_id : c.user_a_id;
                    const shortName = formatShortName(c.other_display_name || 'მეგობარი');
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={openingFriendId === target}
                        onClick={() => void handleStartWithFriend(target)}
                        className="messenger-picker-row"
                      >
                        <span className="messenger-picker-name">{shortName}</span>
                        <span>{openingFriendId === target ? 'იხსნება…' : 'მიწერა →'}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="messenger-search-wrap">
            <input
              id="messenger-search"
              name="messenger-search"
              type="search"
              className="messenger-search-input"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="მოძებნე საუბარი ან სახელი…"
              aria-label="საუბრებში ძიება"
            />
          </div>

          <div className="inbox-list">
            {/* Always #1: Pinned JESTER AI companion */}
            <button
              type="button"
              className={`inbox-row is-pinned-jester${isDesktop && selectedThread === 'jester' ? ' is-selected' : ''}`}
              onClick={() => selectConversation('jester')}
              data-conversation-id="jester-ai"
            >
              <span className="messaging-avatar is-jester-avatar">
                <JesterCrest size={42} />
              </span>
              <div className="inbox-copy">
                <div className="inbox-title-row">
                  <strong>JESTER</strong>
                  <span className="inbox-ai-badge">პირადი AI</span>
                </div>
                <p>{jesterSubtitle}</p>
              </div>
              <div className="inbox-meta">
                <span>#1</span>
              </div>
            </button>

            {inbox.isPending ? (
              <p role="status" className="messenger-status-pad">ადამიანებთან საუბრები იტვირთება…</p>
            ) : inbox.isError ? (
              <div role="alert" className="messenger-status-pad">
                <p>საუბრები ვერ ჩაიტვირთა.</p>
                <button type="button" onClick={() => inbox.refetch()}>
                  ხელახლა ცდა
                </button>
              </div>
            ) : !filteredConversations.length ? (
              <div className="messaging-empty">
                <h2>{queryNorm ? 'საუბარი ვერ მოიძებნა' : 'ადამიანთან საუბარი ჯერ არ დაწყებულა'}</h2>
                <p>დააჭირე „+ ახალი“ ან გადადი მეგობრებში, რომ დაიწყო პირადი მიმოწერა.</p>
                <Link to="/connections">მეგობრები და კავშირები</Link>
              </div>
            ) : (
              filteredConversations.map((item) => {
                const isActive = isDesktop && selectedThread === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`inbox-row${isActive ? ' is-selected' : ''}`}
                    onClick={() => selectConversation(item.id)}
                    data-conversation-id={item.id}
                  >
                    <span className="messaging-avatar">
                      {item.other_avatar_url ? (
                        <ProfileImage src={item.other_avatar_url} mediaSize="card" alt="" />
                      ) : (
                        <span aria-hidden="true">{(item.other_display_name || 'მ').charAt(0)}</span>
                      )}
                    </span>
                    <div className="inbox-copy">
                      <strong>{item.other_display_name || 'მომხმარებელი'}</strong>
                      <p>
                        {item.last_message
                          ? `${item.last_message.sender_user_id === user?.id ? 'შენ: ' : ''}${item.last_message.body}`
                          : 'მიმოწერა ჯერ არ დაწყებულა'}
                      </p>
                    </div>
                    <div className="inbox-meta">
                      <time dateTime={item.last_activity_at}>
                        {formatGeorgianTimestamp(item.last_activity_at)}
                      </time>
                      {item.unread_count > 0 && (
                        <span className="inbox-unread" aria-label={`${item.unread_count} წაუკითხავი შეტყობინება`}>
                          {item.unread_count}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {isDesktop && (
          <section className="messenger-stage" aria-label="აქტიური საუბარი">
            {selectedThread === 'jester' ? (
              <div className="messenger-jester-stage">
                <JesterAiChatPanel title="JESTER · პირადი დიალოგი" />
              </div>
            ) : (
              <ConversationRoom id={selectedThread} embedded />
            )}
          </section>
        )}
      </div>
    </div>
  );
}
