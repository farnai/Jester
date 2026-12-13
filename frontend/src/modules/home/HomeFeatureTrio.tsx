import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import { useAuth } from '../../core/auth/useAuth';
import type { ConnectionResponse, PersonalCatalogResponse } from '../../core/api/types';
import { formatShortName } from '../../shared/utils/profileFormatting';

interface HomeFeatureTrioProps {
  connections: ConnectionResponse[];
  hasBirthData: boolean;
  viewerAvatarUrl?: string | null;
  viewerName?: string | null;
  catalog?: PersonalCatalogResponse | null;
  leadDo?: string | null;
  leadDont?: string | null;
  onFocusSelfLayers: () => void;
  onFocusCompass: () => void;
}

export function HomeFeatureTrio({
  connections,
  hasBirthData,
  viewerAvatarUrl,
  viewerName,
  catalog,
  leadDo,
  leadDont,
  onFocusSelfLayers,
  onFocusCompass,
}: HomeFeatureTrioProps) {
  const { user } = useAuth();

  const acceptedConnections = connections.filter((c) => c.status === 'accepted');
  const pendingIncoming = connections.filter(
    (c) => c.status === 'pending' && c.initiated_by !== user?.id
  );
  const topConnection = acceptedConnections[0] || null;
  const topTargetId = topConnection
    ? topConnection.user_a_id === user?.id
      ? topConnection.user_b_id
      : topConnection.user_a_id
    : null;
  const topTargetName = formatShortName(topConnection?.other_display_name || 'კავშირი');

  const comparison = useQuery({
    queryKey: ['home-featured-compare', topTargetId],
    queryFn: () => API.compatibility.compare(topTargetId!, 'v2'),
    enabled: !!topTargetId && hasBirthData,
    staleTime: 120_000,
    retry: false,
  });

  const compatHref =
    topTargetId && comparison.data
      ? `/compare/${topTargetId}`
      : pendingIncoming.length > 0
        ? '/connections?tab=incoming'
        : topTargetId
          ? `/people/${topTargetId}`
          : '/discover';

  const hasLiveScore = !!(topConnection && comparison.data);
  const liveScore = hasLiveScore ? Math.round(comparison.data!.score) : null;
  const viewerInitial = (formatShortName(viewerName || 'მ').charAt(0) || 'მ').toUpperCase();

  const layers = catalog?.layers || [];
  const totalLayers = layers.length || 7;
  const unlockedCount = hasBirthData ? layers.filter((l) => !l.is_locked).length : 0;
  const firstOpenLayer = hasBirthData ? layers.find((l) => !l.is_locked) || layers[0] || null : null;

  return (
    <section className="home-trio-section" aria-label="JESTER-ის ძირითადი მიმართულებები">
      {/* CARD 1: RELATIONSHIPS & COMPATIBILITY (Real connection/score or clean Venn line art) */}
      <article className="home-trio-card">
        <div className="home-trio-visual is-compat" aria-hidden="true">
          <svg viewBox="0 0 320 132" fill="none" className="home-trio-orbit-svg">
            <circle cx="116" cy="66" r="52" stroke="var(--jester-home-gold-hairline)" strokeWidth="1" />
            <circle cx="204" cy="66" r="52" stroke="var(--jester-home-gold-hairline)" strokeWidth="1" />
            <line x1="24" y1="66" x2="296" y2="66" stroke="var(--jester-home-gold-hairline-soft)" strokeWidth="1" />
            <circle cx="160" cy="22" r="2.5" fill="var(--jester-home-gold-hairline)" />
            <circle cx="160" cy="110" r="2.5" fill="var(--jester-home-gold-hairline)" />
          </svg>

          {hasLiveScore ? (
            <div className="home-trio-venn-pair">
              <div className="home-trio-venn-disc">
                {viewerAvatarUrl ? (
                  <img src={viewerAvatarUrl} alt="" />
                ) : (
                  <span>{viewerInitial}</span>
                )}
              </div>
              <div className="home-trio-venn-disc is-right">
                {topConnection?.other_avatar_url ? (
                  <img src={topConnection.other_avatar_url} alt="" />
                ) : (
                  <span>{topTargetName.charAt(0)}</span>
                )}
              </div>
              <div className="home-trio-venn-badge is-score">{liveScore}%</div>
            </div>
          ) : (
            <div className="home-trio-venn-diagram">
              <div className="home-trio-diagram-node">მე</div>
              <div className="home-trio-diagram-bridge">⇄</div>
              <div className="home-trio-diagram-node is-accent">შენ</div>
            </div>
          )}
        </div>

        <div className="home-trio-footer">
          <div className="home-trio-copy">
            <h2 className="home-trio-title">თავსებადობის ანალიზი</h2>
            <p className="home-trio-desc">
              {hasLiveScore
                ? `${topTargetName} · ${comparison.data?.balance_label || 'დადასტურებული კავშირი და 4 განზომილება.'}`
                : pendingIncoming.length > 0
                  ? `${pendingIncoming.length} შემოსული მოთხოვნა გელოდება — დაადასტურე სრული ანალიზისთვის.`
                  : topConnection
                    ? `${topTargetName} — კავშირი აქტიურია; გახსენი პროფილი და საერთო დინამიკა.`
                    : 'დაკავშირებულ ადამიანებთან იხსნება მეგობრობის, საქმისა და ქიმიის რეალური დინამიკა.'}
            </p>
          </div>
          <Link to={compatHref} className="home-trio-arrow-btn" aria-label="თავსებადობის ანალიზის გახსნა">
            →
          </Link>
        </div>
      </article>

      {/* CARD 2: SELF-DISCOVERY 7 LAYERS (Real layer progress meter, zero static photos) */}
      <article className="home-trio-card">
        <div className="home-trio-visual is-layers" aria-hidden="true">
          <svg viewBox="0 0 320 132" fill="none" className="home-trio-orbit-svg">
            <path
              d="M42 104 A124 124 0 0 1 278 104"
              stroke="var(--jester-home-gold-hairline-soft)"
              strokeWidth="1"
              strokeDasharray="3 4"
            />
          </svg>

          <div className="home-trio-layers-meter">
            <div className="home-trio-layers-counter">
              <span className="home-trio-big-metric">
                {unlockedCount}/{totalLayers}
              </span>
              <span className="home-trio-metric-caption">
                {firstOpenLayer?.title || (hasBirthData ? 'ყველა შრე მზადაა' : 'შეიყვანე დაბადების დრო')}
              </span>
            </div>

            <div className="home-trio-layers-dots">
              {Array.from({ length: totalLayers }).map((_, idx) => {
                const layer = layers[idx];
                const isOpen = hasBirthData && layer ? !layer.is_locked : false;
                return (
                  <span
                    key={`trio-layer-${idx}`}
                    className={`home-trio-layer-pill ${isOpen ? 'is-open' : 'is-locked'}`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        <div className="home-trio-footer">
          <div className="home-trio-copy">
            <h2 className="home-trio-title">თვითშემეცნების 7 შრე</h2>
            <p className="home-trio-desc">
              სიმართლე ნიღბის გარეშე: ეგო, აზროვნება, სიყვარული, ჩრდილი და პირადი გზამკვლევი.
            </p>
          </div>
          {hasBirthData ? (
            <button
              type="button"
              onClick={onFocusSelfLayers}
              className="home-trio-arrow-btn"
              aria-label="თვითშემეცნების 7 შრის ნახვა"
            >
              →
            </button>
          ) : (
            <Link to="/me" className="home-trio-arrow-btn" aria-label="მონაცემების შეყვანა">
              →
            </Link>
          )}
        </div>
      </article>

      {/* CARD 3: TODAY'S COMPASS (Real daily guidance items, zero static photos) */}
      <article className="home-trio-card">
        <div className="home-trio-visual is-compass" aria-hidden="true">
          {leadDo || leadDont ? (
            <div className="home-trio-compass-preview">
              {leadDo && (
                <div className="home-trio-compass-chip is-do">
                  <span className="home-trio-compass-tag">✓ იხეირე</span>
                  <span className="home-trio-compass-label">{leadDo}</span>
                </div>
              )}
              {leadDont && (
                <div className="home-trio-compass-chip is-dont">
                  <span className="home-trio-compass-tag">✕ არ მიჰქარო</span>
                  <span className="home-trio-compass-label">{leadDont}</span>
                </div>
              )}
            </div>
          ) : (
            <svg viewBox="0 0 260 110" fill="none" className="home-trio-orbit-svg">
              <circle cx="130" cy="55" r="42" stroke="var(--jester-home-gold-hairline)" strokeWidth="1" />
              <line x1="70" y1="55" x2="190" y2="55" stroke="var(--jester-home-gold-hairline-soft)" strokeWidth="1" />
              <circle cx="130" cy="55" r="4" fill="var(--jester-home-vermilion)" />
            </svg>
          )}
        </div>

        <div className="home-trio-footer">
          <div className="home-trio-copy">
            <h2 className="home-trio-title">დღის კომპასი</h2>
            <p className="home-trio-desc">
              დღის 3 პლიუსი და 3 მახე — პრაქტიკული ორიენტირი ყოველი დღისთვის.
            </p>
          </div>
          <button
            type="button"
            onClick={onFocusCompass}
            className="home-trio-arrow-btn"
            aria-label="დღის კომპასზე გადასვლა"
          >
            →
          </button>
        </div>
      </article>
    </section>
  );
}
