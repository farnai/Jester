import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import { useAuth } from '../../core/auth/useAuth';
import { refreshSocial } from '../../core/realtime/SocialSync';
import { ProfileImage } from '../../shared/ui/ProfileImage';
import { formatShortName, formatZodiacSign } from '../../shared/utils/profileFormatting';
import { ConnectionActions } from '../people/ConnectionActions';
import './connections.css';

export function ConnectionsPage() {
  const { user } = useAuth();
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [searchText, setSearchText] = useState('');
  const tab = params.get('tab') || 'active';

  const connections = useQuery({
    queryKey: ['connections'],
    queryFn: API.connections.list,
    retry: 1,
    networkMode: 'always',
  });

  const mutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'block' | 'unblock' | 'remove' }) =>
      API.connections.transition(id, action),
    onSuccess: () => refreshSocial(cache),
  });

  const all = connections.data || [];
  const groups = {
    active: all.filter((c) => c.status === 'accepted'),
    incoming: all.filter((c) => c.status === 'pending' && c.initiated_by !== user?.id),
    outgoing: all.filter((c) => c.status === 'pending' && c.initiated_by === user?.id),
    blocked: all.filter((c) => c.status === 'blocked' && c.blocked_by === user?.id),
  };
  const selected = tab in groups ? (tab as keyof typeof groups) : 'active';

  const queryNorm = searchText.trim().toLowerCase();
  const filtered = groups[selected].filter((c) => {
    if (!queryNorm) return true;
    const hay = `${c.other_display_name || ''} ${c.other_city || ''} ${c.other_occupation || ''}`.toLowerCase();
    return hay.includes(queryNorm);
  });

  return (
    <div className="connections-page" lang="ka">
      <header className="connections-header">
        <div>
          <h1>მეგობრები და კავშირები</h1>
          <p>აქ მართავ მეგობრებს, შემოსულ მოთხოვნებსა და კონფიდენციალურ საზღვრებს.</p>
        </div>
        <div className="connections-header-actions">
          <Link to="/discover" className="connections-discover-link">
            ადამიანების აღმოჩენა →
          </Link>
        </div>
      </header>

      <div className="connections-controls">
        <nav className="connections-tabs" aria-label="კავშირების ჯგუფები">
          {(
            [
              ['active', 'მეგობრები'],
              ['incoming', 'შემოსული მოთხოვნები'],
              ['outgoing', 'გაგზავნილი'],
              ['blocked', 'დაბლოკილი'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`connections-tab${selected === key ? ' is-active' : ''}`}
              aria-pressed={selected === key}
              onClick={() => setParams({ tab: key })}
            >
              <span>{label}</span>
              <span className="connections-tab-badge">{groups[key].length}</span>
            </button>
          ))}
        </nav>

        <input
          id="connections-search"
          name="connections-search"
          type="search"
          className="connections-search-input"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="მოძებნე სახელით ან ქალაქით…"
          aria-label="კავშირებში ძიება"
        />
      </div>

      {mutation.error && (
        <p role="alert" className="jester-ai-error">
          {mutation.error.message}
        </p>
      )}

      {connections.isPending ? (
        <p role="status">კავშირები იტვირთება…</p>
      ) : connections.isError ? (
        <div role="alert" className="connections-empty">
          <p>კავშირები ვერ ჩაიტვირთა.</p>
          <button type="button" className="connections-btn-secondary" onClick={() => connections.refetch()}>
            ხელახლა ცდა
          </button>
        </div>
      ) : !filtered.length ? (
        <div className="connections-empty">
          <h2>
            {queryNorm
              ? 'ძებნით კავშირი ვერ მოიძებნა'
              : selected === 'active'
                ? 'მეგობრების სია ჯერ ცარიელია'
                : selected === 'incoming'
                  ? 'ახალი შემოსული მოთხოვნები არ გაქვს'
                  : selected === 'outgoing'
                    ? 'გაგზავნილი მოთხოვნები არ არის'
                    : 'დაბლოკილი მომხმარებლები არ გყავს'}
          </h2>
          <p>გახსენი აღმოჩენა და იპოვე საერთო ინტერესების ადამიანები.</p>
          <Link to="/discover" className="connections-discover-link">
            აღმოაჩინე ადამიანები
          </Link>
        </div>
      ) : (
        <div className="connections-grid">
          {filtered.map((c) => {
            const target = c.user_a_id === user?.id ? c.user_b_id : c.user_a_id;
            const rawName = c.other_display_name || 'მომხმარებელი';
            const shortName = formatShortName(rawName);
            const zodiac = formatZodiacSign(c.other_sun_sign);
            const metaParts = [c.other_city, c.other_occupation].filter(Boolean);

            return (
              <article className="connections-card" key={c.id} data-connection-id={c.id}>
                <div>
                  <div className="connections-card-top">
                    <span className="connections-avatar">
                      {c.other_avatar_url && selected !== 'blocked' ? (
                        <ProfileImage src={c.other_avatar_url} alt="" mediaSize="card" />
                      ) : (
                        <span aria-hidden="true">{selected === 'blocked' ? '⊘' : shortName.charAt(0)}</span>
                      )}
                    </span>
                    <div className="connections-card-info">
                      {selected === 'blocked' ? (
                        <strong className="connections-name-link">დაბლოკილი კავშირი</strong>
                      ) : (
                        <Link to={`/people/${target}`} className="connections-name-link">
                          {shortName}
                        </Link>
                      )}
                      {metaParts.length > 0 && selected !== 'blocked' && (
                        <p className="connections-meta-line">{metaParts.join(' · ')}</p>
                      )}
                      {selected !== 'blocked' && (zodiac || (c.common_interests_count || 0) > 0) && (
                        <div className="connections-badges-row">
                          {zodiac && <span className="connections-pill">{zodiac}</span>}
                          {(c.common_interests_count || 0) > 0 && (
                            <span className="connections-pill is-shared">
                              ✦ {c.common_interests_count} საერთო
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <p className="connections-status-note">
                  {selected === 'incoming'
                    ? 'გიგზავნის დაკავშირების მოთხოვნას'
                    : selected === 'outgoing'
                      ? 'ელოდება დადასტურებას'
                      : selected === 'active'
                        ? 'დადასტურებული მეგობარი — შეგიძლიათ საუბარი და სრული შედარება'
                        : 'ბლოკის მოხსნა კავშირს ავტომატურად არ აღადგენს'}
                </p>

                <div className="connections-card-actions">
                  {selected !== 'blocked' && <ConnectionActions target={target} name={shortName} compact />}
                  {selected !== 'blocked' && (
                    <Link to={`/people/${target}`} className="connections-btn-secondary">
                      პროფილი
                    </Link>
                  )}
                  {selected === 'blocked' ? (
                    <button
                      type="button"
                      className="connections-btn-secondary"
                      disabled={mutation.isPending}
                      onClick={() => mutation.mutate({ id: c.id, action: 'unblock' })}
                    >
                      ბლოკის მოხსნა
                    </button>
                  ) : (
                    <>
                      {(selected === 'active' || selected === 'outgoing') && (
                        <button
                          type="button"
                          className="connections-btn-muted"
                          disabled={mutation.isPending}
                          onClick={() => {
                            if (window.confirm('გაუქმდეს ეს კავშირი? მიმოწერა შეწყდება.')) {
                              mutation.mutate({ id: c.id, action: 'remove' });
                            }
                          }}
                        >
                          {selected === 'outgoing' ? 'გაუქმება' : 'კავშირის გაწყვეტა'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="connections-btn-danger"
                        disabled={mutation.isPending}
                        onClick={() => {
                          if (window.confirm('დაიბლოკოს მომხმარებელი? მიმოწერა მიუწვდომელი გახდება.')) {
                            mutation.mutate({ id: c.id, action: 'block' });
                          }
                        }}
                      >
                        დაბლოკვა
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
