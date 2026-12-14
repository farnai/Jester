import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import { useAuth } from '../../core/auth/useAuth';
import type {
  DailyEnergyResponse,
  DiscoveryDeckPerson,
  SafeDerivedAstrologyResponse,
} from '../../core/api/types';
import { formatShortName, formatZodiacSign } from '../../shared/utils/profileFormatting';
import { ProfileImage } from '../../shared/ui/ProfileImage';
import { georgianDate, heroAxisItems, personObservation, verifiedSharedInterests } from './homeModel';
import { HomeIcon } from './HomeElements';
import { ShareCardModal } from './ShareCardModal';
import { useJesterChat } from '../ai/JesterChatContext';
import { trackEvent } from '../../core/analytics/analytics';

const ASPECT_TYPE_LABELS_KA: Record<string, string> = {
  conjunction: 'შეერთება',
  trine: 'ტრინი',
  sextile: 'სექსტილი',
  square: 'კვადრატურა',
  opposition: 'ოპოზიცია',
};

function formatAspectTypeKa(aspectType: string): string {
  return ASPECT_TYPE_LABELS_KA[aspectType.toLowerCase()] || aspectType;
}

function getTodayFallbackKa(): string {
  const months = [
    'იანვარი',
    'თებერვალი',
    'მარტი',
    'აპრილი',
    'მაისი',
    'ივნისი',
    'ივლისი',
    'აგვისტო',
    'სექტემბერი',
    'ოქტომბერი',
    'ნოემბერი',
    'დეკემბერი',
  ];
  const weekdays = ['კვირა', 'ორშაბათი', 'სამშაბათი', 'ოთხშაბათი', 'ხუთშაბათი', 'პარასკევი', 'შაბათი'];
  const now = new Date();
  return `${weekdays[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]}`;
}

function splitHeroHeadline(label: string): { lead: string; accent: string } {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return { lead: words[0] || 'დღის', accent: words.length === 1 ? 'ენერგია' : 'ხმა' };
  }
  return {
    lead: words.slice(0, -1).join(' '),
    accent: words[words.length - 1],
  };
}

function buildShortExcerpt(observation: string, fallback: string): string {
  const source = (observation || fallback).trim();
  const sentenceMatch = source.match(/^(.+?[.?!…])(?:\s|$)/);
  const firstSentence = sentenceMatch ? sentenceMatch[1].trim() : source;
  if (firstSentence.length <= 120) {
    return firstSentence;
  }
  const sliced = firstSentence.slice(0, 114);
  const lastSpace = sliced.lastIndexOf(' ');
  const cleanCut = (lastSpace > 65 ? sliced.slice(0, lastSpace) : sliced).trim();
  return `${cleanCut}…`;
}

interface HomeDailyEnergyProps {
  data?: DailyEnergyResponse | null;
  isLoading: boolean;
  isError: boolean;
  hasBirthData: boolean;
  viewerSafeAstro?: SafeDerivedAstrologyResponse | null;
  onFocusSelfLayers?: () => void;
  onRetry?: () => void;
  featuredPerson?: DiscoveryDeckPerson | null;
  heroCandidatesCount?: number;
  heroIndex?: number;
  isLoadingDiscovery?: boolean;
  isErrorDiscovery?: boolean;
  onRetryDiscovery?: () => void;
  onNextHero?: () => void;
}

