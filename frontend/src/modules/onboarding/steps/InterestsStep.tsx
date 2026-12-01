import React, { useEffect, useState, useMemo, useRef } from "react";
import { API } from "../../../core/api/endpoints";
import { InterestItem } from "../../../core/api/types";
import { LoadingState } from "../../../shared/StatusState";
import "./interests.css";

export interface InterestsStepProps {
  selectedIds: string[];
  onNext: (selected: string[]) => void;
  onSkip?: () => void;
  onSkipAll?: () => void;
  onBack: () => void;
}

const CATEGORY_ICONS: Record<string, string> = {
  "music-stage": "🎧",
  "cinema-books-stories": "🎬",
  "art-creativity": "🎨",
  "food-city": "🍽️",
  "travel-nature": "🧭",
  "sports-movement": "🏃",
  "games-tech": "🎮",
  "knowledge-mind": "📖",
  "hobbies-lifestyle": "✨",
};

// 16 curated high-frequency interests across categories for instant discovery
const FEATURED_SLUGS = [
  "music",
  "cinema",
  "travel",
  "books",
  "coffee",
  "fitness",
  "photography",
  "gaming",
  "technology",
  "psychology",
  "art",
  "nature",
  "pets",
  "yoga-pilates",
  "home-cooking",
  "tv-series",
];

