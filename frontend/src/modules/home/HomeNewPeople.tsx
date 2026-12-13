import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { ConnectionResponse, DiscoveryDeckPerson } from '../../core/api/types';
import { formatShortName, formatZodiacSign } from '../../shared/utils/profileFormatting';
import { ProfileImage } from '../../shared/ui/ProfileImage';
import { ConnectionActions } from '../people/ConnectionActions';
import { personObservation, verifiedSharedInterest, visibleHomePeople } from './homeModel';

interface HomeNewPeopleProps {
  people: DiscoveryDeckPerson[];
  connections?: ConnectionResponse[];
  viewerId?: string;
  hasHeroPerson?: boolean;
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

function HomePersonCardItem({ person }: { person: DiscoveryDeckPerson }) {
  const [imgError, setImgError] = useState(false);
  const photoUrl = person.photos?.[0]?.url || person.avatar_url;
  const shortName = formatShortName(person.display_name);
  const initial = shortName.charAt(0).toUpperCase() || 'J';
  const ageDisplay = person.age != null ? `${person.age}` : null;
  const rawCity = person.city_name || person.city || null;
  const cityDisplay = rawCity ? rawCity.split(',')[0].trim() : null;
  const zodiacDisplay = formatZodiacSign(person.astrology?.sun_sign);
  const sharedInterest = verifiedSharedInterest(person);
  const interestTags = (person.interests || []).slice(0, 2);
  const observation = personObservation(person);

  const realScore =
    typeof person.compatibility_score === 'number' && Number.isFinite(person.compatibility_score)
      ? Math.round(person.compatibility_score)
      : null;

  return (
    <article className="home-person-card" role="listitem">
      <Link to={`/people/${person.id}?returnTo=/`} className="home-person-media-link">
        <div className="home-person-photo-wrap">
          {photoUrl && !imgError ? (
            <ProfileImage
              src={photoUrl}
              alt={shortName}
              className="home-person-photo"
              mediaSize="card"
              loading="eager"
              onError={() => setImgError(true)}
            />
          ) : (
            <div className="home-person-photo-fallback" aria-hidden="true">
              <div className="home-person-fallback-outer" />
              <div className="home-person-fallback-orbit" />
              <div className="home-person-fallback-ring">
                <span className="home-person-initial">{initial}</span>
              </div>
              {zodiacDisplay && <span className="home-person-fallback-sign">{zodiacDisplay}</span>}
            </div>
          )}

          {realScore !== null ? (
            <div className="home-person-photo-overlay">
              <span className="home-person-score-tag">✦ {realScore}%</span>
            </div>
          ) : sharedInterest ? (
            <div className="home-person-photo-overlay">
              <span className="home-person-shared-tag">საერთო: {sharedInterest.name}</span>
            </div>
          ) : null}
        </div>
      </Link>

      <div className="home-person-body">
        <div className="home-person-head-row">
          <div className="home-person-name-block">
            <Link to={`/people/${person.id}?returnTo=/`} className="home-person-name-link">
              <h3 className="home-person-name">
                {shortName}
                {ageDisplay ? `, ${ageDisplay}` : ''}
              </h3>
            </Link>
            <div className="home-person-meta">
              {cityDisplay && <span>{cityDisplay}</span>}
              {zodiacDisplay && <span>{cityDisplay ? `· ${zodiacDisplay}` : zodiacDisplay}</span>}
            </div>
          </div>
        </div>

        {observation && <p className="home-person-hook">„{observation}“</p>}

        {interestTags.length > 0 && (
          <div className="home-person-interests">
            {interestTags.map((interest) => (
              <span key={interest.id} className="home-person-interest-tag">
                {interest.name}
              </span>
            ))}
          </div>
        )}

        <div className="home-person-actions">
          <ConnectionActions target={person.id} name={shortName} compact />
          <Link to={`/people/${person.id}?returnTo=/`} className="home-person-profile-cta">
            პროფილი →
          </Link>
        </div>
      </div>
    </article>
  );
}

export function HomeNewPeople({
  people,
  connections = [],
  viewerId = '',
  hasHeroPerson = false,
  isLoading,
  isError,
  onRetry,
}: HomeNewPeopleProps) {
  const [pageIdx, setPageIdx] = useState(0);
  const filteredPeople = visibleHomePeople(people, connections, viewerId);

  const pageSize = 3;
  const totalPages = Math.max(1, Math.ceil(filteredPeople.length / pageSize));
  const safePageIdx = Math.min(pageIdx, totalPages - 1);
  const desktopSlice = filteredPeople.slice(safePageIdx * pageSize, safePageIdx * pageSize + pageSize);

  if (isLoading) {
    return (
      <section className="home-section home-people-section" aria-label="ახალი ადამიანები">
        <div className="home-people-grid-skeleton">
          {[1, 2, 3].map((i) => (
            <div key={i} className="home-person-card home-skeleton-person">
              <div className="home-skeleton-avatar" />
              <div className="home-skeleton-line title" />
              <div className="home-skeleton-line short" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (isError) {
    return (
      <section className="home-section home-people-section" aria-label="ახალი ადამიანები">
        <div className="home-error-card" role="alert">
          <h2 className="home-error-title">ადამიანების სია ვერ ჩაიტვირთა</h2>
          <p className="home-error-desc">სერვერთან კავშირი შეფერხდა. სცადე ხელახლა რამდენიმე წამში.</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="home-editorial-btn-outline">
              ხელახლა ცდა
            </button>
          )}
        </div>
      </section>
    );
  }

  // Hero already renders the dedicated empty state (when 0 eligible) or the single eligible candidate (when 1 eligible).
  if (filteredPeople.length === 0) {
    if (hasHeroPerson) {
      return (
        <section className="home-section home-people-section" aria-labelledby="home-people-heading">
          <div className="home-people-single-footer">
            <div>
              <h2 id="home-people-heading" className="home-section-title">
                მეტი ადამიანი აღმოჩენაში
              </h2>
              <p className="home-section-subtitle">
                დაათვალიერე ყველა პროფილი ან შეცვალე ძიების ფილტრები.
              </p>
            </div>
            <Link to="/discover" className="home-editorial-btn-outline">
              აღმოჩენაზე გადასვლა →
            </Link>
          </div>
        </section>
      );
    }
    return null;
  }

  return (
    <section className="home-section home-people-section" aria-labelledby="home-people-heading">
      <div className="home-people-showcase">
        <div className="home-people-lead-col">
          <span className="home-people-eyebrow">სხვა მონაწილეები · მხოლოდ 18+</span>
          <h2 id="home-people-heading" className="home-people-display-title">
            <span className="home-hero-headline-ink">ადამიანები,</span>
            <br />
            <span className="home-hero-headline-vermilion">ვისაც გაიცნობ</span>
          </h2>

          {totalPages > 1 && (
            <div className="home-people-pagination" aria-label="ახალი ადამიანების გვერდები">
              <button
                type="button"
                className="home-people-page-arrow"
                onClick={() => setPageIdx((prev) => (prev - 1 + totalPages) % totalPages)}
                aria-label="წინა ადამიანები"
              >
                ‹
              </button>
              <div className="home-people-dots">
                {Array.from({ length: totalPages }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`home-people-dot ${safePageIdx === idx ? 'is-active' : ''}`}
                    onClick={() => setPageIdx(idx)}
                    aria-label={`გვერდი ${idx + 1}`}
                    aria-pressed={safePageIdx === idx}
                  />
                ))}
              </div>
              <button
                type="button"
                className="home-people-page-arrow"
                onClick={() => setPageIdx((prev) => (prev + 1) % totalPages)}
                aria-label="შემდეგი ადამიანები"
              >
                ›
              </button>
            </div>
          )}
        </div>

        <div className="home-people-desktop-grid" role="list">
          {desktopSlice.map((person) => (
            <HomePersonCardItem key={person.id} person={person} />
          ))}
        </div>

        <div className="home-people-mobile-track" role="list">
          {filteredPeople.map((person) => (
            <HomePersonCardItem key={`m-${person.id}`} person={person} />
          ))}
        </div>

        <div className="home-people-tail-col">
          <div className="home-people-tail-text">
            <span className="home-people-tail-kicker">საერთო ინტერესები · მეტი ადამიანი</span>
            <p className="home-people-tail-copy">
              ნახე სხვა პროფილები, შეამოწმე რეალური დინამიკა და დაიწყე საუბარი.
            </p>
          </div>
          <Link to="/discover" className="home-trio-arrow-btn" aria-label="ყველა ადამიანის ნახვა აღმოჩენაში">
            →
          </Link>
        </div>
      </div>
    </section>
  );
}
