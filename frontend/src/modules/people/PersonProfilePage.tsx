import { useState } from 'react';
import { useParams, useSearchParams, Link, Navigate, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import { useAuth } from '../../core/auth/useAuth';
import { Badge, Skeleton, ErrorState, PrivacySafeNotFoundState } from '../../shared/ui';
import { ProfileImage } from '../../shared/ui/ProfileImage';
import { ConnectionActions } from './ConnectionActions';
import { ReportUserModal } from '../support/ReportUserModal';
import {
  formatElementKa,
  formatModalityKa,
  formatShortName,
  formatZodiacSign,
} from '../../shared/utils/profileFormatting';
import { useJesterChat } from '../ai/JesterChatContext';
import {
  COMPATIBILITY_DISCLAIMER_KA,
  displayedDimensionScore,
  formatLensTitleKa,
  formatSignalPolarityMeta,
  formatTopicKa,
  HUMAN_DIMENSIONS,
} from '../compatibility/dimensionPresentation';
import './person-profile.css';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function PersonProfilePage() {
  const { id = '' } = useParams<{ id: string }>();
  return UUID_REGEX.test(id) ? <PersonProfile key={id} targetId={id} /> : <Navigate to="/discover" replace />;
}

function PersonProfile({ targetId }: { targetId: string }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { openJester } = useJesterChat();
  const [params] = useSearchParams();
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [copiedStarter, setCopiedStarter] = useState<string | null>(null);
  const [openingChat, setOpeningChat] = useState(false);

  const requestedReturn = params.get('returnTo') || '';
  const returnTo = requestedReturn === '/' || requestedReturn === '/discover' || requestedReturn.startsWith('/discover?') ? requestedReturn : '/';
  const isSelf = user?.id === targetId;

  // 1. Core Profile
  const profile = useQuery({
    queryKey: ['profile', targetId],
    queryFn: () => API.profiles.getProfileById(targetId),
    retry: false,
  });

  // 2. Photos (Wave 2 Gallery System)
  const photos = useQuery({
    queryKey: ['photos', targetId],
    queryFn: () => API.profiles.photos(targetId),
    enabled: !!profile.data && !profile.error,
    retry: false,
  });

  // 3. Interests
  const interests = useQuery({
    queryKey: ['person-interests', targetId],
    queryFn: () => API.interests.forPerson(targetId),
    enabled: !!profile.data && !profile.error,
    retry: false,
  });

  // 4. Safe Derived Astrology (Sun, Moon, Rising, Element, Modality)
  const astro = useQuery({
    queryKey: ['astrology', targetId],
    queryFn: () => API.astrology.getPersonSafeAstro(targetId),
    enabled: !!profile.data && !profile.error,
    retry: false,
  });

  // 5. Connections & Block enforcement
  const connections = useQuery({
    queryKey: ['connections'],
    queryFn: API.connections.list,
    refetchInterval: 15000,
  });
  const blocked = connections.data?.some(
    (c) => c.status === 'blocked' && (c.user_a_id === targetId || c.user_b_id === targetId)
  );

  // 6. Compare Preview (First Sight - Synastry V2)
  const preview = useQuery({
    queryKey: ['compare-preview', targetId, 'v2'],
    queryFn: () => API.interpretations.comparePreview({ target_user_id: targetId, locale: 'ka', scoring_version: 'v2' }),
    enabled: !!profile.data && !profile.error && !isSelf && !blocked,
    retry: false,
  });

  // Security & Privacy Invariants
  if (blocked || (profile.error && [403, 404].includes((profile.error as { statusCode?: number }).statusCode || 0))) {
    return <PrivacySafeNotFoundState message="პროფილი ვერ მოიძებნა ან მიუწვდომელია." />;
  }
  if (profile.error) {
    return <ErrorState error={profile.error} />;
  }
  if (profile.isPending) {
    return (
      <div className="person-profile-container">
        <Skeleton width="100%" height="450px" borderRadius="24px" />
        <Skeleton width="100%" height="200px" borderRadius="20px" style={{ marginTop: '1.5rem' }} />
      </div>
    );
  }
  if (!profile.data) return null;

  const photoItems = photos.data || [];
  const selectedPhoto = photoItems.find((p) => p.id === selectedPhotoId) || photoItems[0];
  const shortName = formatShortName(profile.data.display_name);
  const ageDisplay = profile.data.age != null ? `${profile.data.age} წლის` : null;
  const zodiacDisplay = formatZodiacSign(astro.data?.sun_sign);
  const cityDisplay = profile.data.city || null;
  const occupationDisplay = profile.data.occupation || null;

  const interestItems = interests.data?.items || [];
  const commonInterestIds = interests.data?.common_interest_ids || [];
  const commonInterests = interestItems.filter((item) => commonInterestIds.includes(item.id));
  const otherInterests = interestItems.filter((item) => !commonInterestIds.includes(item.id));
  const commonInterestNames = commonInterests.map((item) => item.name);

  const acceptedConn = connections.data?.find(
    (c) =>
      c.status === 'accepted' &&
      ((c.user_a_id === user?.id && c.user_b_id === targetId) ||
        (c.user_b_id === user?.id && c.user_a_id === targetId))
  );
  const isAccepted = !!acceptedConn;

  const compareScore = preview.data?.score;
  const compareHook = preview.data?.interpretation?.text;
  const compareDimensions = preview.data?.dimensions;
  const compareFriction = preview.data?.friction_index;
  const compareBalanceLabel = preview.data?.balance_label;
  const compareLenses = preview.data?.context_lenses || [];
  const compareSignals = Array.isArray(preview.data?.signals) ? preview.data.signals.slice(0, 4) : [];
  const bestTopics = Array.isArray(preview.data?.best_topics) ? preview.data.best_topics.slice(0, 4) : [];
  const conversationStarters = Array.isArray(preview.data?.conversation_starters)
    ? preview.data.conversation_starters.filter((s: unknown): s is string => typeof s === 'string' && !!s.trim()).slice(0, 3)
    : [];

  const handleOpenStarterInChat = async (starterText?: string) => {
    if (!isAccepted || openingChat) return;
    setOpeningChat(true);
    try {
      const conv = await API.conversations.createOrGetDirect(targetId);
      const q = starterText ? `?starter=${encodeURIComponent(starterText)}` : '';
      navigate(`/chat/${conv.id}${q}`);
    } finally {
      setOpeningChat(false);
    }
  };

  const handleCopyStarter = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedStarter(text);
      setTimeout(() => setCopiedStarter(null), 2200);
    } catch {
      setCopiedStarter(null);
    }
  };

  return (
    <div className="person-profile-container" lang="ka">
      {/* Top Breadcrumb Navigation */}
      <nav className="person-top-nav">
        <Link to={returnTo} className="person-back-link">
          ← აღმოჩენაზე დაბრუნება
        </Link>
        {isSelf && <Badge variant="brand">ეს თქვენი პროფილია</Badge>}
      </nav>

      {/* 1. Photos & Core Identity Card (Hero Section) */}
      <section className="person-card person-identity-card">
        <div className="person-gallery-wrap">
          <div className="person-main-photo-stage">
            {photos.isPending ? (
              <div className="person-photo-loading">
                <Skeleton width="100%" height="100%" borderRadius="18px" />
              </div>
            ) : selectedPhoto ? (
              <ProfileImage
                key={selectedPhoto.id}
                src={selectedPhoto.url}
                alt={`${shortName} — ფოტო ${selectedPhoto.position + 1}`}
              />
            ) : (
              <div className="person-photo-empty-fallback" aria-hidden="true">
                <div className="person-fallback-ring">
                  <span className="person-fallback-initial">{shortName.charAt(0) || 'J'}</span>
                </div>
                {zodiacDisplay && <span className="person-fallback-zodiac">{zodiacDisplay}</span>}
              </div>
            )}

            {selectedPhoto && photoItems.length > 1 && (
              <span className="person-photo-index-pill">
                {selectedPhoto.position + 1} / {photoItems.length}
              </span>
            )}
          </div>

          {/* Thumbnail Track if multiple photos */}
          {photoItems.length > 1 && (
            <div className="person-thumbnails-track" aria-label="ფოტოების გალერეა">
              {photoItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`person-thumb-btn ${selectedPhoto?.id === item.id ? 'is-active' : ''}`}
                  onClick={() => setSelectedPhotoId(item.id)}
                  aria-label={`ფოტო ${item.position + 1}`}
                  aria-pressed={selectedPhoto?.id === item.id}
                >
                  <ProfileImage src={item.url} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Core Identity Info */}
        <div className="person-identity-body">
          <div className="person-name-row">
            <h1 className="person-display-name">{shortName}</h1>
            {ageDisplay && <span className="person-age-tag">{ageDisplay}</span>}
          </div>

          <div className="person-badges-row">
            {zodiacDisplay && (
              <span className="person-pill person-zodiac-pill" title="ზოდიაქოს ნიშანი">
                {zodiacDisplay}
              </span>
            )}
            {cityDisplay && (
              <span className="person-pill person-city-pill" title="ქალაქი">
                📍 {cityDisplay}
              </span>
            )}
            {occupationDisplay && (
              <span className="person-pill person-work-pill" title="საქმიანობა">
                💼 {occupationDisplay}
              </span>
            )}
          </div>

          {/* Direct Connection & AI Actions */}
          {!isSelf && (
            <div className="person-hero-actions">
              <ConnectionActions target={targetId} name={shortName} />
              <button
                type="button"
                className="home-btn home-btn-secondary"
                onClick={() =>
                  openJester({
                    surfaceContext: {
                      surface: 'person_profile',
                      target_user_id: targetId,
                      target_name: shortName,
                      title: `${shortName} · შეწყობა`,
                      shared_interests: commonInterestNames.slice(0, 6),
                    },
                  })
                }
              >
                ჰკითხე ჯესტერს ჩვენზე →
              </button>
              <Link to={`/compare/${targetId}`} className="home-btn home-btn-outline person-compare-action">
                დეტალური შედარება ↗
              </Link>
              <button
                type="button"
                className="home-btn home-btn-ghost"
                onClick={() => setReportOpen(true)}
                aria-label="საჩივრის გაგზავნა"
              >
                საჩივრის გაგზავნა
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. ჩემ შესახებ — About Me */}
      {(profile.data.bio || occupationDisplay || cityDisplay) && (
        <section className="person-card person-about-card">
          <h2 className="person-section-heading">ჩემ შესახებ</h2>

          {profile.data.bio && (
            <blockquote className="person-bio-quote">
              „{profile.data.bio}“
            </blockquote>
          )}

          <div className="person-details-grid">
            {occupationDisplay && (
              <div className="person-detail-item">
                <span className="person-detail-label">საქმიანობა</span>
                <strong className="person-detail-value">{occupationDisplay}</strong>
              </div>
            )}
            {cityDisplay && (
              <div className="person-detail-item">
                <span className="person-detail-label">ქალაქი</span>
                <strong className="person-detail-value">{cityDisplay}</strong>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 3. რა გვაქვს საერთო & მისი ინტერესები — Common & Distinct Interests */}
      {interestItems.length > 0 && (
        <section className="person-card person-interests-card">
          <div className="person-section-header-row">
            <h2 className="person-section-heading">ინტერესები და საერთო თემები</h2>
            {!isSelf && commonInterests.length > 0 && (
              <span className="person-common-badge">
                ✦ {commonInterests.length} საერთო ინტერესი
              </span>
            )}
          </div>

          {commonInterests.length > 0 && (
            <div className="person-interest-group">
              <span className="person-interest-group-label">საერთო ინტერესები</span>
              <div className="person-interests-tags">
                {commonInterests.map((item) => (
                  <span key={item.id} className="person-interest-chip is-common">
                    <span className="person-sparkle">✦ </span>
                    {item.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {otherInterests.length > 0 && (
            <div className="person-interest-group">
              {commonInterests.length > 0 && (
                <span className="person-interest-group-label">მისი სხვა ინტერესები</span>
              )}
              <div className="person-interests-tags">
                {otherInterests.map((item) => (
                  <span key={item.id} className="person-interest-chip">
                    {item.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 4. როგორ ეწყობით — Unified Compatibility, Signals & Conversation Starters */}
      {!isSelf && (
        <section id="compatibility" className="person-card person-compatibility-card">
          <div className="person-section-header-row">
            <div>
              <span className="person-sub-eyebrow">JESTER-ის მოდელის შეფასება</span>
              <h2 className="person-section-heading">როგორ შეეწყობით</h2>
            </div>
            {typeof compareScore === 'number' && Number.isFinite(compareScore) && (
              <div className="person-compat-pills">
                {compareBalanceLabel && typeof compareFriction === 'number' && (
                  <span className="person-compat-balance-pill">
                    ხახუნი {Math.round(compareFriction)}% · {compareBalanceLabel}
                  </span>
                )}
                <span className="person-compat-score-pill">
                  თანხვედრა <strong>{Math.round(compareScore)}/100</strong>
                </span>
              </div>
            )}
          </div>

          <p className="person-compat-disclaimer">{COMPATIBILITY_DISCLAIMER_KA}</p>

          {preview.isPending ? (
            <p className="person-compat-status">შეწყობის მონაცემები იტვირთება…</p>
          ) : preview.isError ? (
            <p className="person-compat-status">
              შედარების მონაცემები ვერ ჩაიტვირთა.{' '}
              <button type="button" onClick={() => preview.refetch()} className="person-retry-btn">
                ხელახლა ცდა
              </button>
            </p>
          ) : !compareDimensions ? (
            <p className="person-compat-status">შედარებისთვის საჭირო მონაცემები ჯერ არ არის სრული.</p>
          ) : null}

          {compareDimensions && (
            <div className="person-dimensions-grid" aria-label="ურთიერთობის განზომილებები">
              {HUMAN_DIMENSIONS.map((dim) => {
                const pct = displayedDimensionScore(compareDimensions[dim.key]);
                if (pct === null) return null;
                return (
                  <div key={dim.key} className="person-dimension-item">
                    <div className="person-dimension-top">
                      <span className="person-dimension-label">
                        {dim.icon} {dim.label}
                      </span>
                      <strong className={`person-dimension-score is-${dim.tone}`}>{pct}/100</strong>
                    </div>
                    <p className="person-dimension-hint">{dim.hint}</p>
                    <div
                      className="person-dimension-track"
                      role="progressbar"
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={dim.label}
                    >
                      <div
                        className={`person-dimension-fill is-${dim.tone}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {compareLenses.length > 0 && (
            <div className="person-lenses-strip" aria-label="კავშირის კონტექსტები">
              {compareLenses.map((lens: any) => (
                <div
                  key={lens.id}
                  className={`person-lens-mini ${lens.unlocked ? 'is-open' : 'is-locked'}`}
                >
                  <div className="person-lens-mini-top">
                    <span className="person-lens-mini-title">{formatLensTitleKa(lens.id, lens.title)}</span>
                    <span className="person-lens-mini-tag">
                      {lens.unlocked ? lens.dynamic_tag : '🔒 კავშირის შემდეგ'}
                    </span>
                  </div>
                  <p className="person-lens-mini-text">
                    {lens.unlocked
                      ? lens.headline || lens.summary
                      : lens.gate_notice}
                  </p>
                </div>
              ))}
            </div>
          )}

          {compareSignals.length > 0 && (
            <div className="person-signals-strip" aria-label="საერთო და განმასხვავებელი დინამიკა">
              <h3>დინამიკის ძირითადი ნიშნები</h3>
              <div className="person-signals-grid">
                {compareSignals.map((sig: any, sIdx: number) => {
                  const meta = formatSignalPolarityMeta(sig);
                  return (
                    <div
                      key={`${sig.type || 'sig'}-${sIdx}`}
                      className={`person-signal-pill ${meta.tone === 'contrast' ? 'is-contrast' : 'is-harmony'}`}
                    >
                      <strong>{meta.badge}</strong>
                      <span>{sig.interpretation?.text || sig.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {compareHook && (
            <details className="person-jester-disclosure">
              <summary>ჯესტერის დაკვირვება თქვენზე</summary>
              <p className="person-compat-hook">„{compareHook}“</p>
            </details>
          )}

          {(conversationStarters.length > 0 || bestTopics.length > 0) && (
            <div className="person-starters-inline">
              <div className="person-starters-head">
                <h3>რაზე დაიწყოთ საუბარი</h3>
                {bestTopics.length > 0 && (
                  <div className="person-topics-chips">
                    {bestTopics.map((topic: string) => (
                      <span key={topic} className="person-topic-chip">{formatTopicKa(topic)}</span>
                    ))}
                  </div>
                )}
              </div>
              <div className="person-starters-list">
                {conversationStarters.map((starter: string) => (
                  <div key={starter} className="person-starter-row">
                    <p>„{starter}“</p>
                    {isAccepted ? (
                      <button
                        type="button"
                        className="home-btn home-btn-primary"
                        disabled={openingChat}
                        onClick={() => void handleOpenStarterInChat(starter)}
                      >
                        მიწერე →
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="home-btn home-btn-outline"
                        onClick={() => void handleCopyStarter(starter)}
                      >
                        {copiedStarter === starter ? 'დაკოპირდა ✓' : 'კოპირება'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="person-compat-footer">
            <p className="person-compat-note">
              V1/V2 ასპექტების დეტალური დაშლა ხელმისაწვდომია სრულ შედარებაში.
            </p>
            <Link to={`/compare/${targetId}`} className="home-btn home-btn-outline">
              დეტალური ასპექტები ↗
            </Link>
          </div>
        </section>
      )}

      {/* 5. საჯარო ასტროლოგიური კონტექსტი — Astrological Context */}
      {astro.data && (
        <section className="person-card person-astrology-card">
          <h2 className="person-section-heading">ასტროლოგიური კონტექსტი</h2>
          <p className="person-astro-subtitle">
            ციური კონფიგურაცია დაბადების მომენტში (Swiss Ephemeris-ის უსაფრთხო საჯარო მონაცემები)
          </p>

          <div className="person-astro-grid">
            {astro.data.sun_sign && (
              <div className="person-astro-item">
                <span className="person-astro-label">მზე (Sun)</span>
                <strong className="person-astro-value">
                  {formatZodiacSign(astro.data.sun_sign)}
                </strong>
              </div>
            )}
            {astro.data.moon_sign && (
              <div className="person-astro-item">
                <span className="person-astro-label">მთვარე (Moon)</span>
                <strong className="person-astro-value">
                  {formatZodiacSign(astro.data.moon_sign)}
                </strong>
              </div>
            )}
            {astro.data.ascendant_sign && (
              <div className="person-astro-item">
                <span className="person-astro-label">ასცენდენტი (Rising)</span>
                <strong className="person-astro-value">
                  {formatZodiacSign(astro.data.ascendant_sign)}
                </strong>
              </div>
            )}
            {astro.data.element_primary && (
              <div className="person-astro-item">
                <span className="person-astro-label">დომინანტური სტიქია</span>
                <strong className="person-astro-value">{formatElementKa(astro.data.element_primary)}</strong>
              </div>
            )}
            {astro.data.modality_primary && (
              <div className="person-astro-item">
                <span className="person-astro-label">მოდალობა</span>
                <strong className="person-astro-value">{formatModalityKa(astro.data.modality_primary)}</strong>
              </div>
            )}
          </div>

          <div className="person-astro-privacy-notice">
            <span>
              ℹ პირადი დაბადების მონაცემები (დრო, ადგილი, კოორდინატები) და პირადი 7-შრიანი ანალიზი
              მკაცრად კონფიდენციალურია და არ საჯაროვდება.
            </span>
          </div>
        </section>
      )}

      {!isSelf && (
        <ReportUserModal
          isOpen={reportOpen}
          onClose={() => setReportOpen(false)}
          reportedUserId={targetId}
          targetType="profile"
          targetId={targetId}
          targetLabel={shortName}
        />
      )}
    </div>
  );
}
