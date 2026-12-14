import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { DiscoveryDeckPerson } from '../../core/api/types';
import { Avatar } from '../../shared/ui/Avatar';
import { ProfileImage } from '../../shared/ui/ProfileImage';
import { formatZodiacSign } from '../../shared/utils/profileFormatting';
import { pickTopCompatibilityDimensions } from '../compatibility/dimensionPresentation';
import { ConnectionActions } from '../people/ConnectionActions';

interface DiscoverGridCardProps {
  person: DiscoveryDeckPerson;
  profileLink: string;
  isHighlighted?: boolean;
}

function getToneIndex(id: string): number {
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) {
    sum += id.charCodeAt(i);
  }
  return sum % 4;
}

export function DiscoverGridCard({
  person,
  profileLink,
  isHighlighted = false,
}: DiscoverGridCardProps) {
  const [photoIndex, setPhotoIndex] = useState(0);
  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({});

  const validPhotos = person.photos.filter((photo) => !failedPhotoIds[photo.id]);
  const hasPhoto = validPhotos.length > 0;
  const clampedIndex = hasPhoto ? Math.min(photoIndex, validPhotos.length - 1) : 0;
  const activePhoto = hasPhoto ? validPhotos[clampedIndex] : undefined;

  const markPhotoFailed = (photoId: string) => {
    setFailedPhotoIds((prev) => (prev[photoId] ? prev : { ...prev, [photoId]: true }));
  };

  const switchPhoto = (direction: number) => {
    if (validPhotos.length <= 1) return;
    setPhotoIndex((prev) => (prev + direction + validPhotos.length) % validPhotos.length);
  };

  const sortedInterests = [...person.interests].sort(
    (a, b) =>
      Number(person.common_interest_ids.includes(b.id)) -
      Number(person.common_interest_ids.includes(a.id))
  );
  const visibleInterests = sortedInterests.slice(0, 3);
  const extraInterestCount = Math.max(0, sortedInterests.length - visibleInterests.length);

  const commonCount = person.common_interest_ids.length;
  const metaItems = [
    person.age ? `${person.age} წ.` : null,
    person.occupation,
    person.city,
  ].filter(Boolean);

  const isSparse = !person.bio?.trim() && visibleInterests.length === 0;
  const sunLabel = formatZodiacSign(person.astrology?.sun_sign);
  const topDimensions = pickTopCompatibilityDimensions(person.compatibility_dimensions, 2);

  return (
    <article
      className={`discover-grid-card${isHighlighted ? ' is-highlighted' : ''}`}
      data-person-id={person.id}
    >
      <div
        className={`discover-grid-media${hasPhoto ? ' has-photo' : ` is-no-photo tone-${getToneIndex(person.id)}`}`}
      >
        <Link to={profileLink} className="discover-grid-media-link" aria-label={`${person.display_name} — პროფილის ნახვა`}>
          {hasPhoto && activePhoto ? (
            <ProfileImage
              key={activePhoto.id}
              mediaSize="card"
              draggable={false}
              className="discover-grid-photo"
              src={activePhoto.url}
              alt={`${person.display_name} — ფოტო ${clampedIndex + 1}`}
              onError={() => markPhotoFailed(activePhoto.id)}
            />
          ) : (
            <div className="discover-grid-monogram">
              <div className="discover-monogram-orbit" aria-hidden="true" />
              <Avatar src={person.avatar_url} name={person.display_name} size="xl" />
              {sunLabel && <span className="discover-monogram-zodiac">{sunLabel}</span>}
            </div>
          )}
        </Link>

        {(person.same_city || commonCount > 0 || typeof person.compatibility_score === 'number') && (
          <div className="discover-grid-media-badges">
            {typeof person.compatibility_score === 'number' && (
              <span className="discover-grid-pill is-compat">
                ✦ {person.compatibility_score}/100
              </span>
            )}
            {commonCount > 0 && (
              <span className="discover-grid-pill is-shared">✓ {commonCount} საერთო</span>
            )}
            {person.same_city && (
              <span className="discover-grid-pill is-city">შენს ქალაქში</span>
            )}
          </div>
        )}

        {hasPhoto && validPhotos.length > 1 && (
          <>
            <div className="discover-media-progress" aria-hidden="true">
              {validPhotos.map((photo, index) => (
                <span key={photo.id} className={index === clampedIndex ? 'is-active' : ''} />
              ))}
            </div>
            <div className="discover-grid-photo-nav">
              <button
                type="button"
                aria-label="წინა ფოტო"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  switchPhoto(-1);
                }}
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="შემდეგი ფოტო"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  switchPhoto(1);
                }}
              >
                ›
              </button>
            </div>
          </>
        )}
      </div>

      <div className="discover-grid-body">
        <header className="discover-grid-identity">
          <h2>
            <Link to={profileLink} className="discover-name-link">
              {person.display_name}
            </Link>
          </h2>
          {metaItems.length > 0 && (
            <p className="discover-grid-meta">{metaItems.join(' · ')}</p>
          )}
        </header>

        {person.bio && <p className="discover-grid-bio">{person.bio}</p>}

        {visibleInterests.length > 0 && (
          <div className="discover-interest-tags" aria-label="ინტერესები">
            {visibleInterests.map((interest) => {
              const isShared = person.common_interest_ids.includes(interest.id);
              return (
                <span key={interest.id} className={isShared ? 'is-shared' : ''}>
                  {isShared ? '✓ ' : ''}
                  {interest.name}
                </span>
              );
            })}
            {extraInterestCount > 0 && (
              <span className="is-more">+{extraInterestCount}</span>
            )}
          </div>
        )}

        {(person.friendship_tag || topDimensions.length > 0) && (
          <div className="discover-compat-preview">
            {person.friendship_tag && (
              <span className="discover-friendship-tag">მეგობრობა · {person.friendship_tag}</span>
            )}
            {topDimensions.length > 0 && (
              <div className="discover-dim-chips">
                {topDimensions.map((dim) => (
                  <span key={dim.key} className="discover-dim-chip">
                    {dim.shortLabel} <strong>{dim.score}/100</strong>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {isSparse && (
          <p className="discover-grid-sparse">პროფილის დეტალები ჯერ შევსებული არ არის.</p>
        )}
      </div>

      <footer className="discover-grid-footer">
        <Link to={profileLink} className="discover-btn-secondary">
          პროფილი
        </Link>
        <ConnectionActions
          key={person.id}
          target={person.id}
          name={person.display_name}
          compact
        />
      </footer>
    </article>
  );
}
