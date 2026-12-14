import React from "react";
import { Card } from "../../../shared/ui";
import { Dimensions } from "../../../core/api/types";
import { DIMENSION_LABELS, displayedDimensionScore } from "../dimensionPresentation";

interface DimensionCardsProps {
  dimensions?: Dimensions | null;
  frictionIndex?: number | null;
  balanceLabel?: string | null;
}

interface DimensionConfig {
  key: keyof Dimensions;
  title: string;
  icon: string;
  accentColor: string;
  barColor: string;
}

const DIMENSIONS_CONFIG: DimensionConfig[] = [
  {
    key: "emotional_harmony",
    title: DIMENSION_LABELS.emotional_harmony,
    icon: "🌊",
    accentColor: "var(--jester-brand-orange-800)",
    barColor: "var(--jester-brand-orange-500)",
  },
  {
    key: "communication",
    title: DIMENSION_LABELS.communication,
    icon: "💡",
    accentColor: "var(--jester-brand-orange-800)",
    barColor: "var(--jester-brand-orange-500)",
  },
  {
    key: "attraction",
    title: DIMENSION_LABELS.attraction,
    icon: "🔥",
    accentColor: "var(--jester-brand-orange-800)",
    barColor: "var(--jester-brand-orange-500)",
  },
  {
    key: "growth_long_term",
    title: DIMENSION_LABELS.growth_long_term,
    icon: "🌱",
    accentColor: "var(--jester-support-sage-ink)",
    barColor: "var(--jester-support-sage-500)",
  },
];

const getQualitativeDescription = (value: number): string => {
  if (value >= 75) return "ამ ნაწილში გამოთვლა ძლიერ თანხვედრას აჩვენებს";
  if (value >= 58) return "ამ ნაწილში საერთო საყრდენი იკვეთება";
  if (value >= 42) return "ამ ნაწილში თანხვედრაც ჩანს და განსხვავებაც";
  return "ამ ნაწილში განსხვავებები უფრო მკაფიოა";
};

export const DimensionCards: React.FC<DimensionCardsProps> = ({
  dimensions,
  frictionIndex,
  balanceLabel,
}) => {
  if (!dimensions || !DIMENSIONS_CONFIG.some(({ key }) => displayedDimensionScore(dimensions[key]) !== null)) {
    return null;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          flexWrap: "wrap",
          gap: "0.75rem",
        }}
      >
        <div>
          <h2
            style={{
              margin: "0 0 0.25rem 0",
              fontSize: "1.15rem",
              fontWeight: 700,
              color: "var(--jester-text-primary)",
            }}
          >
            როგორ ეწყობით
          </h2>
          <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--jester-text-secondary)" }}>
            Jester-ის ქულები 100-დან, არსებული გამოთვლის მიხედვით. ეს არ არის წარმატების ალბათობა.
          </p>
        </div>

        {typeof frictionIndex === "number" && Number.isFinite(frictionIndex) && (
          <span
            style={{
              fontSize: "0.8rem",
              fontWeight: 700,
              padding: "0.3rem 0.75rem",
              borderRadius: "9999px",
              backgroundColor: "var(--jester-surface-alt)",
              border: "1px solid var(--jester-border-soft)",
              color: "var(--jester-text-primary)",
            }}
          >
            ხახუნის ინდექსი: {Math.round(frictionIndex)}%
            {balanceLabel ? ` · ${balanceLabel}` : ""}
          </span>
        )}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "0.85rem",
        }}
      >
        {DIMENSIONS_CONFIG.map((dim) => {
          const rounded = displayedDimensionScore(dimensions[dim.key]);
          if (rounded === null) return null;
          const qualitative = getQualitativeDescription(rounded);

          return (
            <Card
              key={dim.key}
              padded
              style={{
                backgroundColor: "var(--jester-surface-card)",
                border: "1px solid var(--jester-border-soft)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "0.75rem",
              }}
            >
              {/* Header with icon, title, and score */}
              <div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "0.25rem",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.92rem",
                      fontWeight: 600,
                      color: "var(--jester-text-primary)",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.35rem",
                    }}
                  >
                    <span>{dim.icon}</span> {dim.title}
                  </span>
                  <span
                    style={{
                      fontSize: "0.95rem",
                      fontWeight: 700,
                      color: dim.accentColor,
                    }}
                  >
                    {rounded}/100
                  </span>
                </div>

                <div style={{ fontSize: "0.78rem", color: "var(--jester-text-secondary)", lineHeight: 1.4 }}>
                  {qualitative}
                </div>
              </div>

              {/* Progress bar */}
              <div
                style={{
                  height: "6px",
                  backgroundColor: "var(--jester-surface-alt)",
                  borderRadius: "9999px",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${Math.min(100, Math.max(0, rounded))}%`,
                    backgroundColor: dim.barColor,
                    borderRadius: "9999px",
                    transition: "width 0.4s ease",
                  }}
                />
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
};
