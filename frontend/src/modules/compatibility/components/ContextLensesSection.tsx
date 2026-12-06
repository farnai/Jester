import React from "react";
import { Card } from "../../../shared/ui";
import { RelationshipLens } from "../../../core/api/types";

interface ContextLensesSectionProps {
  lenses?: RelationshipLens[] | null;
}

const LENS_ICON_MAP: Record<string, string> = {
  friendship: "🤝",
  collaboration: "💼",
  romance: "✨",
};

export const ContextLensesSection: React.FC<ContextLensesSectionProps> = ({ lenses }) => {
  if (!lenses || lenses.length === 0) {
    return null;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div>
        <h2
          style={{
            margin: "0 0 0.25rem 0",
            fontSize: "1.15rem",
            fontWeight: 700,
            color: "var(--jester-text-primary)",
          }}
        >
          როგორ იკითხება კავშირი სხვადასხვა კონტექსტში
        </h2>
        <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--jester-text-secondary)" }}>
          ყალბი პროცენტების ნაცვლად — კონკრეტული დინამიკა მეგობრობისთვის, საქმისთვის და პირადი ქიმიისთვის.
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
          gap: "0.9rem",
        }}
      >
        {lenses.map((lens) => {
          const icon = LENS_ICON_MAP[lens.id] || "🧭";
          const isUnlocked = lens.unlocked;

          return (
            <Card
              key={lens.id}
              padded
              style={{
                backgroundColor: isUnlocked
                  ? "var(--jester-surface-card)"
                  : "var(--jester-surface-alt)",
                border: "1px solid var(--jester-border-soft)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "0.75rem",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "0.5rem",
                    flexWrap: "wrap",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.92rem",
                      fontWeight: 700,
                      color: "var(--jester-text-primary)",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.4rem",
                    }}
                  >
                    <span>{icon}</span>
                    {lens.title}
                  </span>

                  <span
                    style={{
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      padding: "0.2rem 0.55rem",
                      borderRadius: "9999px",
                      backgroundColor: isUnlocked
                        ? "var(--jester-brand-orange-100)"
                        : "var(--jester-surface-card)",
                      color: isUnlocked
                        ? "var(--jester-brand-orange-800)"
                        : "var(--jester-text-secondary)",
                      border: "1px solid var(--jester-border-soft)",
                    }}
                  >
                    {lens.dynamic_tag}
                  </span>
                </div>

                {isUnlocked ? (
                  <>
                    {lens.headline && (
                      <div
                        style={{
                          fontSize: "0.95rem",
                          fontWeight: 700,
                          color: "var(--jester-text-primary)",
                          lineHeight: 1.35,
                        }}
                      >
                        {lens.headline}
                      </div>
                    )}
                    {lens.summary && (
                      <p
                        style={{
                          margin: 0,
                          fontSize: "0.86rem",
                          lineHeight: 1.55,
                          color: "var(--jester-text-secondary)",
                        }}
                      >
                        {lens.summary}
                      </p>
                    )}
                  </>
                ) : (
                  <p
                    style={{
                      margin: 0,
                      fontSize: "0.84rem",
                      lineHeight: 1.5,
                      color: "var(--jester-text-secondary)",
                    }}
                  >
                    {lens.gate_notice}
                  </p>
                )}
              </div>

              {isUnlocked && lens.evidence_highlights && lens.evidence_highlights.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                  {lens.evidence_highlights.map((item, idx) => (
                    <span
                      key={idx}
                      style={{
                        fontSize: "0.72rem",
                        fontWeight: 600,
                        color: "var(--jester-text-secondary)",
                        backgroundColor: "var(--jester-surface-alt)",
                        border: "1px solid var(--jester-border-soft)",
                        padding: "0.2rem 0.5rem",
                        borderRadius: "6px",
                      }}
                    >
                      {item}
                    </span>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
};
