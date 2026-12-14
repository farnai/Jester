import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { DiscoveryDeckPerson } from '../../core/api/types';
import { Avatar } from '../../shared/ui/Avatar';
import { ProfileImage } from '../../shared/ui/ProfileImage';
import { ConnectionActions } from '../people/ConnectionActions';

interface DiscoverListViewProps {
  people: DiscoveryDeckPerson[];
  hasActiveFilters: boolean;
  hasNextPage: boolean;
  isFetching: boolean;
  buildProfileLink: (personId: string) => string;
  onOpenCard: (personId: string) => void;
  onLoadMore: () => void;
  onClearFilters: () => void;
  onRetryEmpty: () => void;
}

export function DiscoverListView({
  people,
  hasActiveFilters,
  hasNextPage,
  isFetching,
  buildProfileLink,
  onOpenCard,
  onLoadMore,
  onClearFilters,
  onRetryEmpty,
}: DiscoverListViewProps) {
  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({});

  if (!people.length) {
    return (
      <div className="discover-state-card" role="status">
        <h2>{hasActiveFilters ? 'ამ ფილტრებით ადამიანები ვერ მოიძებნა' : 'ჯერ ვერავინ მოიძებნა'}</h2>
        <p>
          {hasActiveFilters
            ? 'სცადე სხვა სახელი, მოხსენი ქალაქის შეზღუდვა ან გაასუფთავე აქტიური ფილტრები.'
            : 'ახალი პროფილები გამოჩნდება, როგორც კი ადამიანები დაემატებიან ან ფილტრი გაფართოვდება.'}
        </p>
        <div className="discover-state-actions">
          {hasActiveFilters ? (
            <button type="button" className="discover-btn-primary" onClick={onClearFilters}>
              ფილტრების გასუფთავება
            </button>
          ) : (
            <button type="button" className="discover-btn-secondary" onClick={onRetryEmpty}>
              თავიდან ცდა
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="discover-list-wrap">
      <div className="discover-list" role="list">
        {people.map((person) => {
          const primaryPhoto = person.photos.find((photo) => !failedPhotoIds[photo.id]);
          const commonCount = person.common_interest_ids.length;
          const sortedInterests = [...person.interests]
            .sort(
              (a, b) =>
                Number(person.common_interest_ids.includes(b.id)) -
                Number(person.common_interest_ids.includes(a.id))
            )
            .slice(0, 3);
          const metaParts = [
            person.age ? `${person.age} წ.` : null,
            person.occupation,
            person.city,
          ].filter(Boolean);
          const summaryText = person.bio?.trim() || null;

          return (
            <article key={person.id} className="discover-list-item" role="listitem">
              <div className="discover-list-main">
                <Link to={buildProfileLink(person.id)} className="discover-list-thumb-link" aria-hidden="true" tabIndex={-1}>
                  {primaryPhoto ? (
                    <ProfileImage
                      mediaSize="card"
                      className="discover-list-thumb"
                      src={primaryPhoto.url}
                      alt=""
                      onError={() =>
                        setFailedPhotoIds((prev) =>
                          prev[primaryPhoto.id] ? prev : { ...prev, [primaryPhoto.id]: true }
                        )
                      }
                    />
                  ) : (
                    <Avatar src={person.avatar_url} name={person.display_name} size="lg" />
                  )}
                </Link>

                <div className="discover-list-body">
                  <div className="discover-list-header">
                    <h2 className="discover-list-name">
                      <Link to={buildProfileLink(person.id)}>{person.display_name}</Link>
                    </h2>
                    {typeof person.compatibility_score === 'number' && (
                      <span className="discover-badge-compat">✦ {person.compatibility_score}/100</span>
                    )}
                    {person.friendship_tag && (
                      <span className="discover-friendship-tag">მეგობრობა · {person.friendship_tag}</span>
                    )}
                    {person.same_city && <span className="discover-badge-city">შენს ქალაქში</span>}
                    {commonCount > 0 && <span className="discover-badge-shared">{commonCount} საერთო</span>}
                  </div>

                  {metaParts.length > 0 && (
                    <p className="discover-list-meta">{metaParts.join(' · ')}</p>
                  )}

                  {summaryText && <p className="discover-list-summary">{summaryText}</p>}

                  {sortedInterests.length > 0 && (
                    <div className="discover-interest-tags">
                      {sortedInterests.map((interest) => {
                        const isShared = person.common_interest_ids.includes(interest.id);
                        return (
                          <span key={interest.id} className={isShared ? 'is-shared' : ''}>
                            {isShared ? '✓ ' : ''}
                            {interest.name}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="discover-list-actions">
                <button
                  type="button"
                  className="discover-btn-secondary"
                  onClick={() => onOpenCard(person.id)}
                >
                  ბარათი
                </button>
                <Link to={buildProfileLink(person.id)} className="discover-btn-secondary">
                  პროფილი
                </Link>
                <ConnectionActions target={person.id} name={person.display_name} compact />
              </div>
            </article>
          );
        })}
      </div>

      {hasNextPage && (
        <div className="discover-pagination-row">
          <button
            type="button"
            className="discover-btn-secondary"
            disabled={isFetching}
            onClick={onLoadMore}
          >
            {isFetching ? 'იტვირთება…' : 'მეტის ნახვა'}
          </button>
        </div>
      )}
    </div>
  );
}
