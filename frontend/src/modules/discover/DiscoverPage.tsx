import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import { useAuth } from '../../core/auth/useAuth';
import { CitySelector, Skeleton } from '../../shared/ui';
import { DiscoverGridCard } from './DiscoverGridCard';
import { DiscoverListView } from './DiscoverListView';
import './discovery.css';

export const DiscoverPage = () => {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();

  const q = params.get('q') || '';
  const city = params.get('city') || '';
  const cityLabel = params.get('cityLabel') || '';
  const shared = params.get('shared') === '1';
  const rawInterest = params.get('interest') || '';
  const interestId = /^[0-9a-f-]{36}$/i.test(rawInterest) ? rawInterest : '';
  const mode = params.get('view') === 'list' ? 'list' : 'grid';
  const activeId = params.get('person') || '';

  const [search, setSearch] = useState(q);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const wasFiltersOpenRef = useRef(false);
  const scrolledToIdRef = useRef<string>('');

  // Sync controlled search input if URL query changes externally (e.g., chip clear or back navigation)
  useEffect(() => {
    setSearch(q);
  }, [q]);

  // Restore focus to filter trigger whenever filter panel/drawer closes
  useEffect(() => {
    if (wasFiltersOpenRef.current && !filtersOpen) {
      filterTriggerRef.current?.focus();
    }
    wasFiltersOpenRef.current = filtersOpen;
  }, [filtersOpen]);

  // Close filter panel/drawer with Escape key
  useEffect(() => {
    if (!filtersOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setFiltersOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filtersOpen]);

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

  const ownInterests = (interestChoices.data?.items ?? []).filter((item) =>
    (myInterests.data?.interest_ids ?? []).includes(item.id)
  );
  const selectedInterest = ownInterests.find((item) => item.id === interestId);

  const page = useInfiniteQuery({
    queryKey: ['discovery-deck', user?.id, q, city, shared, interestId],
    queryFn: ({ pageParam, signal }) =>
      API.discovery.people(
        { q, city_id: city, shared_only: shared, interest_id: interestId, after: pageParam || undefined },
        signal
      ),
    initialPageParam: '',
    getNextPageParam: (last) => last.next_cursor || undefined,
    enabled: !!user,
    refetchOnMount: 'always',
    refetchInterval: 30000,
    retry: 1,
    networkMode: 'always',
  });

  const connections = useQuery({
    queryKey: ['connections'],
    queryFn: API.connections.list,
    enabled: !!user,
    refetchInterval: 15000,
  });

  const people = (page.data?.pages.flatMap((p) => p.items) || []).filter(
    (person, index, all) =>
      all.findIndex((other) => other.id === person.id) === index &&
      !connections.data?.some(
        (c) =>
          c.status === 'blocked' && (c.user_a_id === person.id || c.user_b_id === person.id)
      )
  );

  const foundInList = activeId ? people.some((p) => p.id === activeId) : false;

  const patchParams = (values: Record<string, string>, reset = false) => {
    const next = new URLSearchParams(params);
    if (reset) {
      next.delete('person');
      next.delete('end');
    }
    Object.entries(values).forEach(([key, value]) =>
      value ? next.set(key, value) : next.delete(key)
    );
    setParams(next, { replace: true });
  };

  const clearAllFilters = () => {
    setSearch('');
    const next = new URLSearchParams();
    if (mode === 'list') {
      next.set('view', 'list');
    }
    setParams(next, { replace: true });
    setFiltersOpen(false);
  };

  // Auto-load cursor pages when returning to an activeId on a deeper page
  useEffect(() => {
    if (
      activeId &&
      !foundInList &&
      page.hasNextPage &&
      !page.isFetching &&
      !page.isFetchNextPageError
    ) {
      void page.fetchNextPage();
    }
  }, [activeId, foundInList, page.hasNextPage, page.isFetching, page.isFetchNextPageError]);

  // Scroll smoothly to active profile card when returning from /people/:id or switching from list view
  useEffect(() => {
    if (!activeId || !foundInList || mode !== 'grid') return;
    if (scrolledToIdRef.current === activeId) return;
    scrolledToIdRef.current = activeId;
    const targetEl = document.querySelector<HTMLElement>(`[data-person-id="${activeId}"]`);
    targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeId, foundInList, mode]);

  const activeFilterCount = Number(Boolean(city)) + Number(shared) + Number(Boolean(interestId));
  const hasAnyFilter = Boolean(q || city || shared || interestId);

  const buildProfileLink = (personId: string) => {
    const returnParams = new URLSearchParams(params);
    returnParams.set('person', personId);
    returnParams.delete('end');
    return `/people/${personId}?returnTo=${encodeURIComponent(`/discover?${returnParams}`)}`;
  };

  const isInitialLoading =
    page.isPending || (Boolean(activeId) && !foundInList && page.hasNextPage && page.isFetching);

  return (
    <div className="discover-shell">
      <header className="discover-header">
        <div className="discover-header-title">
          <h1>აღმოაჩინე ადამიანები</h1>
          {!isInitialLoading && !(page.isError && !page.data) && (
            <span className="discover-count-pill">
              {people.length}
              {page.hasNextPage ? '+' : ''} პროფილი
            </span>
          )}
        </div>

        <div className="discover-toolbar">
          <form
            className="discover-search-form"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              patchParams({ q: search.trim() }, true);
            }}
          >
            <label htmlFor="people-search" className="discover-sr">
              სახელით ძიება
            </label>
            <div className="discover-search-input-wrap">
              <span className="discover-search-icon" aria-hidden="true">
                ⌕
              </span>
              <input
                id="people-search"
                type="search"
                value={search}
                maxLength={80}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="მოძებნე სახელით…"
              />
              {search && (
                <button
                  type="button"
                  className="discover-search-clear"
                  aria-label="ძებნის გასუფთავება"
                  onClick={() => {
                    setSearch('');
                    if (q) patchParams({ q: '' }, true);
                  }}
                >
                  ×
                </button>
              )}
            </div>
            <button type="submit" className="discover-search-submit">
              ძებნა
            </button>
          </form>

          <div className="discover-toolbar-controls">
            <button
              ref={filterTriggerRef}
              type="button"
              className={`discover-filter-trigger${filtersOpen || activeFilterCount > 0 ? ' is-active' : ''}`}
              aria-expanded={filtersOpen}
              aria-controls="discover-filters-panel"
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <span>ფილტრები</span>
              {activeFilterCount > 0 && (
                <span className="discover-filter-badge">{activeFilterCount}</span>
              )}
            </button>

            <div className="discover-view-switch" role="group" aria-label="აღმოჩენის ხედი">
              <button
                type="button"
                aria-pressed={mode === 'grid'}
                onClick={() => {
                  scrolledToIdRef.current = '';
                  patchParams({ view: '' });
                }}
              >
                ბარათები
              </button>
              <button
                type="button"
                aria-pressed={mode === 'list'}
                onClick={() => patchParams({ view: 'list' })}
              >
                სია
              </button>
            </div>
          </div>
        </div>

        <div className="discover-interest-rail" role="group" aria-label="ინტერესებით ფილტრი">
          <button
            type="button"
            className={`discover-rail-chip${!shared && !interestId ? ' is-active' : ''}`}
            aria-pressed={!shared && !interestId}
            onClick={() => patchParams({ shared: '', interest: '' }, true)}
          >
            ყველა
          </button>
          <button
            type="button"
            className={`discover-rail-chip${shared && !interestId ? ' is-active' : ''}`}
            aria-pressed={shared && !interestId}
            onClick={() => patchParams({ shared: shared ? '' : '1', interest: '' }, true)}
          >
            ✦ საერთო ინტერესებით
          </button>
          {ownInterests.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`discover-rail-chip${interestId === item.id ? ' is-active' : ''}`}
              aria-pressed={interestId === item.id}
              onClick={() =>
                patchParams(
                  { interest: interestId === item.id ? '' : item.id, shared: '' },
                  true
                )
              }
            >
              {item.name}
            </button>
          ))}
        </div>

        {filtersOpen && (
          <div className="discover-filters-container">
            <div
              className="discover-filters-backdrop"
              aria-hidden="true"
              onClick={() => setFiltersOpen(false)}
            />
            <section
              id="discover-filters-panel"
              className="discover-filters-panel"
              role="dialog"
              aria-modal="false"
              aria-label="ფილტრები"
            >
              <div className="discover-filters-panel-head">
                <h2>ფილტრები</h2>
                <button
                  type="button"
                  className="discover-filters-close"
                  aria-label="ფილტრების დახურვა"
                  onClick={() => setFiltersOpen(false)}
                >
                  ×
                </button>
              </div>

              <div className="discover-filters-grid">
                <div className="discover-filters-city">
                  <CitySelector
                    value={city || null}
                    initialDisplayLabel={cityLabel}
                    label="ქალაქი"
                    onChange={(selected) =>
                      patchParams({ city: selected.city_id, cityLabel: selected.display_name }, true)
                    }
                    onClear={() => patchParams({ city: '', cityLabel: '' }, true)}
                  />
                </div>

                <div className="discover-filters-checks">
                  <label className="discover-check">
                    <input
                      type="checkbox"
                      checked={shared}
                      onChange={(event) =>
                        patchParams({ shared: event.target.checked ? '1' : '' }, true)
                      }
                    />
                    <span>მხოლოდ საერთო ინტერესებით</span>
                  </label>
                </div>
              </div>

              <div className="discover-filters-panel-foot">
                <button
                  type="button"
                  className="discover-btn-secondary"
                  disabled={!hasAnyFilter}
                  onClick={clearAllFilters}
                >
                  ფილტრების გასუფთავება
                </button>
                <button
                  type="button"
                  className="discover-btn-primary"
                  onClick={() => setFiltersOpen(false)}
                >
                  ჩვენება
                </button>
              </div>
            </section>
          </div>
        )}
      </header>

      {hasAnyFilter && (
        <div className="discover-active-filters" aria-label="აქტიური ფილტრები">
          <span className="discover-active-label">აქტიური:</span>
          {q && (
            <button
              type="button"
              className="discover-active-chip"
              onClick={() => {
                setSearch('');
                patchParams({ q: '' }, true);
              }}
            >
              <span>სახელი: „{q}“</span>
              <span aria-hidden="true">×</span>
            </button>
          )}
          {city && (
            <button
              type="button"
              className="discover-active-chip"
              onClick={() => patchParams({ city: '', cityLabel: '' }, true)}
            >
              <span>ქალაქი: {cityLabel || 'არჩეული'}</span>
              <span aria-hidden="true">×</span>
            </button>
          )}
          {shared && (
            <button
              type="button"
              className="discover-active-chip"
              onClick={() => patchParams({ shared: '' }, true)}
            >
              <span>საერთო ინტერესებით</span>
              <span aria-hidden="true">×</span>
            </button>
          )}
          {interestId && (
            <button
              type="button"
              className="discover-active-chip"
              onClick={() => patchParams({ interest: '' }, true)}
            >
              <span>ინტერესი: {selectedInterest?.name || 'არჩეული'}</span>
              <span aria-hidden="true">×</span>
            </button>
          )}
          <button type="button" className="discover-clear-all-link" onClick={clearAllFilters}>
            ყველას გასუფთავება
          </button>
        </div>
      )}

      <main className="discover-stage" aria-label="ადამიანების აღმოჩენა">
        {isInitialLoading ? (
          <div className="discover-skeleton-grid" role="status" aria-label="ადამიანები იტვირთება">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="discover-skeleton-card">
                <Skeleton className="discover-skeleton-media" width="100%" height="auto" borderRadius="0px" />
                <div className="discover-skeleton-lines">
                  <Skeleton width="65%" height="1.35rem" />
                  <Skeleton width="45%" height="0.95rem" />
                  <Skeleton width="100%" height="3.5rem" borderRadius="10px" />
                  <Skeleton width="100%" height="2.65rem" borderRadius="12px" />
                </div>
              </div>
            ))}
          </div>
        ) : page.isError && !page.data ? (
          <div className="discover-state-card" role="alert">
            <h2>პროფილები ვერ ჩაიტვირთა</h2>
            <p>შეამოწმე ინტერნეტთან კავშირი და სცადე ხელახლა.</p>
            <div className="discover-state-actions">
              <button
                type="button"
                className="discover-btn-primary"
                onClick={() => void page.refetch()}
              >
                ხელახლა ცდა
              </button>
            </div>
          </div>
        ) : mode === 'list' ? (
          <DiscoverListView
            people={people}
            hasActiveFilters={hasAnyFilter}
            hasNextPage={Boolean(page.hasNextPage)}
            isFetching={page.isFetching}
            buildProfileLink={buildProfileLink}
            onOpenCard={(personId) => {
              scrolledToIdRef.current = '';
              patchParams({ view: '', person: personId, end: '' });
            }}
            onLoadMore={() => void page.fetchNextPage()}
            onClearFilters={clearAllFilters}
            onRetryEmpty={() => void page.refetch()}
          />
        ) : people.length === 0 ? (
          <div className="discover-state-card" role="status">
            <h2>{hasAnyFilter ? 'ამ ფილტრებით ადამიანები ვერ მოიძებნა' : 'ჯერ ვერავინ მოიძებნა'}</h2>
            <p>
              {hasAnyFilter
                ? 'შეცვალე ძებნის სიტყვა ან გაასუფთავე ფილტრები მეტი ადამიანის სანახავად.'
                : 'ახალი ადამიანები გამოჩნდება, როგორც კი პროფილები გააქტიურდება.'}
            </p>
            <div className="discover-state-actions">
              {hasAnyFilter ? (
                <button type="button" className="discover-btn-primary" onClick={clearAllFilters}>
                  ფილტრების გასუფთავება
                </button>
              ) : (
                <button
                  type="button"
                  className="discover-btn-secondary"
                  onClick={() => void page.refetch()}
                >
                  თავიდან ცდა
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="discover-grid-wrap">
            <div className="discover-grid">
              {people.map((person) => (
                <DiscoverGridCard
                  key={person.id}
                  person={person}
                  profileLink={buildProfileLink(person.id)}
                  isHighlighted={person.id === activeId}
                />
              ))}
            </div>

            {page.hasNextPage && (
              <div className="discover-pagination-row">
                <button
                  type="button"
                  className="discover-btn-secondary"
                  disabled={page.isFetching}
                  onClick={() => void page.fetchNextPage()}
                >
                  {page.isFetching ? 'იტვირთება…' : 'მეტის ნახვა'}
                </button>
              </div>
            )}
          </div>
        )}

        {page.isFetchNextPageError && (
          <div className="discover-pagination-error" role="alert">
            <span>შემდეგი გვერდი ვერ ჩაიტვირთა.</span>
            <button
              type="button"
              className="discover-btn-secondary"
              onClick={() => void page.fetchNextPage()}
            >
              ხელახლა ცდა
            </button>
          </div>
        )}
      </main>
    </div>
  );
};
