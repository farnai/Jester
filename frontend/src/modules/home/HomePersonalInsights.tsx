import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import type { PersonalCatalogResponse, PersonalCatalogLayer } from '../../core/api/types';
import { ShareCardModal } from './ShareCardModal';

interface HomePersonalInsightsProps {
  catalog?: PersonalCatalogResponse | null;
  isLoading: boolean;
  isError: boolean;
  expandSignal?: number;
  onRetry?: () => void;
}

export function HomePersonalInsights({
  catalog,
  isLoading,
  isError,
  expandSignal = 0,
  onRetry,
}: HomePersonalInsightsProps) {
  const queryClient = useQueryClient();
  const [unlockingLayerId, setUnlockingLayerId] = useState<string | null>(null);
  const [layerUnlockErrors, setLayerUnlockErrors] = useState<Record<string, string>>({});
  const [isOuterExpanded, setIsOuterExpanded] = useState(false);

  const [sharingCard, setSharingCard] = useState<{
    layer: PersonalCatalogLayer;
    item: { id: string; label: string; text: string; sign_badge?: string };
  } | null>(null);

  const [openLayers, setOpenLayers] = useState<Record<string, boolean>>({
    layer_1_core_identity: true,
  });

  useEffect(() => {
    if (expandSignal > 0) {
      setIsOuterExpanded(true);
    }
  }, [expandSignal]);

  const toggleLayer = (layerId: string) => {
    setOpenLayers((prev) => ({
      ...prev,
      [layerId]: !prev[layerId],
    }));
  };

  const handleUnlockLayer = async (layerId: string) => {
    setUnlockingLayerId(layerId);
    setLayerUnlockErrors((prev) => ({ ...prev, [layerId]: '' }));
    try {
      await API.interpretations.unlockPersonalLayer(layerId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['personal-catalog'] }),
        queryClient.invalidateQueries({ queryKey: ['wallet-me'] }),
        queryClient.invalidateQueries({ queryKey: ['wallet-transactions'] }),
      ]);
    } catch (err: any) {
      console.error('Failed to unlock personal layer:', err);
      const msg = err?.message || 'შრის გახსნა ვერ მოხერხდა. გადაამოწმე ვარსკვლავების ბალანსი.';
      setLayerUnlockErrors((prev) => ({ ...prev, [layerId]: msg }));
    } finally {
      setUnlockingLayerId(null);
    }
  };

  if (isLoading) {
    return (
      <section id="home-self-layers" className="home-insights-column" aria-label="გაიცანი საკუთარი თავი">
        <div className="home-bento-card home-insights-spotlight">
          <div className="home-skeleton-line title" />
          <div className="home-skeleton-line body" />
          <div className="home-skeleton-line short" />
        </div>
      </section>
    );
  }

  if (isError) {
    return (
      <section id="home-self-layers" className="home-insights-column" aria-label="გაიცანი საკუთარი თავი">
        <div className="home-bento-card home-error-card">
          <h2 className="home-error-title">პირადი ანალიზი ვერ ჩაიტვირთა</h2>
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

  if (!catalog || !catalog.has_data || catalog.layers.length === 0) {
    return (
      <section id="home-self-layers" className="home-insights-column" aria-labelledby="home-insights-heading">
        <div className="home-bento-card home-journey-spotlight is-empty">
          <div className="home-journey-copy">
            <span className="home-card-kicker is-terracotta">თვითშემეცნების მოგზაურობა</span>
            <h2 id="home-insights-heading" className="home-journey-title">
              გაიცანი საკუთარი თავი
            </h2>
            <p className="home-journey-desc">
              შენი ნატალური რუკის 7 შრიანი ანალიზი მოითხოვს დაბადების თარიღსა და ადგილს.
            </p>
            <Link to="/me" className="home-editorial-btn-primary">
              მონაცემების შეყვანა →
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const hasExactTime = catalog.data_quality.has_exact_time;
  const totalLayers = catalog.layers.length;
  const unlockedCount = catalog.layers.filter((l) => !l.is_locked).length;

  const selectChapter = (layerId: string) => {
    if (isOuterExpanded && openLayers[layerId]) {
      setIsOuterExpanded(false);
      return;
    }
    setIsOuterExpanded(true);
    setOpenLayers({
      [layerId]: true,
    });
  };

  return (
    <section id="home-self-layers" className="home-self-section" aria-labelledby="home-insights-heading">
      <div className="home-self-header">
        <div>
          <span className="home-self-eyebrow">
            თვითშემეცნების რუკა ·{' '}
            {unlockedCount === totalLayers
              ? `${totalLayers}-ვე შრე გახსნილია`
              : `${unlockedCount} / ${totalLayers} შრე გახსნილია`}
          </span>
          <h2 id="home-insights-heading" className="home-section-title">
            გაიცანი საკუთარი თავი
          </h2>
          <p className="home-section-subtitle">
            სიმართლე ნიღბის გარეშე: ეგო, აზროვნება, სიყვარული, ჩრდილი და შენი პირადი სახელმძღვანელო 7 შრედ.
          </p>
        </div>

        <button
          type="button"
          id="home-insights-accordion-toggle"
          className="home-editorial-link"
          onClick={() => setIsOuterExpanded((prev) => !prev)}
          aria-expanded={isOuterExpanded}
          aria-controls="home-insights-body"
        >
          <span>{isOuterExpanded ? 'შრეების დახურვა ↑' : 'ყველა შრის ნახვა →'}</span>
        </button>
      </div>

      {/* Interactive 7-Chapter Architectural Index Strip */}
      <div className="home-chapters-grid" role="list" aria-label="თვითშემეცნების 7 შრე">
        {catalog.layers.map((layer) => {
          const isLayerActive = isOuterExpanded && !!openLayers[layer.layer_id];
          return (
            <button
              key={`chap-${layer.layer_id}`}
              type="button"
              role="listitem"
              onClick={() => selectChapter(layer.layer_id)}
              className={`home-chapter-card ${isLayerActive ? 'is-selected' : ''} ${layer.is_locked ? 'is-locked' : ''}`}
              aria-pressed={isLayerActive}
            >
              <div className="home-chapter-top">
                <span className="home-chapter-num">{String(layer.number).padStart(2, '0')}</span>
                <span className={`home-chapter-status ${layer.is_locked ? 'is-locked' : 'is-open'}`}>
                  {layer.is_locked ? `🔒 ${layer.star_cost ?? 5}✦` : 'ღიაა'}
                </span>
              </div>
              <strong className="home-chapter-title">{layer.title}</strong>
            </button>
          );
        })}
      </div>

      {/* Expandable Full 7-Layer Journey Drawer */}
      {isOuterExpanded && (
        <div
          id="home-insights-body"
          role="region"
          aria-labelledby="home-insights-accordion-toggle"
          className="home-insights-drawer"
        >
          {!hasExactTime && (
            <div className="home-banner home-time-notice" role="note">
              <span>
                ℹ დაბადების ზუსტი დრო უცნობია — ასცენდენტი და სახლები დამალულია. დანარჩენი პლანეტები ზუსტად არის გამოთვლილი.
              </span>
            </div>
          )}

          <div className="home-insights-accordion">
            {catalog.layers.map((layer) => {
              const isOpen = !!openLayers[layer.layer_id];
              const itemPanelId = `layer-panel-${layer.layer_id}`;
              const itemHeaderId = `layer-header-${layer.layer_id}`;

              return (
                <div
                  key={layer.layer_id}
                  className={`home-layer-card ${isOpen ? 'is-open' : ''}`}
                >
                  <button
                    type="button"
                    id={itemHeaderId}
                    className="home-layer-toggle"
                    onClick={() => toggleLayer(layer.layer_id)}
                    aria-expanded={isOpen}
                    aria-controls={itemPanelId}
                  >
                    <div className="home-layer-main-info">
                      <span className="home-layer-num">{layer.number}</span>
                      <div className="home-layer-titles">
                        <h3 className="home-layer-title">{layer.title}</h3>
                        <p className="home-layer-subtitle">{layer.subtitle}</p>
                      </div>
                    </div>

                    <div className="home-layer-meta">
                      {layer.is_locked && (
                        <span className="home-layer-lock-badge" title="დახურული შრე (5 ✦)">
                          🔒 {layer.star_cost ?? 5} ✦
                        </span>
                      )}
                      <span className={`home-chevron ${isOpen ? 'expanded' : ''}`} aria-hidden="true">
                        ▼
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div
                      id={itemPanelId}
                      role="region"
                      aria-labelledby={itemHeaderId}
                      className="home-layer-body"
                    >
                      <p className="home-layer-summary">{layer.summary}</p>

                      {layer.topics && layer.topics.length > 0 && (
                        <div className="home-topic-chips">
                          {layer.topics.map((t, idx) => (
                            <span key={idx} className="home-topic-chip">
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}

                      {layer.is_locked ? (
                        <div className="home-layer-locked-box">
                          <div className="home-layer-locked-icon" aria-hidden="true">🔒</div>
                          <div className="home-layer-locked-details">
                            <h4 className="home-layer-locked-heading">ეს შრე ჯერ დახურულია</h4>
                            <p className="home-layer-locked-text">
                              შიგნით {layer.items.length} ღრმა პორტრეტი გელოდება — ნიღბისა და შელამაზების გარეშე. გახსენი 5 ვარსკვლავით სამუდამოდ.
                            </p>
                          </div>
                          <button
                            type="button"
                            className="home-editorial-btn-primary home-layer-unlock-btn"
                            disabled={unlockingLayerId === layer.layer_id}
                            onClick={() => handleUnlockLayer(layer.layer_id)}
                          >
                            {unlockingLayerId === layer.layer_id
                              ? 'იხსნება…'
                              : `შრის გახსნა (${layer.star_cost ?? 5} ✦)`}
                          </button>
                          {layerUnlockErrors[layer.layer_id] && (
                            <p role="alert" className="home-unlock-error">
                              {layerUnlockErrors[layer.layer_id]}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="home-layer-items-grid">
                          {layer.items.map((item) => (
                            <div key={item.id} className="home-layer-item-card">
                              <div className="home-item-top">
                                <div className="home-item-label-group">
                                  <span className="home-item-label">{item.label}</span>
                                  {item.sign_badge && (
                                    <span className="home-item-badge">{item.sign_badge}</span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  className="home-card-share-btn"
                                  onClick={() =>
                                    setSharingCard({
                                      layer,
                                      item: {
                                        ...item,
                                        text: item.share_quote || item.text || '',
                                      },
                                    })
                                  }
                                  title="ბარათის გაზიარება"
                                  aria-label={`ბარათის გაზიარება: ${item.label}`}
                                >
                                  გაზიარება ↗
                                </button>
                              </div>
                              <div className="home-item-text-paragraphs">
                                {(item.text || '')
                                  .split(/\n\n+/)
                                  .filter(Boolean)
                                  .map((paragraph, pIdx) => (
                                    <p key={pIdx}>{paragraph}</p>
                                  ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Individual Card Sharing Modal */}
      <ShareCardModal
        isOpen={!!sharingCard}
        onClose={() => setSharingCard(null)}
        layer={sharingCard?.layer || null}
        item={sharingCard?.item || null}
      />
    </section>
  );
}