export const InterestsStep: React.FC<InterestsStepProps> = ({
  selectedIds,
  onNext,
  onSkip,
  onSkipAll,
  onBack,
}) => {
  const [interests, setInterests] = useState<InterestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set(selectedIds));
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Sync with external selectedIds
  useEffect(() => {
    setSelected(new Set(selectedIds));
  }, [selectedIds]);

  // Load catalog from API
  useEffect(() => {
    let isMounted = true;
    API.interests
      .list()
      .then((res) => {
        if (isMounted) {
          setInterests(res.items);
        }
      })
      .catch((err) => {
        console.error("Failed to load interests catalog:", err);
        if (isMounted) {
          setError("ინტერესების კატალოგის ჩატვირთვა ვერ მოხერხდა. გთხოვთ სცადოთ ხელახლა.");
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Distinct categories ordered as returned by API
  const categoryTabs = useMemo(() => {
    const map = new Map<string, { slug: string; name: string; icon: string; count: number }>();
    interests.forEach((item) => {
      const slug = item.category_slug || "other";
      if (!map.has(slug)) {
        map.set(slug, {
          slug,
          name: item.category_name_ka || item.category_name || "სხვა",
          icon: CATEGORY_ICONS[slug] || "✨",
          count: 0,
        });
      }
      map.get(slug)!.count += 1;
    });
    return Array.from(map.values());
  }, [interests]);

  // Direct toggle (max 7 rule)
  const toggleInterest = (id: string) => {
    setError(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        if (next.size >= 7) {
          setError("მაქსიმუმ 7 ინტერესის არჩევაა შესაძლებელი.");
          return prev;
        }
        next.add(id);
      }
      return next;
    });
  };

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const count = selected.size;
    if (count > 7) {
      setError("მაქსიმუმ 7 ინტერესის არჩევაა შესაძლებელი.");
      return;
    }

    onNext(Array.from(selected));
  };

  // Filtered interests by active category & search query
  const filteredInterests = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    return interests.filter((item) => {
      if (activeCategory !== "all" && item.category_slug !== activeCategory) {
        return false;
      }
      if (!q) return true;

      const candidates = [
        item.name,
        item.name_ka || "",
        item.name_en || "",
        ...(item.aliases || []),
        item.category_name || "",
        item.category_name_ka || "",
        item.category_name_en || "",
      ];

      return candidates.some((text) => text.toLowerCase().includes(q));
    });
  }, [interests, activeCategory, searchQuery]);

  // Top featured interests
  const featuredInterests = useMemo(() => {
    const slugMap = new Map<string, InterestItem>();
    interests.forEach((item) => slugMap.set(item.slug, item));

    const result: InterestItem[] = [];
    FEATURED_SLUGS.forEach((slug) => {
      const match = slugMap.get(slug);
      if (match) result.push(match);
    });

    if (result.length < 12) {
      interests.slice(0, 16).forEach((item) => {
        if (!result.some((r) => r.id === item.id)) {
          result.push(item);
        }
      });
    }

    return result.slice(0, 16);
  }, [interests]);

  // Selected item objects for quick-tray
  const selectedItems = useMemo(() => {
    return interests.filter((item) => selected.has(item.id));
  }, [interests, selected]);

  // Grouped by categories when "all" is active and no search query
  const groupedCategories = useMemo(() => {
    const map = new Map<string, { slug: string; name: string; icon: string; items: InterestItem[] }>();

    filteredInterests.forEach((item) => {
      const slug = item.category_slug || "other";
      if (!map.has(slug)) {
        map.set(slug, {
          slug,
          name: item.category_name_ka || item.category_name || "სხვა",
          icon: CATEGORY_ICONS[slug] || "✨",
          items: [],
        });
      }
      map.get(slug)!.items.push(item);
    });

    return Array.from(map.values());
  }, [filteredInterests]);

  if (loading) {
    return <LoadingState message="ინტერესების კატალოგი იტვირთება..." />;
  }

  const count = selected.size;
  const isMaxReached = count >= 7;

  return (
    <form onSubmit={handleContinue} className="interests-v3-root">
      {/* Minimalist Header (Tinder / Bumble style) */}
      <div className="interests-v3-header">
        <div className="interests-v3-header-top">
          <h2 className="interests-v3-title">რა გაინტერესებს?</h2>
          <div
            className={`interests-v3-counter-badge ${
              count === 0 ? "empty" : isMaxReached ? "maxed" : "active"
            }`}
            aria-live="polite"
          >
            {count} / 7
          </div>
        </div>
        <p className="interests-v3-subtitle">
          აირჩიე შენი საყვარელი თემები (მაქსიმუმ 7). შეგიძლია აირჩიო თუნდაც 1 ან 2, ან გამოტოვო.
        </p>
      </div>

      {/* Error Notice */}
      {error && (
        <div className="onboarding-v3-alert" role="alert">
          <span className="onboarding-v3-alert-icon">⚠️</span>
          <span>{error}</span>
        </div>
      )}

      {/* Search Input Bar */}
      <div className="interests-v3-search-bar">
        <svg
          className="interests-v3-search-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          ref={searchInputRef}
          type="search"
          aria-label="ინტერესების ძებნა"
          placeholder="მოძებნე ინტერესი (მაგ. მუსიკა, კინო, იოგა)..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="interests-v3-search-input"
        />
        {searchQuery && (
          <button
            type="button"
            aria-label="ძებნის გასუფთავება"
            onClick={() => {
              setSearchQuery("");
              searchInputRef.current?.focus();
            }}
            className="interests-v3-search-clear"
          >
            ✕
          </button>
        )}
      </div>

      {/* Horizontal Category Carousel Bar */}
      <nav className="interests-v3-category-bar" aria-label="კატეგორიების ფილტრი">
        <button
          type="button"
          onClick={() => setActiveCategory("all")}
          className={`interests-v3-cat-btn ${activeCategory === "all" ? "active" : ""}`}
          aria-pressed={activeCategory === "all"}
        >
          <span>✨ ყველა</span>
        </button>
        {categoryTabs.map((cat) => (
          <button
            key={cat.slug}
            type="button"
            onClick={() => setActiveCategory(cat.slug)}
            className={`interests-v3-cat-btn ${activeCategory === cat.slug ? "active" : ""}`}
            aria-pressed={activeCategory === cat.slug}
          >
            <span>{cat.icon}</span>
            <span>{cat.name}</span>
          </button>
        ))}
      </nav>

      {/* Selected Items Tray (Quick visibility when user has selected items) */}
      {selectedItems.length > 0 && !searchQuery && (
        <div className="interests-v3-selected-tray">
          <div className="interests-v3-selected-tray-header">
            <span>შერჩეული ინტერესები:</span>
            <span className="interests-v3-selected-tray-count">{selectedItems.length}/7</span>
          </div>
          <div className="interests-v3-pills-cloud">
            {selectedItems.map((item) => (
              <button
                key={`selected-${item.id}`}
                type="button"
                onClick={() => toggleInterest(item.id)}
                className="interests-v3-bubble selected"
                aria-pressed={true}
                title="დააჭირე წასაშლელად"
              >
                <span className="interests-v3-bubble-check" aria-hidden="true">✓</span>
                <span className="interests-v3-bubble-text">{item.name_ka || item.name}</span>
                <span className="interests-v3-bubble-remove" aria-hidden="true">✕</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Interests Content Area */}
      <div className="interests-v3-content-area">
        {filteredInterests.length === 0 ? (
          <div className="interests-v3-empty-state">
            <span className="interests-v3-empty-icon">🔍</span>
            <p>ინტერესი ვერ მოიძებნა: "{searchQuery}"</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setActiveCategory("all");
              }}
              className="interests-v3-btn-reset"
            >
              ყველა ინტერესის ჩვენება
            </button>
          </div>
        ) : activeCategory === "all" && !searchQuery ? (
          /* "All" view: Popular items first, then categorized sections */
          <div className="interests-v3-all-view">
            {/* Curated Popular Picks */}
            <div className="interests-v3-section">
              <div className="interests-v3-section-title">
                <span>🔥 პოპულარული არჩევანი</span>
              </div>
              <div className="interests-v3-pills-cloud">
                {featuredInterests.map((item) => {
                  const isSelected = selected.has(item.id);
                  const isBlocked = !isSelected && isMaxReached;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isBlocked}
                      onClick={() => toggleInterest(item.id)}
                      className={`interests-v3-bubble ${isSelected ? "selected" : ""} ${
                        isBlocked ? "disabled" : ""
                      }`}
                      aria-pressed={isSelected}
                    >
                      <span className="interests-v3-bubble-check" aria-hidden="true">
                        {isSelected ? "✓" : "+"}
                      </span>
                      <span className="interests-v3-bubble-text">
                        {item.name_ka || item.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* All Categories Sections */}
            {groupedCategories.map((group) => (
              <div key={group.slug} className="interests-v3-section">
                <div className="interests-v3-section-title">
                  <span>{group.icon}</span>
                  <span>{group.name}</span>
                </div>
                <div className="interests-v3-pills-cloud">
                  {group.items.map((item) => {
                    const isSelected = selected.has(item.id);
                    const isBlocked = !isSelected && isMaxReached;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={isBlocked}
                        onClick={() => toggleInterest(item.id)}
                        className={`interests-v3-bubble ${isSelected ? "selected" : ""} ${
                          isBlocked ? "disabled" : ""
                        }`}
                        aria-pressed={isSelected}
                      >
                        <span className="interests-v3-bubble-check" aria-hidden="true">
                          {isSelected ? "✓" : "+"}
                        </span>
                        <span className="interests-v3-bubble-text">
                          {item.name_ka || item.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Specific Category or Search Query View */
          <div className="interests-v3-pills-cloud">
            {filteredInterests.map((item) => {
              const isSelected = selected.has(item.id);
              const isBlocked = !isSelected && isMaxReached;

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isBlocked}
                  onClick={() => toggleInterest(item.id)}
                  className={`interests-v3-bubble ${isSelected ? "selected" : ""} ${
                    isBlocked ? "disabled" : ""
                  }`}
                  aria-pressed={isSelected}
                >
                  <span className="interests-v3-bubble-check" aria-hidden="true">
                    {isSelected ? "✓" : "+"}
                  </span>
                  <span className="interests-v3-bubble-text">
                    {item.name_ka || item.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="onboarding-v3-footer">
        <div className="onboarding-v3-footer-left">
          <button
            type="button"
            className="onboarding-v3-btn-back"
            onClick={onBack}
          >
            ← უკან
          </button>
        </div>

        <div className="onboarding-v3-footer-right">
          {(onSkipAll || onSkip) && (
            <button
              type="button"
              className="onboarding-v3-btn-exit-all"
              onClick={onSkipAll || onSkip}
              title="გადი აპლიკაციაში, პროფილს მოგვიანებით შეავსებ"
            >
              მოგვიანებით შევავსებ
            </button>
          )}

          <button
            type="submit"
            className="onboarding-v3-btn-next"
          >
            <span>შემდეგი</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    </form>
  );
};
