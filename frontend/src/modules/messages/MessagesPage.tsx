import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import { useAuth } from '../../core/auth/useAuth';
import { ProfileImage } from '../../shared/ui/ProfileImage';
import { JesterCrest } from '../ai/JesterCrest';
import '../chat/messaging.css';
import '../ai/jester-ai.css';

export function MessagesPage() {
  const { user } = useAuth();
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

  const sortedConversations = [...(inbox.data || [])].sort(
    (a, b) => new Date(b.last_activity_at).getTime() - new Date(a.last_activity_at).getTime()
  );

  const jesterSubtitle =
    typeof quota.data?.remaining_free_questions === 'number'
      ? `სამეფო კარის მასხარა · დარჩა ${quota.data.remaining_free_questions} კითხვა`
      : 'სამეფო კარის მასხარა · მზადაა დიალოგისთვის';

  return (
    <div className="messaging-page">
      <header className="messaging-heading">
        <div>
          <h1>საუბრები</h1>
          <p>ჯესტერი და შენი ბოლო კავშირები.</p>
        </div>
        <Link to="/connections">კავშირები →</Link>
      </header>

      <div className="inbox-list">
        {/* Always #1: Pinned JESTER AI companion */}
        <Link className="inbox-row is-pinned-jester" to="/ai" data-conversation-id="jester-ai">
          <span className="messaging-avatar is-jester-avatar">
            <JesterCrest size={44} />
          </span>
          <div className="inbox-copy">
            <div className="inbox-title-row">
              <strong>JESTER</strong>
              <span className="inbox-ai-badge">პირადი AI</span>
            </div>
            <p>{jesterSubtitle}</p>
          </div>
          <div className="inbox-meta">
            <span>მუდმივად #1</span>
          </div>
        </Link>

        {inbox.isPending ? (
          <p role="status">ადამიანებთან საუბრები იტვირთება…</p>
        ) : inbox.isError ? (
          <div role="alert">
            <p>საუბრები ვერ ჩაიტვირთა.</p>
            <button type="button" onClick={() => inbox.refetch()}>
              ხელახლა ცდა
            </button>
          </div>
        ) : !sortedConversations.length ? (
          <div className="messaging-empty">
            <h2>პირველი საუბარი ადამიანთან წინ არის</h2>
            <p>მიმოწერის დასაწყებად გახსენი მიღებული კავშირი ან გააგრძელე საუბარი ჯესტერთან.</p>
            <Link to="/connections">ჩემი კავშირები</Link>
          </div>
        ) : (
          sortedConversations.map((item) => (
            <Link className="inbox-row" key={item.id} to={`/chat/${item.id}`} data-conversation-id={item.id}>
              <span className="messaging-avatar">
                {item.other_avatar_url ? (
                  <ProfileImage src={item.other_avatar_url} mediaSize="card" alt="" />
                ) : (
                  <span aria-hidden="true">◎</span>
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
                  {new Date(item.last_activity_at).toLocaleString('ka-GE', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </time>
                {item.unread_count > 0 && (
                  <span className="inbox-unread" aria-label={`${item.unread_count} წაუკითხავი შეტყობინება`}>
                    {item.unread_count}
                  </span>
                )}
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
