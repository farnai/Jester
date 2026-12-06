import React from "react";
import { Card, Badge } from "../../../shared/ui";
import { ResolvedInterpretationModel, Signal } from "../../../core/api/types";
import { formatSignalTitleKa, formatStrengthKa } from "../../../shared/utils/profileFormatting";

interface RelationshipHighlightsProps {
  interpretation?: ResolvedInterpretationModel | null;
  signals?: Signal[];
}

const CATEGORY_MAP: Record<
  string,
  { label: string; icon: string; variant: "success" | "brand" | "score" | "default" | "warning" }
> = {
  harmony: { label: "ემოციური ჰარმონია", icon: "✨", variant: "success" },
  attraction: { label: "მიზიდულობა და ქიმია", icon: "🔥", variant: "score" },
  communication: { label: "აზროვნება და დიალოგი", icon: "💬", variant: "brand" },
  growth: { label: "პიროვნული ზრდა", icon: "🌱", variant: "success" },
  stability: { label: "სტაბილურობა", icon: "🏛️", variant: "default" },
  notice: { label: "ურთიერთობის დინამიკა", icon: "⚡", variant: "warning" },
};

export const RelationshipHighlights: React.FC<RelationshipHighlightsProps> = ({
  interpretation,
  signals = [],
}) => {
  const primaryText = interpretation?.text?.trim() || "";

  // Deduplicate highlights against the primary headline narrative so two cards don't repeat the same copy
  const highlightedSignals = signals
    .filter((s) => {
      const candidateText = (s.interpretation?.share_quote || s.interpretation?.text || "").trim();
      if (!candidateText && !s.label) return false;
      if (candidateText && candidateText === primaryText) return false;
      return true;
    })
    .slice(0, 3);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div>
        <h2
          style={{
            margin: "0 0 0.25rem 0",
            fontSize: "1.18rem",
            fontWeight: 800,
            color: "var(--jester-text-primary)",
          }}
        >
          რა გამოირჩევა თქვენ შორის?
        </h2>
        <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--jester-text-secondary)" }}>
          მთავარი წერტილები, სადაც თქვენი ხასიათები ერთმანეთს აცოცხლებს ან ეჯახება.
        </p>
      </div>

      {/* Primary Relational Narrative */}
      {primaryText && (
        <Card
          padded
          style={{
            backgroundColor: "var(--jester-surface-card)",
            border: "1px solid var(--jester-border-soft)",
          }}
        >
          {interpretation?.title && (
            <div
              style={{
                fontSize: "1.05rem",
                fontWeight: 700,
                color: "var(--jester-text-primary)",
                marginBottom: "0.5rem",
              }}
            >
              {interpretation.title}
            </div>
          )}
          <p
            style={{
              margin: 0,
              fontSize: "0.95rem",
              color: "var(--jester-text-primary)",
              lineHeight: 1.65,
            }}
          >
            {primaryText}
          </p>
        </Card>
      )}

      {/* 2-3 Key Interpreted Dynamics */}
      {highlightedSignals.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {highlightedSignals.map((sig, idx) => {
            const cat = CATEGORY_MAP[sig.category] || {
              label: "დინამიკა",
              icon: "✨",
              variant: "default" as const,
            };
            const title = formatSignalTitleKa(sig.type, sig.label);
            const text =
              (sig.interpretation?.share_quote || sig.interpretation?.text || "").trim() || null;
            const strengthLabel = formatStrengthKa(sig.strength);

            return (
              <Card
                key={`${sig.type}-${idx}`}
                padded
                style={{
                  backgroundColor: "var(--jester-surface-card)",
                  border: "1px solid var(--jester-border-soft)",
                  boxShadow: "var(--jester-shadow-card-subtle)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "0.5rem",
                    marginBottom: "0.45rem",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                    <Badge variant={cat.variant} size="sm">
                      {cat.icon} {cat.label}
                    </Badge>
                    {strengthLabel && (
                      <span
                        style={{
                          fontSize: "0.76rem",
                          color: "var(--jester-text-secondary)",
                          fontWeight: 600,
                        }}
                      >
                        · {strengthLabel}
                      </span>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    fontSize: "1rem",
                    fontWeight: 700,
                    color: "var(--jester-text-primary)",
                    marginBottom: text ? "0.35rem" : 0,
                  }}
                >
                  {title}
                </div>

                {text && (
                  <p
                    style={{
                      margin: 0,
                      fontSize: "0.92rem",
                      color: "var(--jester-text-secondary)",
                      lineHeight: 1.6,
                    }}
                  >
                    {text}
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
