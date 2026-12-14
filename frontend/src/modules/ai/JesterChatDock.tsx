import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import { useAuth } from '../../core/auth/useAuth';
import { ProfileImage } from '../../shared/ui/ProfileImage';
import { formatShortName } from '../../shared/utils/profileFormatting';
import { useJesterChat } from './JesterChatContext';
import { JesterAiChatPanel } from './JesterAiChatPanel';
import { JesterCrest } from './JesterCrest';
import './jester-ai.css';

export const JesterChatDock: React.FC = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    isOpen,
    activeTab,
    dailyContext,
    surfaceContext,
    openJester,
    openInboxDock,
    setActiveTab,
    minimizeDock,
  } = useJesterChat();

  const hideDock = pathname.startsWith('/ai') || pathname.startsWith('/chat/');

  const inbox = useQuery({
    queryKey: ['conversations', user?.id],
    queryFn: API.conversations.list,
    enabled: !!user && !hideDock,
    staleTime: 30_000,
    retry: 1,
  });

  const quota = useQuery({
    queryKey: ['ai-quota', user?.id],
    queryFn: API.ai.getQuota,
    enabled: !!user && isOpen && !hideDock,
    staleTime: 30_000,
    retry: false,
  });

  if (!user || hideDock) return null;

  const recentHumans = [...(inbox.data || [])].sort(
    (a, b) => new Date(b.last_activity_at).getTime() - new Date(a.last_activity_at).getTime()
  );
  const unreadHumans = recentHumans.reduce((sum, item) => sum + (item.unread_count || 0), 0);

  if (!isOpen) {
    return (
      <div className="jester-dock-launcher-wrap">
        <button
          type="button"
          className="jester-dock-launcher"
          onClick={() => openJester()}
          aria-label={unreadHumans > 0 ? `JESTER ჩატის გახსნა, ${unreadHumans} ახალი შეტყობინება` : 'JESTER ჩატის გახსნა'}
        >
          <JesterCrest size={28} />
          <span className="jester-dock-launcher-copy">
            <strong>JESTER · ჩატი</strong>
            <small>{unreadHumans > 0 ? `${unreadHumans} ახალი შეტყობინება` : 'მასხარა და საუბრები'}</small>
          </span>
          {unreadHumans > 0 && <span className="jester-dock-unread-dot">{unreadHumans}</span>}
        </button>
      </div>
    );
  }

  return (
    <aside className="jester-chat-dock" aria-label="JESTER ჩატის პანელი">
      {/* Top Quick-Rail: #1 Pinned JESTER, then recent human conversations */}
      <div className="jester-dock-rail" role="navigation" aria-label="სწრაფი გადართვა">
        <div className="jester-dock-rail-avatars">
          <button
            type="button"
            className={`jester-rail-avatar is-jester ${activeTab === 'jester' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('jester')}
            title="JESTER — სამეფო კარის მასხარა"
            aria-label="JESTER AI დიალოგი"
          >
            <JesterCrest size={34} />
          </button>

          {recentHumans.slice(0, 4).map((item) => {
            const shortName = formatShortName(item.other_display_name || 'მომხმარებელი');
            const initial = (shortName.charAt(0) || 'მ').toUpperCase();
            return (
              <button
                key={item.id}
                type="button"
                className="jester-rail-avatar"
                onClick={() => {
                  minimizeDock();
                  navigate(`/chat/${item.id}`);
                }}
                title={shortName}
                aria-label={`${shortName} — ჩატში გადასვლა`}
              >
                {item.other_avatar_url ? (
                  <ProfileImage src={item.other_avatar_url} mediaSize="card" alt={shortName} />
                ) : (
                  <span>{initial}</span>
                )}
                {item.unread_count > 0 && <span className="jester-rail-badge">{item.unread_count}</span>}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className={`jester-rail-list-btn ${activeTab === 'list' ? 'is-active' : ''}`}
          onClick={() => (activeTab === 'list' ? setActiveTab('jester') : openInboxDock())}
        >
          {activeTab === 'list' ? 'AI ჩატი' : 'სია'}
        </button>
      </div>

      {activeTab === 'jester' ? (
        <JesterAiChatPanel
          compact
          initialContext={dailyContext}
          surfaceContext={surfaceContext}
          onBackToList={() => setActiveTab('list')}
          expandHref="/ai"
          onClose={minimizeDock}
          title="JESTER"
        />
      ) : (
        <div className="jester-dock-list-view" lang="ka">
          <div className="jester-ai-header">
            <div className="jester-ai-header-copy">
              <h3 className="jester-ai-title">საუბრები</h3>
              <p className="jester-ai-subtitle">ჯესტერი და ბოლო კავშირები</p>
            </div>
            <div className="jester-ai-header-actions">
              <Link to="/messages" onClick={minimizeDock} className="jester-ai-icon-btn" title="სრული ინბოქსი">
                ⤢
              </Link>
              <button type="button" className="jester-ai-icon-btn" onClick={minimizeDock} aria-label="ჩაკეცვა">
                —
              </button>
            </div>
          </div>

          <div className="jester-dock-list-scroll">
            {/* ALWAYS #1: PINNED JESTER */}
            <button
              type="button"
              className="jester-dock-thread-row is-pinned"
              onClick={() => setActiveTab('jester')}
            >
              <JesterCrest size={42} />
              <div className="jester-dock-thread-copy">
                <div className="jester-dock-thread-top">
                  <strong>JESTER</strong>
                  <span className="jester-pin-badge">პირადი AI</span>
                </div>
                <p>
                  {typeof quota.data?.remaining_free_questions === 'number'
                    ? `სამეფო კარის მასხარა · დარჩა ${quota.data.remaining_free_questions} კითხვა`
                    : 'სამეფო კარის მასხარა · მზადაა დიალოგისთვის'}
                </p>
              </div>
            </button>

            {recentHumans.length === 0 ? (
              <div className="jester-dock-empty-people">
                <p>ადამიანებთან საუბრები ჯერ არ დაწყებულა.</p>
                <Link to="/connections" onClick={minimizeDock}>
                  კავშირების ნახვა →
                </Link>
              </div>
            ) : (
              recentHumans.map((item) => {
                const shortName = formatShortName(item.other_display_name || 'მომხმარებელი');
                const initial = (shortName.charAt(0) || 'მ').toUpperCase();
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="jester-dock-thread-row"
                    onClick={() => {
                      minimizeDock();
                      navigate(`/chat/${item.id}`);
                    }}
                  >
                    <span className="jester-dock-human-avatar">
                      {item.other_avatar_url ? (
                        <ProfileImage src={item.other_avatar_url} mediaSize="card" alt={shortName} />
                      ) : (
                        <span aria-hidden="true">{initial}</span>
                      )}
                    </span>
                    <div className="jester-dock-thread-copy">
                      <div className="jester-dock-thread-top">
                        <strong>{shortName}</strong>
                        {item.unread_count > 0 && <span className="jester-dock-unread-pill">{item.unread_count}</span>}
                      </div>
                      <p>
                        {item.last_message
                          ? `${item.last_message.sender_user_id === user.id ? 'შენ: ' : ''}${item.last_message.body}`
                          : 'მიმოწერა ჯერ არ დაწყებულა'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
