import React, { useState } from "react";
import { Button, Input, Card } from "../../../shared/ui";

export type BirthTimePrecision = "exact" | "approximate" | "unknown";

interface BirthTimeStepProps {
  precision: BirthTimePrecision | "";
  setPrecision: (val: BirthTimePrecision | "") => void;
  birthTime: string;
  setBirthTime: (val: string) => void;
  onNext: () => void;
  onBack: () => void;
}

export const BirthTimeStep: React.FC<BirthTimeStepProps> = ({
  precision,
  setPrecision,
  birthTime,
  setBirthTime,
  onNext,
  onBack,
}) => {
  const [error, setError] = useState<string | null>(null);

  const handlePrecisionChange = (newPrecision: BirthTimePrecision) => {
    setPrecision(newPrecision);
    setError(null);
    if (newPrecision === "unknown") {
      setBirthTime("");
    }
  };

  const validateAndProceed = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!precision) {
      setError("გთხოვთ აირჩიოთ დაბადების დროის სიზუსტე (ზუსტი, მიახლოებითი ან უცნობი).");
      return;
    }

    if (precision !== "unknown") {
      if (!birthTime || !/^\d{2}:\d{2}$/.test(birthTime)) {
        setError("გთხოვთ მიუთითოთ დაბადების დრო (ფორმატით სთ:წთ).");
        return;
      }
    }

    onNext();
  };

  return (
    <form onSubmit={validateAndProceed} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div>
        <h3 style={{ margin: "0 0 0.4rem 0", fontSize: "1.2rem", fontWeight: 700, color: "var(--jester-color-onboard-title)" }}>
          3. დაბადების დრო (Birth Time)
        </h3>
        <p style={{ margin: "0 0 1.25rem 0", color: "var(--jester-color-onboard-subtitle)", fontSize: "0.875rem" }}>
          იცით თქვენი დაბადების დრო?
        </p>
      </div>

      {error && (
        <div
          style={{
            padding: "0.75rem",
            background: "var(--jester-color-danger-bg)",
            border: "1px solid var(--jester-color-danger-border)",
            borderRadius: "6px",
            color: "var(--jester-color-danger-text)",
            fontSize: "0.85rem",
          }}
        >
          ⚠️ {error}
        </div>
      )}

      {/* 3 Precision Choices */}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        {/* Choice 1: Exact */}
        <Card
          variant={precision === "exact" ? "bordered" : "default"}
          interactive
          onClick={() => handlePrecisionChange("exact")}
          style={{
            padding: "1rem",
            borderColor: precision === "exact" ? "var(--jester-brand-orange-500)" : "var(--jester-border-soft)",
            backgroundColor: precision === "exact" ? "var(--jester-brand-orange-50)" : "var(--jester-surface-card)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <input
              type="radio"
              name="precision"
              checked={precision === "exact"}
              onChange={() => handlePrecisionChange("exact")}
              style={{ accentColor: "var(--jester-brand-orange-500)", width: "18px", height: "18px", cursor: "pointer" }}
            />
            <div>
              <div style={{ fontWeight: 700, color: "var(--jester-text-primary)", fontSize: "0.95rem" }}>
                1. ზუსტი დრო (Exact)
              </div>
              <div style={{ fontSize: "0.8rem", color: "var(--jester-text-secondary)" }}>
                ზუსტად ვიცი დაბადების საათი და წუთი
              </div>
            </div>
          </div>
        </Card>

        {/* Choice 2: Approximate */}
        <Card
          variant={precision === "approximate" ? "bordered" : "default"}
          interactive
          onClick={() => handlePrecisionChange("approximate")}
          style={{
            padding: "1rem",
            borderColor: precision === "approximate" ? "var(--jester-brand-orange-500)" : "var(--jester-border-soft)",
            backgroundColor: precision === "approximate" ? "var(--jester-brand-orange-50)" : "var(--jester-surface-card)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <input
              type="radio"
              name="precision"
              checked={precision === "approximate"}
              onChange={() => handlePrecisionChange("approximate")}
              style={{ accentColor: "var(--jester-brand-orange-500)", width: "18px", height: "18px", cursor: "pointer" }}
            />
            <div>
              <div style={{ fontWeight: 700, color: "var(--jester-text-primary)", fontSize: "0.95rem" }}>
                2. მიახლოებითი დრო (Approximate)
              </div>
              <div style={{ fontSize: "0.8rem", color: "var(--jester-text-secondary)" }}>
                ვიცი მიახლოებითი საათი (შენარჩუნდება როგორც მიახლოებითი)
              </div>
            </div>
          </div>
        </Card>

        {/* Choice 3: Unknown */}
        <Card
          variant={precision === "unknown" ? "bordered" : "default"}
          interactive
          onClick={() => handlePrecisionChange("unknown")}
          style={{
            padding: "1rem",
            borderColor: precision === "unknown" ? "var(--jester-brand-orange-500)" : "var(--jester-border-soft)",
            backgroundColor: precision === "unknown" ? "var(--jester-brand-orange-50)" : "var(--jester-surface-card)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <input
              type="radio"
              name="precision"
              checked={precision === "unknown"}
              onChange={() => handlePrecisionChange("unknown")}
              style={{ accentColor: "var(--jester-brand-orange-500)", width: "18px", height: "18px", cursor: "pointer" }}
            />
            <div>
              <div style={{ fontWeight: 700, color: "var(--jester-text-primary)", fontSize: "0.95rem" }}>
                3. არ ვიცი (I don't know)
              </div>
              <div style={{ fontSize: "0.8rem", color: "var(--jester-text-secondary)" }}>
                დრო უცნობია — შეგიძლიათ გააგრძელოთ დროის გარეშე
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Time Input for Exact & Approximate */}
      {(precision === "exact" || precision === "approximate") && (
        <div style={{ marginTop: "0.5rem" }}>
          <Input
            label={precision === "exact" ? "დაბადების ზუსტი დრო *" : "დაბადების მიახლოებითი დრო *"}
            type="time"
            required
            value={birthTime}
            onChange={(e) => {
              setBirthTime(e.target.value);
              if (error) setError(null);
            }}
            helperText="24-საათიანი ფორმატი (მაგ. 18:30 ან 09:15)"
          />
        </div>
      )}

      {/* Informative banner for Unknown */}
      {precision === "unknown" && (
        <div
          style={{
            padding: "0.85rem",
            background: "var(--jester-color-notice-blue-bg)",
            border: "1px solid var(--jester-color-notice-blue-border)",
            borderRadius: "6px",
            fontSize: "0.825rem",
            color: "var(--jester-color-notice-blue-text)",
            lineHeight: 1.5,
          }}
        >
          ℹ️ <strong>დრო არ არის სავალდებულო:</strong> თქვენი მზის, მთვარისა და სხვა პლანეტების ნიშნები
          დაითვლება სრული სიზუსტით. მხოლოდ ასცენდენტი (Rising Sign) და ასტროლოგიური სახლები დარჩება
          გამოუთვლელი, სანამ ზუსტ დროს არ მიუთითებთ.
        </div>
      )}

      <div style={{ display: "flex", gap: "0.75rem", marginTop: "1rem" }}>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          style={{ flex: 1 }}
          onClick={onBack}
        >
          ⬅️ უკან
        </Button>
        <Button
          type="submit"
          variant="brand"
          size="lg"
          style={{ flex: 2 }}
          disabled={!precision || (precision !== "unknown" && !/^\d{2}:\d{2}$/.test(birthTime))}
        >
          შემდეგი ➡️
        </Button>
      </div>
    </form>
  );
};
