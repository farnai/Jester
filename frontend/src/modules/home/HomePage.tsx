import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import { useAuth } from '../../core/auth/useAuth';
import { HomeDailyEnergy } from './HomeDailyEnergy';
import { HomeFeatureTrio } from './HomeFeatureTrio';
import { HomeDoDont } from './HomeDoDont';
import { HomePersonalInsights } from './HomePersonalInsights';
import { HomeNewPeople } from './HomeNewPeople';
import { excludeHeroPerson, selectHeroDiscoveryCandidates } from './homeModel';
import './home.css';
import './homeRebuild.css';

export function HomePage() {
  const { user } = useAuth();
  const [selfExpandSignal, setSelfExpandSignal] = useState(0);
  const [heroIdx, setHeroIdx] = useState(0);

  useEffect(() => {
    setHeroIdx(0);
  }, [user?.id]);

  const profile = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: API.profiles.getMyProfile,
    enabled: !!user,
    staleTime: 60_000,
    retry: 1,
  });

  // 1. Daily Energy & Guidance
  const daily = useQuery({
    queryKey: ['daily-energy', user?.id],
    queryFn: () => API.interpretations.getDailyEnergy('auto', 'ka'),
    enabled: !!user,
    staleTime: 60_000,
    retry: 1,
  });

  // 2. Personal Insights 7-Layer Catalog
  const personalCatalog = useQuery({
    queryKey: ['personal-catalog', user?.id],
    queryFn: () => API.interpretations.getPersonalCatalog('ka'),
    enabled: !!user,
    staleTime: 120_000,
    retry: 1,
  });

  // 2b. Viewer Safe Astrology & Own Interests (real self-discovery & interest radar)
  const viewerSafeAstro = useQuery({
    queryKey: ['astrology', 'me'],
    queryFn: API.astrology.getMySafeAstro,
    enabled: !!user,
    staleTime: 120_000,
    retry: false,
  });

  const interestChoices = useQuery({
    queryKey: ['preference-catalog', 'interests-labels'],
    queryFn: API.interests.list,
    enabled: !!user,
    staleTime: 300_000,
  });

  const myInterests = useQuery({
    queryKey: ['discovery-own-interest-ids', user?.id],
    queryFn: API.interests.getMyInterests,
    enabled: !!user,
    staleTime: 120_000,
  });

  const viewerInterests = (interestChoices.data?.items || []).filter((item) =>
    (myInterests.data?.interest_ids || []).includes(item.id)
  );

  // 3. Connections (real accepted & pending relationships)
  const connections = useQuery({
    queryKey: ['connections'],
    queryFn: API.connections.list,
    enabled: !!user,
    staleTime: 30_000,
    retry: 1,
  });

  // 4a. Viewer-scoped Live Discovery Hero Pool (stable order + verified common interest preference)
  const discoveryHero = useQuery({
    queryKey: ['discovery-home-hero', user?.id],
    queryFn: async ({ signal }) => {
      // Search the eligible pool for shared interests before pagination,
      // not just the first page of the unfiltered results.
      const [shared, general] = await Promise.allSettled([
        API.discovery.people({ shared_only: true, limit: 12 }, signal),
        API.discovery.people({ limit: 24 }, signal),
      ]);
      if (shared.status === 'rejected' && general.status === 'rejected') throw general.reason;
      return [
        ...(shared.status === 'fulfilled' ? shared.value.items : []),
        ...(general.status === 'fulfilled' ? general.value.items : []),
      ];
    },
    enabled: !!user,
    staleTime: 30_000,
    retry: 1,
  });

  // 4b. Below-the-fold Newest People Showcase (deduplicated against featured Hero profile)
  const discoveryNewest = useQuery({
    queryKey: ['discovery-newest', user?.id],
    queryFn: async () => {
      const res = await API.discovery.people({ order: 'newest', limit: 10 });
      return res.items || [];
    },
    enabled: !!user,
    staleTime: 30_000,
    retry: 1,
  });

  const hasBirthData = !!personalCatalog.data?.has_data;
  const connList = connections.data || [];

  const heroCandidates = selectHeroDiscoveryCandidates(
    discoveryHero.data || [],
    connList,
    user?.id || ''
  );
  const safeHeroIdx = heroCandidates.length > 0 ? heroIdx % heroCandidates.length : 0;
  const featuredPerson = heroCandidates[safeHeroIdx] || null;

  const lowerCandidates = excludeHeroPerson(
    discoveryNewest.data && discoveryNewest.data.length > 0
      ? discoveryNewest.data
      : discoveryHero.data || [],
    featuredPerson?.id
  );

  const handleFocusSelfLayers = () => {
    setSelfExpandSignal((n) => n + 1);
    const el = document.getElementById('home-self-layers');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <main className="jester-home-container jester-home-redesign" lang="ka">
      <div className="jester-home-layout">
        {/* 1. DYNAMIC SOCIAL HERO: Self Triad + Daily Message (left) + Live Eligible Discovery Spotlight (right) */}
        <HomeDailyEnergy
          data={daily.data}
          isLoading={daily.isLoading}
          isError={daily.isError}
          hasBirthData={hasBirthData}
          viewerSafeAstro={viewerSafeAstro.data}
          onFocusSelfLayers={handleFocusSelfLayers}
          onRetry={() => void daily.refetch()}
          featuredPerson={featuredPerson}
          heroCandidatesCount={heroCandidates.length}
          heroIndex={safeHeroIdx}
          isLoadingDiscovery={discoveryHero.isLoading}
          isErrorDiscovery={discoveryHero.isError}
          onRetryDiscovery={() => void discoveryHero.refetch()}
          onNextHero={() => setHeroIdx((n) => (n + 1) % Math.max(1, heroCandidates.length))}
        />

        {/* 2. SUPPORTING TRIO: Real Connections, 7-Layer Progress, Interest Radar (Zero duplication) */}
        <HomeFeatureTrio
          connections={connList}
          hasBirthData={hasBirthData}
          viewerAvatarUrl={profile.data?.avatar_url}
          viewerName={profile.data?.display_name}
          catalog={personalCatalog.data}
          viewerInterests={viewerInterests}
          onFocusSelfLayers={handleFocusSelfLayers}
        />

        {/* 3. BELOW-THE-FOLD: DISCOVERY SHOWCASE (Deduplicated against Hero) */}
        <HomeNewPeople
          people={lowerCandidates}
          connections={connList}
          viewerId={user?.id}
          hasHeroPerson={!!featuredPerson}
          isLoading={discoveryNewest.isLoading}
          isError={discoveryNewest.isError}
          onRetry={() => void discoveryNewest.refetch()}
        />

        {/* 4. BELOW-THE-FOLD: DAILY COMPASS DETAILS (იხეირე / არ მიჰქარო) */}
        <HomeDoDont
          doItems={daily.data?.do}
          dontItems={daily.data?.dont}
          doDetailItems={daily.data?.do_items}
          dontDetailItems={daily.data?.dont_items}
          isLoading={daily.isLoading}
          isError={daily.isError}
        />

        {/* 5. BELOW-THE-FOLD: SELF-DISCOVERY 7-LAYER INDEX & ACCORDION */}
        <HomePersonalInsights
          catalog={personalCatalog.data}
          isLoading={personalCatalog.isLoading}
          isError={personalCatalog.isError}
          expandSignal={selfExpandSignal}
          onRetry={() => void personalCatalog.refetch()}
        />
      </div>
    </main>
  );
}
