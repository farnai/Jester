import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DailyGuidanceItem } from '../../core/api/types';
import { guidanceItems } from './homeModel';

interface HomeDoDontProps {
  doItems?: string[] | string;
  dontItems?: string[] | string;
  doDetailItems?: DailyGuidanceItem[];
  dontDetailItems?: DailyGuidanceItem[];
  isLoading: boolean;
  isError: boolean;
}

type ModalSelection = {
  kind: 'all' | 'do' | 'dont';
  index?: number;
} | null;

export function HomeDoDont({
  doItems,
  dontItems,
  doDetailItems,
  dontDetailItems,
  isLoading,
  isError,
}: HomeDoDontProps) {
  const [modalSelection, setModalSelection] = useState<ModalSelection>(null);

  useEffect(() => {
    if (!modalSelection) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalSelection(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalSelection]);

  const dos = guidanceItems(doItems);
  const donts = guidanceItems(dontItems);

  if (isLoading) {
    return (
      <section className="home-compass-section" aria-label="იხეირე და არ მიჰქარო">
        <div className="home-section-header">
          <div className="home-skeleton-line title" />
          <div className="home-skeleton-line short" />
        </div>
        <div className="home-dodont-grid">
          <div className="home-dodont-block home-do-card">
            <div className="home-skeleton-line title" />
            <div className="home-skeleton-line body" />
          </div>
          <div className="home-dodont-block home-dont-card">
            <div className="home-skeleton-line title" />
            <div className="home-skeleton-line body" />
          </div>
        </div>
      </section>
    );
  }

  if (isError || (dos.length === 0 && donts.length === 0)) {
    return null;
  }

  const normalizedDos: DailyGuidanceItem[] =
    doDetailItems && doDetailItems.length > 0
      ? doDetailItems.slice(0, 3)
      : (dos.length > 0 ? dos.slice(0, 3) : ['პირველი ნაბიჯი', 'მყარი პოზიცია', 'მზერის გასწორება']).map((label) => ({
          label,
          detail: '',
        }));

  const normalizedDonts: DailyGuidanceItem[] =
    dontDetailItems && dontDetailItems.length > 0
      ? dontDetailItems.slice(0, 3)
      : (donts.length > 0 ? donts.slice(0, 3) : ['სხვების გადათელვა', 'ზღვარს გადასვლა', 'პოზიორობა']).map((label) => ({
          label,
          detail: '',
        }));

  const hasAnyDetail =
    normalizedDos.some((x) => Boolean(x.detail)) || normalizedDonts.some((x) => Boolean(x.detail));

  const renderModal = () => {
    if (!modalSelection) return null;

    const isFocusedSingle =
      (modalSelection.kind === 'do' || modalSelection.kind === 'dont') &&
      typeof modalSelection.index === 'number';
    const focusedItem = isFocusedSingle
      ? modalSelection.kind === 'do'
        ? normalizedDos[modalSelection.index!]
        : normalizedDonts[modalSelection.index!]
      : null;

    return createPortal(
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dodont-detail-modal-title"
        className="home-dodont-modal-backdrop"
        onClick={() => setModalSelection(null)}
      >
        <div className="home-dodont-modal-panel" onClick={(e) => e.stopPropagation()}>
          <div className="home-dodont-modal-header">
            <div>
              <h3 id="dodont-detail-modal-title" className="home-dodont-modal-title">
                {focusedItem ? focusedItem.label : 'დღის რეკომენდაციები — დეტალურად'}
              </h3>
              <p className="home-dodont-modal-subtitle">
                {focusedItem
                  ? modalSelection.kind === 'do'
                    ? '✦ იხეირე — რატომ გამოგადგება ეს დღეს'
                    : '✕ არ მიჰქარო — რა ხაფანგში გაებმები, თუ ამას აჰყვები'
                  : 'დღის მთავარი მუხტი და ფარული მახეები'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalSelection(null)}
              aria-label="დახურვა"
              className="home-dodont-modal-close"
            >
              ✕
            </button>
          </div>

          {focusedItem ? (
            <div className="home-dodont-modal-single">
              <div className={`home-dodont-modal-callout ${modalSelection.kind === 'do' ? 'is-do' : 'is-dont'}`}>
                {focusedItem.detail || 'დამატებითი განმარტება დღეს ზოგადი ფონით განისაზღვრება.'}
              </div>

              <div className="home-dodont-modal-actions">
                <button
                  type="button"
                  onClick={() => setModalSelection({ kind: 'all' })}
                  className="home-dodont-view-all-btn"
                >
                  ყველა პუნქტის ნახვა →
                </button>
                <button
                  type="button"
                  onClick={() => setModalSelection(null)}
                  className="home-editorial-btn-outline"
                >
                  გასაგებია
                </button>
              </div>
            </div>
          ) : (
            <div className="home-dodont-modal-all">
              <div>
                <h4 className="home-dodont-modal-group-title is-do">
                  <span aria-hidden="true">✓</span> იხეირე
                </h4>
                <div className="home-dodont-modal-items">
                  {normalizedDos.map((item, idx) => (
                    <div key={`modal-do-${idx}`} className="home-dodont-modal-card is-do">
                      <div className="home-dodont-modal-card-label">✦ {item.label}</div>
                      {item.detail && <p className="home-dodont-modal-card-detail">{item.detail}</p>}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="home-dodont-modal-group-title is-dont">
                  <span aria-hidden="true">✕</span> არ მიჰქარო
                </h4>
                <div className="home-dodont-modal-items">
                  {normalizedDonts.map((item, idx) => (
                    <div key={`modal-dont-${idx}`} className="home-dodont-modal-card is-dont">
                      <div className="home-dodont-modal-card-label">✕ {item.label}</div>
                      {item.detail && <p className="home-dodont-modal-card-detail">{item.detail}</p>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>,
      document.body
    );
  };

  return (
    <section id="home-compass-section" className="home-compass-section" aria-labelledby="home-dodont-heading">
      <div className="home-compass-header">
        <div>
          <h2 id="home-dodont-heading" className="home-section-title">
            დღის კომპასი
          </h2>
          <p className="home-section-subtitle">
            იხეირე და არ მიჰქარო — რას მიჰყვე დღეს და სად არ აჰყვე პროვოკაციას
          </p>
        </div>
        {hasAnyDetail && (
          <button
            type="button"
            onClick={() => setModalSelection({ kind: 'all' })}
            className="home-editorial-link"
          >
            ყველა დეტალურად →
          </button>
        )}
      </div>

      <div className="home-compass-grid">
        {/* DO Column (Unboxed Editorial Rules) */}
        <div className="home-compass-col is-do">
          <div className="home-compass-col-head">
            <span className="home-compass-mark is-do" aria-hidden="true">✓</span>
            <h3 className="home-do-title">იხეირე</h3>
          </div>
          <ul className="home-compass-list">
            {normalizedDos.map((item, idx) => (
              <li key={`do-${idx}`} className="home-compass-item">
                <button
                  type="button"
                  onClick={() => setModalSelection({ kind: 'do', index: idx })}
                  title="დააჭირე დეტალური განმარტებისთვის"
                  className="home-compass-row-btn"
                >
                  <span className="home-compass-num is-do">{String(idx + 1).padStart(2, '0')}</span>
                  <span className="home-compass-row-copy">
                    <span className="home-item-text">{item.label}</span>
                    {item.detail && <span className="home-item-full">{item.detail}</span>}
                  </span>
                  {hasAnyDetail && (
                    <span className="home-dodont-chevron" aria-hidden="true">›</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* DON'T Column (Unboxed Editorial Rules) */}
        <div className="home-compass-col is-dont">
          <div className="home-compass-col-head">
            <span className="home-compass-mark is-dont" aria-hidden="true">✕</span>
            <h3 className="home-dont-title">არ მიჰქარო</h3>
          </div>
          <ul className="home-compass-list">
            {normalizedDonts.map((item, idx) => (
              <li key={`dont-${idx}`} className="home-compass-item">
                <button
                  type="button"
                  onClick={() => setModalSelection({ kind: 'dont', index: idx })}
                  title="დააჭირე დეტალური განმარტებისთვის"
                  className="home-compass-row-btn"
                >
                  <span className="home-compass-num is-dont">{String(idx + 1).padStart(2, '0')}</span>
                  <span className="home-compass-row-copy">
                    <span className="home-item-text">{item.label}</span>
                    {item.detail && <span className="home-item-full">{item.detail}</span>}
                  </span>
                  {hasAnyDetail && (
                    <span className="home-dodont-chevron" aria-hidden="true">›</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {renderModal()}
    </section>
  );
}
