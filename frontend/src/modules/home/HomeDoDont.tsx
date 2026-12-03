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
      <section className="home-section home-dodont-section" aria-label="იხეირე და არ მიჰქარო">
        <div className="home-card home-dodont-card">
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
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem',
          backgroundColor: 'rgba(15, 23, 42, 0.56)',
          backdropFilter: 'blur(4px)',
        }}
        onClick={() => setModalSelection(null)}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '580px',
            maxHeight: '85vh',
            overflowY: 'auto',
            backgroundColor: '#fffdf9',
            borderRadius: '18px',
            border: '1px solid rgba(15, 23, 42, 0.08)',
            boxShadow: '0 24px 60px rgba(15, 23, 42, 0.24)',
            padding: '1.35rem 1.4rem',
            color: '#1e293b',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '0.75rem',
              marginBottom: '1rem',
            }}
          >
            <div>
              <h3
                id="dodont-detail-modal-title"
                style={{ margin: 0, fontSize: '1.12rem', fontWeight: 700, color: '#0f172a' }}
              >
                {focusedItem ? focusedItem.label : 'იხეირე / არ მიჰქარო — დეტალურად'}
              </h3>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: '#64748b' }}>
                {focusedItem
                  ? modalSelection.kind === 'do'
                    ? '✦ იხეირე — რატომ მუშაობს ეს დღეს შენს სასარგებლოდ'
                    : '✕ არ მიჰქარო — რა მახეში გაებმები, თუ ამას აჰყვები'
                  : 'დღის რეალური მექანიკა და ფსიქოლოგიური რისკები'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalSelection(null)}
              aria-label="დახურვა"
              style={{
                border: '1px solid rgba(15, 23, 42, 0.12)',
                background: '#ffffff',
                color: '#334155',
                borderRadius: '999px',
                width: '32px',
                height: '32px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                fontSize: '0.95rem',
                flexShrink: 0,
              }}
            >
              ✕
            </button>
          </div>

          {focusedItem ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div
                style={{
                  padding: '1rem 1.05rem',
                  borderRadius: '14px',
                  backgroundColor: modalSelection.kind === 'do' ? '#f0fdf4' : '#fef2f2',
                  border:
                    modalSelection.kind === 'do'
                      ? '1px solid rgba(22, 163, 74, 0.22)'
                      : '1px solid rgba(220, 38, 38, 0.2)',
                  lineHeight: 1.65,
                  fontSize: '0.95rem',
                  color: '#1e293b',
                }}
              >
                {focusedItem.detail}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => setModalSelection({ kind: 'all' })}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#c2410c',
                    fontWeight: 600,
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                    padding: '0.25rem 0',
                  }}
                >
                  ყველა 6 პუნქტის ნახვა →
                </button>
                <button
                  type="button"
                  onClick={() => setModalSelection(null)}
                  className="home-btn home-btn-outline"
                  style={{ padding: '0.45rem 0.95rem', fontSize: '0.85rem' }}
                >
                  გასაგებია
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              <div>
                <h4
                  style={{
                    margin: '0 0 0.55rem',
                    fontSize: '0.92rem',
                    fontWeight: 700,
                    color: '#15803d',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  <span>✓</span> იხეირე
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {normalizedDos.map((item, idx) => (
                    <div
                      key={`modal-do-${idx}`}
                      style={{
                        padding: '0.8rem 0.95rem',
                        borderRadius: '12px',
                        backgroundColor: '#f0fdf4',
                        border: '1px solid rgba(22, 163, 74, 0.18)',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#14532d', marginBottom: '0.3rem' }}>
                        ✦ {item.label}
                      </div>
                      {item.detail && (
                        <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.58, color: '#334155' }}>
                          {item.detail}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4
                  style={{
                    margin: '0 0 0.55rem',
                    fontSize: '0.92rem',
                    fontWeight: 700,
                    color: '#b91c1c',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  <span>✕</span> არ მიჰქარო
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {normalizedDonts.map((item, idx) => (
                    <div
                      key={`modal-dont-${idx}`}
                      style={{
                        padding: '0.8rem 0.95rem',
                        borderRadius: '12px',
                        backgroundColor: '#fef2f2',
                        border: '1px solid rgba(220, 38, 38, 0.16)',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#7f1d1d', marginBottom: '0.3rem' }}>
                        ✕ {item.label}
                      </div>
                      {item.detail && (
                        <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.58, color: '#334155' }}>
                          {item.detail}
                        </p>
                      )}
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
    <section className="home-section home-dodont-section" aria-labelledby="home-dodont-heading">
      <div className="home-card home-dodont-card">
        <div className="home-section-header">
          <h2 id="home-dodont-heading" className="home-section-title">
            იხეირე / არ მიჰქარო
          </h2>
          <p className="home-section-subtitle">დღის მთავარი ფოკუსი და სარისკო მახეები</p>
        </div>

        <div className="home-dodont-grid">
          {/* DO Column */}
          <div className="home-dodont-block home-do-card">
            <div className="home-do-header">
              <span className="home-do-icon" aria-hidden="true">
                ✓
              </span>
              <h3 className="home-do-title">იხეირე</h3>
            </div>
            <ul className="home-dodont-list home-do-list">
              {normalizedDos.map((item, idx) => (
                <li key={`do-${idx}`} className="home-dodont-item home-do-item">
                  <button
                    type="button"
                    onClick={() => setModalSelection({ kind: 'do', index: idx })}
                    title="დააჭირე დეტალური განმარტებისთვის"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      textAlign: 'left',
                      cursor: 'pointer',
                      color: 'inherit',
                      font: 'inherit',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span className="home-item-bullet">✦</span>
                      <span className="home-item-text">{item.label}</span>
                    </span>
                    {hasAnyDetail && (
                      <span
                        aria-hidden="true"
                        style={{ fontSize: '0.82rem', opacity: 0.55, flexShrink: 0 }}
                      >
                        ⓘ
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* DON'T Column */}
          <div className="home-dodont-block home-dont-card">
            <div className="home-dont-header">
              <span className="home-dont-icon" aria-hidden="true">
                ✕
              </span>
              <h3 className="home-dont-title">არ მიჰქარო</h3>
            </div>
            <ul className="home-dodont-list home-dont-list">
              {normalizedDonts.map((item, idx) => (
                <li key={`dont-${idx}`} className="home-dodont-item home-dont-item">
                  <button
                    type="button"
                    onClick={() => setModalSelection({ kind: 'dont', index: idx })}
                    title="დააჭირე დეტალური განმარტებისთვის"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      textAlign: 'left',
                      cursor: 'pointer',
                      color: 'inherit',
                      font: 'inherit',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span className="home-item-bullet">✕</span>
                      <span className="home-item-text">{item.label}</span>
                    </span>
                    {hasAnyDetail && (
                      <span
                        aria-hidden="true"
                        style={{ fontSize: '0.82rem', opacity: 0.55, flexShrink: 0 }}
                      >
                        ⓘ
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom-left Info Trigger */}
        {hasAnyDetail && (
          <div style={{ marginTop: '0.9rem', display: 'flex', justifyContent: 'flex-start' }}>
            <button
              type="button"
              onClick={() => setModalSelection({ kind: 'all' })}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.38rem 0.78rem',
                borderRadius: '999px',
                border: '1px solid rgba(15, 23, 42, 0.14)',
                backgroundColor: 'rgba(255, 255, 255, 0.72)',
                color: '#475569',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <span aria-hidden="true">ⓘ</span>
              <span>დეტალურად</span>
            </button>
          </div>
        )}
      </div>

      {renderModal()}
    </section>
  );
}
