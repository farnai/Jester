import React, { useState } from "react";
import { Card, Button, Badge } from "../../../shared/ui";
import { DeepAnalysisPayload } from "../../../core/api/types";

interface DeepAnalysisSectionProps {
  deepAnalysis?: DeepAnalysisPayload | null;
}

const DIMENSION_TRANSLATIONS: Record<string, string> = {
  harmony: "ჰარმონია და კომფორტი",
  emotional: "ემოციური თანხვედრა",
  attraction: "ქიმია და მიზიდულობა",
  communication: "ინტელექტუალური დიალოგი",
  growth: "პიროვნული ზრდა",
  stability: "სტაბილურობა და ნდობა",
  connection: "კავშირის არსი",
  notice: "განსხვავებები და ყურადღება",
};

export const DeepAnalysisSection: React.FC<DeepAnalysisSectionProps> = ({
  deepAnalysis,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);

  const blocks = deepAnalysis?.blocks || [];

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.95rem" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "0.5rem",
        }}
      >
        <div>
          <h2
            style={{
              margin: "0 0 0.2rem 0",
              fontSize: "1.18rem",
              fontWeight: 800,
              color: "var(--jester-text-primary)",
            }}
          >
            JESTER-ის ღრმა გარჩევა
          </h2>
          <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--jester-text-secondary)" }}>
            საერთო პლუსები, ფარული ხაფანგები და რეალური დინამიკა ფილტრის გარეშე.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setIsExpanded((prev) => !prev)}
          style={{ fontSize: "0.84rem" }}
        >
          {isExpanded
            ? "ჩაკეცვა ↑"
            : `გახსნა (${blocks.length}) ↓`}
        </Button>
      </div>

      {isExpanded && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem", marginTop: "0.15rem" }}>
          {blocks.map((block, idx) => {
            const dimensionLabel =
              DIMENSION_TRANSLATIONS[block.dimension.toLowerCase()] ||
              "კავშირის გარჩევა";

            return (
              <Card
                key={`${block.interpretation_id}-${idx}`}
                padded
                style={{
                  backgroundColor: "var(--jester-surface-card)",
                  border: "1px solid var(--jester-border-soft)",
                  boxShadow: "var(--jester-shadow-card-subtle)",
                }}
              >
                <div style={{ marginBottom: "0.65rem" }}>
                  <Badge variant="brand" size="sm">
                    {dimensionLabel}
                  </Badge>
                </div>

                {block.share_quote && (
                  <div
                    style={{
                      marginBottom: "0.75rem",
                      padding: "0.65rem 0.9rem",
                      borderRadius: "10px",
                      backgroundColor: "var(--jester-color-insight-peach-bg)",
                      borderLeft: "3px solid var(--jester-color-brand-primary)",
                      fontSize: "0.9rem",
                      fontWeight: 600,
                      color: "var(--jester-text-primary)",
                      lineHeight: 1.5,
                    }}
                  >
                    „{block.share_quote}“
                  </div>
                )}

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.7rem",
                    fontSize: "0.94rem",
                    color: "var(--jester-text-primary)",
                    lineHeight: 1.68,
                  }}
                >
                  {(block.resolved_text || "")
                    .split(/\n\n+/)
                    .filter(Boolean)
                    .map((paragraph, pIdx) => (
                      <p key={pIdx} style={{ margin: 0 }}>
                        {paragraph}
                      </p>
                    ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