export function HomeDailyEnergy({
  data,
  isLoading,
  isError,
  hasBirthData,
  viewerSafeAstro = null,
  onFocusSelfLayers,
  onRetry,
  featuredPerson = null,
  heroCandidatesCount = 0,
  heroIndex = 0,
  isLoadingDiscovery = false,
  isErrorDiscovery = false,
  onRetryDiscovery,
  onNextHero,
}: HomeDailyEnergyProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'daily' | 'weekly'>('daily');
  const [fullDisclosureOpen, setFullDisclosureOpen] = useState(false);
  const [whyExpanded, setWhyExpanded] = useState(false);
  const [weeklyWhyExpanded, setWeeklyWhyExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [weeklyCopied, setWeeklyCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const { openJester } = useJesterChat();
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);

  useEffect(() => {
    setHeroImgError(false);
  }, [featuredPerson?.id]);

  const weekly = useQuery({
    queryKey: ['weekly-energy', user?.id],
    queryFn: () => API.interpretations.getWeeklyEnergy(undefined, 'ka'),
    enabled: !!user,
    staleTime: 120_000,
  });

  // Daily values
  const dateLabel = georgianDate(data?.date) || getTodayFallbackKa();
  const dailyArchetypeLabel = data?.label?.trim() || 'დღის ენერგია';
  const fallbackQuote =
    'დღეს სამყარო შედარებით მშვიდია, მაგრამ საკუთარ თავთან გულწრფელობას ვერ გაექცევი.';
  const dailyObservation = data?.interpretation?.text?.trim() || fallbackQuote;
  const dailyExplanation =
    data?.explanation ||
    'ეს გზავნილი ასახავს დღის მთავარ ტონს. მიჰყევი ამ მუხტს მშვიდად — ნუ შეეჭიდები იმას, რაც დღეს ისედაც თვალსაჩინოა.';
  const isDailyRealTransit = data?.detection_mode === 'real_transit';
  const primaryDailyTransit = data?.primary_transit;

  // Weekly values
  const weeklyData = weekly.data;
  const weeklyPeriod = weeklyData?.period || 'მიმდინარე კვირა';
  const weeklyArchetypeLabel =
    weeklyData?.interpretation?.label || weeklyData?.preview?.archetype_label || 'კვირის ენერგია';
  const weeklyQuote = weeklyData?.interpretation?.quote?.trim() || '';
  const isWeeklyRealTransit = weeklyData?.astrological_basis?.detection_mode === 'real_transit';
  const primaryWeeklyTransit = weeklyData?.astrological_basis?.primary_transit;

  const { lead: headlineLead, accent: headlineAccent } = splitHeroHeadline(dailyArchetypeLabel);
  const shortDailyExcerpt = buildShortExcerpt(dailyObservation, fallbackQuote);

  // Live Discovery Spotlight values (strictly authorized, zero invented data)
  const heroPhotoUrl = featuredPerson ? featuredPerson.photos?.[0]?.url || featuredPerson.avatar_url : null;
  const heroShortName = featuredPerson ? formatShortName(featuredPerson.display_name) : '';
  const heroInitial = heroShortName ? heroShortName.charAt(0).toUpperCase() : 'J';
  const heroAge = featuredPerson?.age != null ? `${featuredPerson.age}` : null;
  const heroRawCity = featuredPerson?.city_name || featuredPerson?.city || null;
  const heroCity = heroRawCity ? heroRawCity.split(',')[0].trim() : null;
  const heroZodiac = featuredPerson ? formatZodiacSign(featuredPerson.astrology?.sun_sign) : null;
  const heroShared = verifiedSharedInterests(featuredPerson);
  const heroObservation = featuredPerson ? personObservation(featuredPerson) : null;
  const heroAxis = heroAxisItems(featuredPerson);
  const heroSatelliteLabel =
    heroShared.length > 0
      ? `საერთო: ${heroShared[0].name}${heroShared.length > 1 ? ` +${heroShared.length - 1}` : ''}`
      : featuredPerson?.interests?.[0]?.name || (featuredPerson?.same_city ? 'ერთ ქალაქში' : null);

  const handleCopyDaily = async () => {
    if (!dailyObservation) return;
    try {
      await navigator.clipboard.writeText(`„${dailyObservation}“\n— JESTER (${dailyArchetypeLabel})`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCopyWeekly = async () => {
    if (!weeklyQuote) return;
    try {
      await navigator.clipboard.writeText(`„${weeklyQuote}“\n— JESTER (${weeklyArchetypeLabel})`);
      setWeeklyCopied(true);
      setTimeout(() => setWeeklyCopied(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab((prev) => (prev === 'daily' ? 'weekly' : 'daily'));
    }
  };

  const handleUnlockWeekly = async () => {
    setIsUnlocking(true);
    setUnlockError(null);
    try {
      await API.interpretations.unlockWeeklyEnergy();
      await Promise.all([
        weekly.refetch(),
        queryClient.invalidateQueries({ queryKey: ['wallet-me'] }),
        queryClient.invalidateQueries({ queryKey: ['wallet-transactions'] }),
      ]);
    } catch (err: any) {
      console.error('Failed to unlock weekly energy:', err);
      const msg = err?.message || 'გახსნა ვერ მოხერხდა. გადაამოწმე ვარსკვლავების ბალანსი.';
      setUnlockError(msg);
    } finally {
      setIsUnlocking(false);
    }
  };

  if (isLoading) {
    return (
      <section className="home-hero-section" aria-label="დღის და კვირის ენერგია">
        <div className="home-hero-grid">
          <div className="home-hero-copy-col">
            <div className="home-skeleton-line short" />
            <div className="home-skeleton-line title" />
            <div className="home-skeleton-line body" />
          </div>
          <div className="home-hero-visual-col">
            <div className="home-hero-skeleton-portrait" />
          </div>
        </div>
      </section>
    );
  }

  if (isError && activeTab === 'daily') {
    return (
      <section className="home-hero-section" aria-label="დღის და კვირის ენერგია">
        <div className="home-error-card">
          <h1 className="home-error-title">დღის ენერგია ვერ ჩაიტვირთა</h1>
          <p className="home-error-desc">
            სერვერთან კავშირი შეფერხდა. სცადე ხელახლა რამდენიმე წამში.
          </p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="home-editorial-btn-outline">
              ხელახლა ცდა
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="home-hero-section" aria-labelledby="home-energy-heading">
      {/* MAIN HERO COMPOSITION: Today's Brief (Left) + Live Discovery Module (Right) */}
      <div className="home-hero-grid">
        {/* LEFT COLUMN: Compact Day Eyebrow, Period Tabs, 2-Line Display Title, Brief Excerpt, Actions */}
        <div className="home-hero-copy-col">
          <div className="home-hero-kicker-bar">
            <span className="home-hero-eyebrow">
              {dateLabel} · {isDailyRealTransit ? 'პირადი ტრანზიტი' : 'დღის ფონი'}
            </span>
            <div className="home-period-tabs" role="tablist" aria-label="ენერგიის პერიოდი">
              <button
                type="button"
                role="tab"
                id="tab-daily-energy"
                aria-selected={activeTab === 'daily'}
                aria-controls="panel-daily-energy"
                tabIndex={activeTab === 'daily' ? 0 : -1}
                className={`home-period-tab ${activeTab === 'daily' ? 'active' : ''}`}
                onClick={() => setActiveTab('daily')}
                onKeyDown={handleTabKeyDown}
              >
                დღე
              </button>
              <button
                type="button"
                role="tab"
                id="tab-weekly-energy"
                aria-selected={activeTab === 'weekly'}
                aria-controls="panel-weekly-energy"
                tabIndex={activeTab === 'weekly' ? 0 : -1}
                className={`home-period-tab ${activeTab === 'weekly' ? 'active' : ''}`}
                onClick={() => setActiveTab('weekly')}
                onKeyDown={handleTabKeyDown}
              >
                <span>კვირა</span>
                <span
                  className={`home-tab-star-badge ${weeklyData?.is_unlocked ? 'is-unlocked' : ''}`}
                  aria-label={weeklyData?.is_unlocked ? 'გახსნილია' : '5 ვარსკვლავი'}
                >
                  ✦ {weeklyData?.is_unlocked ? 'ღიაა' : '5'}
                </span>
              </button>
            </div>
          </div>

          <div className="home-hero-self-bar" aria-label="შენი პირადი პორტრეტი">
            {hasBirthData && viewerSafeAstro?.sun_sign ? (
              <>
                <div className="home-hero-self-triad">
                  <span className="home-hero-self-pill">☉ {formatZodiacSign(viewerSafeAstro.sun_sign)}</span>
                  {viewerSafeAstro.moon_sign && (
                    <span className="home-hero-self-pill">☾ {formatZodiacSign(viewerSafeAstro.moon_sign)}</span>
                  )}
                  {viewerSafeAstro.ascendant_sign && (
                    <span className="home-hero-self-pill">↑ {formatZodiacSign(viewerSafeAstro.ascendant_sign)}</span>
                  )}
                </div>
                {onFocusSelfLayers ? (
                  <button type="button" onClick={onFocusSelfLayers} className="home-hero-self-link">
                    შენი 7 შრე →
                  </button>
                ) : (
                  <Link to="/me" className="home-hero-self-link">
                    პირადი პორტრეტი →
                  </Link>
                )}
              </>
            ) : (
              <>
                <span className="home-hero-self-muted">პირადი პორტრეტი დაბადების მონაცემებით ითვლება</span>
                <Link to="/me/birth-data" className="home-hero-self-link">
                  მონაცემების შეყვანა →
                </Link>
              </>
            )}
          </div>

          <h1 id="home-energy-heading" className="home-hero-headline">
            <span className="home-hero-headline-ink">{headlineLead}</span>{' '}
            <span className="home-hero-headline-vermilion">{headlineAccent}</span>
          </h1>

          <p className="home-hero-excerpt">„{shortDailyExcerpt}“</p>

          <div className="home-hero-actions">
            <button
              type="button"
              onClick={() => {
                trackEvent('jester_ai_open', { source: 'daily_energy' });
                openJester({
                  dailyContext: {
                    date: data?.date || undefined,
                    label: dailyArchetypeLabel,
                    observation: dailyObservation.slice(0, 500),
                  },
                  surfaceContext: {
                    surface: 'home',
                    title: dailyArchetypeLabel,
                    summary: dailyObservation.slice(0, 350),
                  },
                });
              }}
              className="home-hero-primary-btn"
            >
              <span>ჰკითხე ჯესტერს</span>
              <span aria-hidden="true">→</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeTab === 'weekly') {
                  setActiveTab('daily');
                  setFullDisclosureOpen(true);
                } else {
                  setFullDisclosureOpen((prev) => !prev);
                }
              }}
              aria-expanded={activeTab === 'daily' ? fullDisclosureOpen : undefined}
              aria-controls="home-daily-disclosure-panel"
              className="home-hero-secondary-btn"
            >
              <span className="home-hero-play-dot" aria-hidden="true">
                {fullDisclosureOpen && activeTab === 'daily' ? '▴' : '▸'}
              </span>
              <span>
                {fullDisclosureOpen && activeTab === 'daily' ? 'ტექსტის დახურვა' : 'სრული გზავნილი'}
              </span>
            </button>
          </div>

          <div className="home-hero-footnote">
            <svg viewBox="0 0 36 22" fill="none" className="home-hero-glyph-svg" aria-hidden="true">
              <circle cx="11" cy="11" r="8" stroke="var(--jester-home-gold-hairline)" strokeWidth="1.2" />
              <circle cx="23" cy="11" r="8" stroke="var(--jester-home-gold-hairline)" strokeWidth="1.2" />
              <circle cx="17" cy="11" r="2.2" fill="var(--jester-home-vermilion)" />
            </svg>
            <p className="home-hero-footnote-copy">
              <span>ზუსტი ტრანზიტები და ფსიქოლოგიური სარკე</span>
              <button
                type="button"
                onClick={() => setWhyExpanded((prev) => !prev)}
                className="home-hero-inline-why"
                aria-expanded={whyExpanded}
                aria-controls="home-why-details"
              >
                რატომ დღეს? {whyExpanded ? '▴' : '▾'}
              </button>
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN: LIVE DISCOVERY HERO MODULE (Real eligible profile or clean line-art empty/error) */}
        <div className="home-hero-visual-col" aria-label="აღმოჩენის რჩეული პროფილი">
          {/* Desktop Purposeful Thin Gold Orbital Geometry */}
          <svg viewBox="0 0 640 460" fill="none" className="home-hero-orbit-svg" aria-hidden="true">
            <circle cx="388" cy="230" r="204" stroke="var(--jester-home-gold-hairline)" strokeWidth="1" />
            <circle cx="430" cy="222" r="144" stroke="var(--jester-home-gold-hairline-soft)" strokeWidth="1" />
            <path
              d="M278 398 C356 424, 466 392, 524 316 C566 262, 570 184, 532 132 C496 84, 424 72, 374 102"
              stroke="var(--jester-home-gold-hairline)"
              strokeWidth="1"
            />
            <line x1="126" y1="22" x2="126" y2="438" stroke="var(--jester-home-gold-hairline-soft)" strokeWidth="1" />
            <line x1="42" y1="228" x2="318" y2="228" stroke="var(--jester-home-gold-hairline-soft)" strokeWidth="1" />
            <circle cx="126" cy="228" r="3" fill="var(--jester-home-gold-hairline)" />
            <circle cx="388" cy="26" r="3" fill="var(--jester-home-gold-hairline)" />
            <circle cx="126" cy="368" r="3.5" fill="var(--jester-home-vermilion)" fillOpacity="0.72" />
          </svg>

          {/* Simplified Orbital Arc for 390px Mobile */}
          <svg viewBox="0 0 360 190" fill="none" className="home-hero-orbit-mobile-svg" aria-hidden="true">
            <circle cx="248" cy="95" r="88" stroke="var(--jester-home-gold-hairline)" strokeWidth="1" />
            <line x1="8" y1="95" x2="112" y2="95" stroke="var(--jester-home-gold-hairline-soft)" strokeWidth="1" />
            <circle cx="104" cy="48" r="3" fill="var(--jester-home-vermilion)" fillOpacity="0.75" />
          </svg>

          {isLoadingDiscovery ? (
            <div className="home-hero-discovery-card is-loading" aria-busy="true">
              <div className="home-hero-skeleton-portrait" />
              <div className="home-hero-discovery-footer">
                <div className="home-skeleton-line short" />
                <div className="home-skeleton-line body" />
              </div>
            </div>
          ) : isErrorDiscovery ? (
            <div className="home-hero-discovery-card is-empty" role="alert">
              <svg viewBox="0 0 120 84" fill="none" className="home-empty-orbit-svg" aria-hidden="true">
                <circle cx="48" cy="42" r="28" stroke="var(--jester-home-gold-hairline)" strokeWidth="1.2" />
                <circle cx="72" cy="42" r="28" stroke="var(--jester-home-gold-hairline-soft)" strokeWidth="1.2" />
                <circle cx="60" cy="42" r="4" fill="var(--jester-home-vermilion)" />
              </svg>
              <strong className="home-hero-empty-title">აღმოჩენა დროებით შეფერხდა</strong>
              <p className="home-hero-empty-copy">პროფილების ჩატვირთვა ვერ მოხერხდა.</p>
              {onRetryDiscovery && (
                <button type="button" onClick={onRetryDiscovery} className="home-editorial-btn-outline">
                  ხელახლა ცდა
                </button>
              )}
            </div>
          ) : !featuredPerson ? (
            <div className="home-hero-discovery-card is-empty">
              <svg viewBox="0 0 120 84" fill="none" className="home-empty-orbit-svg" aria-hidden="true">
                <circle cx="48" cy="42" r="28" stroke="var(--jester-home-gold-hairline)" strokeWidth="1.2" />
                <circle cx="72" cy="42" r="28" stroke="var(--jester-home-gold-hairline-soft)" strokeWidth="1.2" />
                <circle cx="60" cy="42" r="4" fill="var(--jester-home-vermilion)" />
              </svg>
              <strong className="home-hero-empty-title">ახალი ადამიანები გზაში არიან</strong>
              <p className="home-hero-empty-copy">
                დაათვალიერე აღმოჩენა ან დაამატე საერთო ინტერესები შენს პროფილში.
              </p>
              <Link to="/discover" className="home-editorial-btn-outline">
                აღმოჩენაში გადასვლა →
              </Link>
            </div>
          ) : (
            <div className="home-hero-live-stage">
              {/* Verified Shared Interest Satellite OR Real Grounded Signal (no synthetic fallback label) */}
              {heroSatelliteLabel && (
                <div className="home-hero-satellite-chip">
                  <span
                    className={`home-hero-satellite-dot ${heroShared.length > 0 ? 'is-shared' : 'is-neutral'}`}
                    aria-hidden="true"
                  />
                  <span>{heroSatelliteLabel}</span>
                </div>
              )}

              <div className="home-hero-discovery-card">
                <Link
                  to={`/people/${featuredPerson.id}?returnTo=/`}
                  className={`home-hero-portrait-frame ${heroPhotoUrl && !heroImgError ? '' : 'is-initials'}`}
                  aria-label={`${heroShortName} — პროფილის ნახვა`}
                >
                  {heroPhotoUrl && !heroImgError ? (
                    <ProfileImage
                      src={heroPhotoUrl}
                      alt={heroShortName}
                      className="home-hero-portrait-img"
                      mediaSize="card"
                      loading="eager"
                      onError={() => setHeroImgError(true)}
                    />
                  ) : (
                    <div className="home-hero-initials-fallback" aria-hidden="true">
                      <div className="home-hero-fallback-ring-lg" />
                      <div className="home-hero-fallback-ring-sm">
                        <span className="home-hero-fallback-initial">{heroInitial}</span>
                      </div>
                      {heroZodiac && <span className="home-hero-fallback-zodiac">{heroZodiac}</span>}
                    </div>
                  )}
                </Link>

                <div className="home-hero-discovery-footer">
                  <div className="home-hero-profile-meta">
                    <div className="home-hero-profile-title-row">
                      <span className="home-hero-profile-name">
                        {heroShortName}
                        {heroAge ? `, ${heroAge}` : ''}
                      </span>
                      {(heroCity || heroZodiac) && (
                        <span className="home-hero-profile-sub">
                          {heroCity}
                          {heroCity && heroZodiac ? ' · ' : ''}
                          {heroZodiac}
                        </span>
                      )}
                    </div>

                    {heroObservation && (
                      <p className="home-hero-profile-hook">„{heroObservation}“</p>
                    )}
                  </div>

                  <div className="home-hero-profile-controls">
                    <Link
                      to={`/people/${featuredPerson.id}?returnTo=/`}
                      className="home-hero-open-profile-link"
                    >
                      პროფილის გახსნა →
                    </Link>

                    {heroCandidatesCount > 1 && onNextHero && (
                      <button
                        type="button"
                        onClick={onNextHero}
                        className="home-hero-next-btn"
                        aria-label={`შემდეგი პროფილი (${heroIndex + 1} / ${heroCandidatesCount})`}
                        title="შემდეგი ადამიანი"
                      >
                        <span>შემდეგი</span>
                        <span aria-hidden="true">›</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Subtle Right-Edge Vertical Axis (Live featured person traits on desktop) */}
          <aside
            className="home-hero-axis"
            aria-label={featuredPerson ? 'პროფილის მოკლე მახასიათებლები' : undefined}
            aria-hidden={!featuredPerson || undefined}
          >
            {heroAxis.length > 0 && (
              <ul className="home-hero-axis-list">
                {heroAxis.map((item) => (
                  <li key={item.label} className={item.isShared ? 'is-shared' : undefined}>
                    {item.label}
                  </li>
                ))}
              </ul>
            )}
            <p className="home-hero-axis-note">
              მხოლოდ ნამდვილი<br />ადამიანები.<br />18+ სივრცე.
            </p>
          </aside>
        </div>
      </div>

      {/* Missing Birth Data Banner */}
      {!hasBirthData && (
        <div className="home-banner home-missing-banner" role="alert">
          <div className="home-missing-content">
            <strong>პირადი ასტრონომიული მონაცემები არ არის შეყვანილი</strong>
            <p>
              ენერგია ნაჩვენებია ზოგადი ფონით. ზუსტი ტრანზიტებისთვის შეიყვანე დაბადების თარიღი და დრო.
            </p>
          </div>
          <Link to="/me" className="home-btn home-btn-sm home-btn-primary">
            მონაცემების შეყვანა →
          </Link>
        </div>
      )}

      {/* INLINE ASTRONOMICAL PROVENANCE DRAWER ("რატომ დღეს?") */}
      {whyExpanded && activeTab === 'daily' && (
        <div id="home-why-details" className="home-why-content">
          {primaryDailyTransit ? (
            <div className="home-transit-breakdown">
              <div className="home-transit-row">
                <span className="home-transit-prop">მთავარი გავლენა:</span>
                <strong className="home-transit-val">{primaryDailyTransit.context_label_ka}</strong>
              </div>
              <div className="home-transit-row">
                <span className="home-transit-prop">კავშირი და ძალა:</span>
                <span className="home-transit-val">
                  {formatAspectTypeKa(primaryDailyTransit.aspect_type)} · სიზუსტე{' '}
                  {primaryDailyTransit.orb_diff.toFixed(2)}° · ინტენსივობა{' '}
                  {(primaryDailyTransit.aspect_strength * 100).toFixed(0)}%
                </span>
              </div>
              <div className="home-transit-row">
                <span className="home-transit-prop">წყარო:</span>
                <span className="home-transit-val">
                  {isDailyRealTransit
                    ? '✓ დადასტურებულია Swiss Ephemeris-ის რეალური ტრანზიტით'
                    : '○ მშვიდი კოსმიური ფონი'}
                </span>
              </div>
            </div>
          ) : (
            <div className="home-transit-breakdown">
              <p className="home-transit-muted">
                დღეს ცაზე მკვეთრი შეჯახებები არ გაქვს — მშვიდი ფონია და რიტმს მთლიანად შენ კარნახობ.
              </p>
            </div>
          )}
        </div>
      )}

      {/* FULL DAILY MESSAGE DISCLOSURE PANEL (opened via "სრული გზავნილი") */}
      {activeTab === 'daily' && fullDisclosureOpen && (
        <div
          id="home-daily-disclosure-panel"
          role="tabpanel"
          aria-labelledby="tab-daily-energy"
          className="home-reading-disclosure"
        >
          <div className="home-reading-disclosure-inner">
            <div className="home-reading-header">
              <span className="home-reading-kicker">დღის სრული გზავნილი · {dailyArchetypeLabel}</span>
              <div className="home-reading-utilities">
                <button
                  type="button"
                  onClick={() => {
                    trackEvent('daily_energy_share', { surface: 'daily_energy' });
                    setShareOpen(true);
                  }}
                  className="home-dispatch-utility-link"
                >
                  <HomeIcon kind="share" />
                  <span>გაზიარება</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyDaily}
                  className={`home-dispatch-utility-link ${copied ? 'is-copied' : ''}`}
                >
                  <HomeIcon kind={copied ? 'check' : 'copy'} />
                  <span>{copied ? 'დაკოპირდა' : 'კოპირება'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullDisclosureOpen(false)}
                  className="home-dispatch-utility-link"
                  aria-label="დახურვა"
                >
                  დახურვა ✕
                </button>
              </div>
            </div>

            <blockquote className="home-reading-full-quote">„{dailyObservation}“</blockquote>
            <p className="home-reading-full-explanation">{dailyExplanation}</p>
          </div>
        </div>
      )}

      {/* WEEKLY ENERGY PANEL */}
      {activeTab === 'weekly' && (
        <div
          id="panel-weekly-energy"
          role="tabpanel"
          aria-labelledby="tab-weekly-energy"
          tabIndex={0}
          className="home-reading-disclosure"
        >
          {weekly.isLoading && (
            <div className="home-reading-disclosure-inner">
              <div className="home-skeleton-line short" />
              <div className="home-skeleton-line title" />
              <div className="home-skeleton-line body" />
            </div>
          )}

          {weekly.isError && (
            <div className="home-reading-disclosure-inner">
              <p className="home-error-desc">კვირის ენერგიის მონაცემების ჩატვირთვა ვერ მოხერხდა.</p>
              <button type="button" onClick={() => void weekly.refetch()} className="home-editorial-btn-outline">
                ხელახლა ცდა
              </button>
            </div>
          )}

          {weeklyData && (
            <div className="home-reading-disclosure-inner">
              <div className="home-daily-header">
                <div className="home-daily-meta">
                  <span className="home-badge home-date-badge">{weeklyPeriod}</span>
                  <span className="home-badge home-archetype-badge">{weeklyArchetypeLabel}</span>
                  {!weeklyData.is_unlocked && (
                    <span className="home-badge home-star-cost-badge">✦ {weeklyData.star_cost ?? 5} ვარსკვლავი</span>
                  )}
                  {weeklyData.is_unlocked && isWeeklyRealTransit && (
                    <span className="home-badge home-real-badge">● რეალური ტრანზიტები</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('daily')}
                  className="home-dispatch-utility-link"
                >
                  დღეზე დაბრუნება →
                </button>
              </div>

              {!weeklyData.is_unlocked && (
                <div className="home-weekly-locked-card">
                  <div className="home-weekly-locked-header">
                    <div className="home-weekly-lock-icon" aria-hidden="true">
                      <HomeIcon kind="lock" />
                    </div>
                    <div className="home-weekly-locked-title-group">
                      <h2 className="home-daily-title">კვირის სცენარი და განაჩენი</h2>
                      <span className="home-weekly-locked-badge">დახურულია</span>
                    </div>
                  </div>

                  <blockquote className="home-weekly-teaser-quote">
                    „{weeklyData.preview?.teaser || 'კვირის მთავარი ტენდენცია განსაკუთრებულ ყურადღებას მოითხოვს.'}“
                  </blockquote>

                  <div className="home-weekly-status-notice" role="status">
                    <div className="home-notice-badge">✦ გახსნა ვარსკვლავებით</div>
                    <p className="home-notice-text">
                      {weeklyData.notice || 'კვირის სრული ენერგია და 3-პუნქტიანი გზამკვლევი იხსნება 5 ვარსკვლავით.'}
                    </p>
                  </div>

                  <div className="home-weekly-locked-actions">
                    <button
                      type="button"
                      onClick={handleUnlockWeekly}
                      disabled={isUnlocking}
                      className="home-hero-primary-btn"
                    >
                      <span aria-hidden="true">✦</span>
                      <span>{isUnlocking ? 'იხსნება…' : `გახსნა (${weeklyData.star_cost ?? 5} ვარსკვლავი)`}</span>
                    </button>
                    {unlockError && (
                      <p role="alert" className="home-unlock-error">
                        {unlockError}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {weeklyData.is_unlocked && weeklyData.interpretation && (
                <div className="home-weekly-unlocked-body">
                  <h2 className="home-daily-title">კვირის სცენარი და განაჩენი</h2>
                  <blockquote className="home-reading-full-quote">„{weeklyData.interpretation.quote}“</blockquote>

                  <div>
                    <button
                      type="button"
                      onClick={handleCopyWeekly}
                      className={`home-dispatch-utility-link ${weeklyCopied ? 'is-copied' : ''}`}
                    >
                      <HomeIcon kind={weeklyCopied ? 'check' : 'copy'} />
                      <span>{weeklyCopied ? 'დაკოპირდა' : 'კოპირება'}</span>
                    </button>
                  </div>

                  <div className="home-weekly-points-grid">
                    <div className="home-weekly-point-card">
                      <div className="home-point-header">
                        <span className="home-point-num">01</span>
                        <strong className="home-point-title">რა თამაში მიდის ამ კვირაში</strong>
                      </div>
                      <p className="home-point-text" style={{ whiteSpace: 'pre-line' }}>
                        {weeklyData.interpretation.theme}
                      </p>
                    </div>

                    <div className="home-weekly-point-card">
                      <div className="home-point-header">
                        <span className="home-point-num">02</span>
                        <strong className="home-point-title">უხერხული კითხვა სარკესთან</strong>
                      </div>
                      <p className="home-point-text" style={{ whiteSpace: 'pre-line' }}>
                        {weeklyData.interpretation.reflection}
                      </p>
                    </div>

                    <div className="home-weekly-point-card">
                      <div className="home-point-header">
                        <span className="home-point-num">03</span>
                        <strong className="home-point-title">სად არ გაფლანგო ძალა</strong>
                      </div>
                      <p className="home-point-text" style={{ whiteSpace: 'pre-line' }}>
                        {weeklyData.interpretation.focus}
                      </p>
                    </div>
                  </div>

                  {weeklyData.significant_periods && weeklyData.significant_periods.length > 0 && (
                    <div className="home-weekly-periods-block">
                      <h3 className="home-periods-title">კვირის მახეები და პიკური დღეები</h3>
                      <div className="home-periods-list">
                        {weeklyData.significant_periods.map((sp, idx) => {
                          const isHardPeak = sp.aspect_type === 'square' || sp.aspect_type === 'opposition';
                          const peakToneLabel = isHardPeak
                            ? 'მაღალი წნევა · გამოცდა'
                            : sp.aspect_type === 'conjunction'
                              ? 'კვირის პიკური მუხტი'
                              : 'მწვანე შუქი · უპირატესობა';
                          return (
                            <div key={idx} className="home-period-item">
                              <div className="home-period-top">
                                <span className="home-period-day-badge">{sp.day_name_ka}</span>
                                <span className="home-period-transit">{peakToneLabel}</span>
                              </div>
                              <p className="home-period-desc">{sp.significance_description_ka}</p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="home-why-drawer">
                    <button
                      type="button"
                      className="home-why-toggle-btn"
                      onClick={() => setWeeklyWhyExpanded(!weeklyWhyExpanded)}
                      aria-expanded={weeklyWhyExpanded}
                      aria-controls="home-weekly-why-details"
                    >
                      <span>რატომ ასეთი კვირა? · ასტრონომიული ფონი</span>
                      <span className={`home-chevron ${weeklyWhyExpanded ? 'expanded' : ''}`} aria-hidden="true">
                        ▼
                      </span>
                    </button>

                    {weeklyWhyExpanded && (
                      <div id="home-weekly-why-details" className="home-why-content">
                        {primaryWeeklyTransit ? (
                          <div className="home-transit-breakdown">
                            <div className="home-transit-row">
                              <span className="home-transit-prop">მთავარი გავლენა:</span>
                              <strong className="home-transit-val">{primaryWeeklyTransit.context_label_ka}</strong>
                            </div>
                            <div className="home-transit-row">
                              <span className="home-transit-prop">პიკური დღე:</span>
                              <span className="home-transit-val">
                                {primaryWeeklyTransit.peak_day_ka} · სიზუსტე{' '}
                                {primaryWeeklyTransit.min_orb_diff.toFixed(2)}°
                              </span>
                            </div>
                            <div className="home-transit-row">
                              <span className="home-transit-prop">რამდენ ხანს იგრძნობ:</span>
                              <span className="home-transit-val">დაახლოებით {primaryWeeklyTransit.duration_days} დღე</span>
                            </div>
                          </div>
                        ) : (
                          <p className="home-transit-muted">
                            ამ კვირაში ცაზე მკვეთრი შეჯახებები არ გაქვს — მშვიდი ფონია.
                          </p>
                        )}
                        <div className="home-epistemic-notice">
                          <p>
                            <strong>ასტრონომია:</strong> {weeklyData.astrological_basis?.epistemic_astronomy}
                          </p>
                          <p>
                            <strong>JESTER-ის თარგმანი:</strong> {weeklyData.astrological_basis?.epistemic_interpretation}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Privacy-Safe Daily Energy Share Card Modal */}
      <ShareCardModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        layer={{ number: 0, title: 'დღის ენერგია' }}
        item={{
          id: `daily-${data?.date || 'today'}`,
          label: dailyArchetypeLabel,
          text: dailyObservation,
        }}
      />
    </section>
  );
}
