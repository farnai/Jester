import React, { useState } from "react";
import { Button, Card, BirthTimeInput } from "../../../shared/ui";

export type BirthTimePrecision = "exact" | "approximate" | "unknown";

interface BirthTimeStepProps {
  precision: BirthTimePrecision | "";
  setPrecision: (val: BirthTimePrecision | "") => void;
  birthTime: string;
  setBirthTime: (val: string) => void;
  onNext: () => void;
  onBack: () => void;
}

interface PrecisionCardOption {
  id: BirthTimePrecision;
  icon: string;
  title: string;
  subtitle: string;
}

const PRECISION_OPTIONS: PrecisionCardOption[] = [
  {
    id: "exact",
    icon: "🎯",
    title: "1. ზუსტი დრო (Exact)",
    subtitle: "ზუსტად ვიცი დაბადების საათი და წუთი",
  },
  {
    id: "approximate",
    icon: "⏳",
    title: "2. მიახლოებითი დრო (Approximate)",
    subtitle: "ვიცი მიახლოებითი საათი ან დღის მონაკვეთი",
  },
  {
    id: "unknown",
    icon: "❓",
    title: "3. არ ვიცი (I don't know)",
    subtitle: "დრო უცნობია — შეგიძლიათ გააგრძელოთ დროის გარეშე",
  },
];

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
        setError(
          precision === "exact"
            ? "გთხოვთ აირჩიოთ დაბადების ზუსტი საათი და წუთი."
            : "გთხოვთ აირჩიოთ დაბადების მიახლოებითი დრო ან დღის მონაკვეთი."
        );
        return;
      }
    }

    onNext();
  };

  const isFormValid = Boolean(
    precision && (precision === "unknown" || /^\d{2}:\d{2}$/.test(birthTime))
  );

  return (
    <form
      onSubmit={validateAndProceed}
      style={{ display: "flex", flexDirection: "column", gap: "1.1rem" }}
      noValidate
    >
      <div>
        <h3
          style={{
            margin: "0 0 0.4rem 0",
            fontSize: "1.2rem",
            fontWeight: 700,
            color: "var(--jester-color-onboard-title)",
          }}
        >
          3. დაბადების დრო (Birth Time)
        </h3>
        <p
          style={{
            margin: "0 0 1.25rem 0",
            color: "var(--jester-color-onboard-subtitle)",
            fontSize: "0.875rem",
          }}
        >
          იცით თქვენი დაბადების დრო? აირჩიეთ სიზუსტის ტიპი:
        </p>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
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

      {/* 3 Precision Cards */}
      <div
        role="radiogroup"
        aria-label="დაბადების დროის სიზუსტე"
        style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}
      >
        {PRECISION_OPTIONS.map((opt) => {
          const isSelected = precision === opt.id;
          return (
            <Card
              key={opt.id}
              variant={isSelected ? "bordered" : "default"}
              interactive
              onClick={() => handlePrecisionChange(opt.id)}
              style={{
                padding: "0.95rem 1.1rem",
                borderRadius: "12px",
                borderColor: isSelected
                  ? "var(--jester-brand-orange-500)"
                  : "var(--jester-border-soft)",
                backgroundColor: isSelected
                  ? "var(--jester-brand-orange-50)"
                  : "var(--jester-surface-card)",
                transition: "all 0.15s ease",
                cursor: "pointer",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "0.85rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
                  {/* Icon badge */}
                  <div
                    style={{
                      width: "36px",
                      height: "36px",
                      borderRadius: "10px",
                      backgroundColor: isSelected
                        ? "var(--jester-primitive-orange-100)"
                        : "var(--jester-primitive-paper-alt)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "1.1rem",
                      flexShrink: 0,
                    }}
                  >
                    {opt.icon}
                  </div>
                  <div>
                    <div
                      style={{
                        fontWeight: 700,
                        color: isSelected
                          ? "var(--jester-brand-orange-900)"
                          : "var(--jester-text-primary)",
                        fontSize: "0.95rem",
                        marginBottom: "0.15rem",
                      }}
                    >
                      {opt.title}
                    </div>
                    <div
                      style={{
                        fontSize: "0.8rem",
                        color: isSelected
                          ? "var(--jester-brand-orange-700)"
                          : "var(--jester-text-secondary)",
                      }}
                    >
                      {opt.subtitle}
                    </div>
                  </div>
                </div>

                {/* Custom Radio Circle */}
                <div
                  aria-hidden="true"
                  style={{
                    width: "20px",
                    height: "20px",
                    borderRadius: "50%",
                    border: `2px solid ${
                      isSelected
                        ? "var(--jester-brand-orange-500)"
                        : "var(--jester-color-border-interactive)"
                    }`,
                    backgroundColor: isSelected
                      ? "var(--jester-brand-orange-500)"
                      : "transparent",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    transition: "all 0.15s ease",
                  }}
                >
                  {isSelected && (
                    <div
                      style={{
                        width: "8px",
                        height: "8px",
                        borderRadius: "50%",
                        backgroundColor: "var(--jester-primitive-ink-inverse)",
                      }}
                    />
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Custom Segmented Time Selector for Exact or Approximate Precision */}
      {(precision === "exact" || precision === "approximate") && (
        <div
          style={{
            marginTop: "0.25rem",
            padding: "1.1rem",
            borderRadius: "12px",
            border: "1.5px solid var(--jester-brand-orange-200)",
            backgroundColor: "var(--jester-color-surface)",
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)",
          }}
        >
          <BirthTimeInput
            precision={precision}
            value={birthTime}
            onChange={(val) => {
              setBirthTime(val);
              if (error) setError(null);
            }}
            required
            label={
              precision === "exact"
                ? "დაბადების ზუსტი დრო *"
                : "დაბადების მიახლოებითი დრო *"
            }
            helperText={
              precision === "exact"
                ? "მიუთითეთ ზუსტი საათი და წუთი ასცენდენტისა და ასტროლოგიური სახლების მაქსიმალური სიზუსტისთვის."
                : "აირჩიეთ დღის მონაკვეთი ზემოთ ან მიუთითეთ სავარაუდო საათი (შენარჩუნდება როგორც მიახლოებითი)."
            }
          />
        </div>
      )}

      {/* Informative Banner for Unknown Time */}
      {precision === "unknown" && (
        <div
          style={{
            padding: "0.95rem",
            background: "var(--jester-color-notice-blue-bg)",
            border: "1px solid var(--jester-color-notice-blue-border)",
            borderRadius: "10px",
            fontSize: "0.825rem",
            color: "var(--jester-color-notice-blue-text)",
            lineHeight: 1.5,
          }}
        >
          ℹ️ <strong>დრო არ არის სავალდებულო:</strong> თქვენი მზის, მთვარისა და სხვა
          პლანეტების ნიშნები დაითვლება სრული სიზუსტით. მხოლოდ ასცენდენტი (Rising Sign) და
          ასტროლოგიური სახლები დარჩება გამოუთვლელი, სანამ ზუსტ დროს არ მიუთითებთ.
        </div>
      )}

      {/* Action Buttons */}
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
          disabled={!isFormValid}
        >
          შემდეგი ➡️
        </Button>
      </div>
    </form>
  );
};
