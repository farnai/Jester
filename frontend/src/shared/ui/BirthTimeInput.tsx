import React, { useState, useEffect, useId, useRef } from "react";
import {
  parseIsoTime,
  formatIsoTime,
  HOURS_OPTIONS,
  MINUTES_OPTIONS,
  TIME_PERIODS,
  QUICK_MINUTE_PRESETS,
} from "./birthTimeUtils";

export interface BirthTimeInputProps {
  /**
   * Current ISO time "HH:MM" or empty string "".
   */
  value: string;
  /**
   * Emits updated "HH:MM" when both segments are selected, or "" if incomplete.
   */
  onChange: (timeStr: string) => void;
  /**
   * Current precision mode: "exact" or "approximate".
   */
  precision: "exact" | "approximate";
  /**
   * Component label.
   */
  label?: string;
  /**
   * Helper text shown below component.
   */
  helperText?: string;
  /**
   * External error string.
   */
  error?: string | null;
  /**
   * Whether the field is mandatory.
   */
  required?: boolean;
  /**
   * Disables interactive controls.
   */
  disabled?: boolean;
  /**
   * Optional custom HTML id.
   */
  id?: string;
}

export const BirthTimeInput: React.FC<BirthTimeInputProps> = ({
  value,
  onChange,
  precision,
  label = precision === "exact" ? "დაბადების ზუსტი დრო" : "დაბადების მიახლოებითი დრო",
  helperText,
  error,
  required = false,
  disabled = false,
  id: customId,
}) => {
  const componentId = useId();
  const rootId = customId || `birth-time-${componentId}`;
  const hourId = `${rootId}-hour`;
  const minuteId = `${rootId}-minute`;
  const errorId = `${rootId}-error`;
  const helperId = `${rootId}-helper`;

  const initialParts = parseIsoTime(value);
  const [hour, setHour] = useState<string>(initialParts.hour);
  const [minute, setMinute] = useState<string>(initialParts.minute);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string | null>(null);

  const lastCommitted = useRef<string>(value);

  // Sync internal state with external value changes
  useEffect(() => {
    if (value !== lastCommitted.current) {
      lastCommitted.current = value;
      const parts = parseIsoTime(value);
      setHour(parts.hour);
      setMinute(parts.minute);
    }
  }, [value]);

  const commitTime = (newHour: string, newMinute: string) => {
    if (newHour && newMinute) {
      const formatted = formatIsoTime(newHour, newMinute);
      lastCommitted.current = formatted;
      onChange(formatted);
    } else {
      lastCommitted.current = "";
      onChange("");
    }
  };

  const handleHourChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setHour(val);
    setSelectedPeriodId(null);
    // If minute is not set yet, for approximate time we can conveniently default minute to "00"
    let updatedMinute = minute;
    if (!minute && precision === "approximate") {
      updatedMinute = "00";
      setMinute("00");
    }
    commitTime(val, updatedMinute);
  };

  const handleMinuteChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setMinute(val);
    setSelectedPeriodId(null);
    commitTime(hour, val);
  };

  const handlePeriodSelect = (periodId: string, timeVal: string) => {
    const parts = parseIsoTime(timeVal);
    setHour(parts.hour);
    setMinute(parts.minute);
    setSelectedPeriodId(periodId);
    commitTime(parts.hour, parts.minute);
  };

  const handleQuickMinute = (minVal: string) => {
    setMinute(minVal);
    commitTime(hour, minVal);
  };

  const isInvalid = Boolean(error);

  const controlBaseStyle: React.CSSProperties = {
    height: "46px",
    borderRadius: "10px",
    border: `1.5px solid ${
      isInvalid ? "var(--jester-color-danger-text)" : "var(--jester-color-border-interactive)"
    }`,
    backgroundColor: disabled ? "var(--jester-color-surface-disabled)" : "var(--jester-color-surface)",
    color: "var(--jester-color-text-primary)",
    fontSize: "0.95rem",
    fontWeight: 500,
    outline: "none",
    transition: "border-color 0.15s ease, box-shadow 0.15s ease",
    boxSizing: "border-box",
    cursor: disabled ? "not-allowed" : "pointer",
  };

  return (
    <fieldset
      id={rootId}
      aria-labelledby={`${rootId}-legend`}
      aria-describedby={error ? errorId : helperText ? helperId : undefined}
      style={{
        border: "none",
        padding: 0,
        margin: "0 0 1rem 0",
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* Legend / Label */}
      {label && (
        <legend
          id={`${rootId}-legend`}
          style={{
            fontSize: "0.875rem",
            fontWeight: 700,
            color: "var(--jester-color-onboard-title)",
            marginBottom: "0.45rem",
            display: "block",
            padding: 0,
          }}
        >
          {label} {required && <span style={{ color: "var(--jester-color-brand-border)" }}>*</span>}
        </legend>
      )}

      {/* Approximate Time: Quick Day Period Chips */}
      {precision === "approximate" && (
        <div style={{ marginBottom: "0.85rem" }}>
          <div
            style={{
              fontSize: "0.75rem",
              fontWeight: 600,
              color: "var(--jester-color-onboard-subtitle)",
              marginBottom: "0.35rem",
            }}
          >
            სწრაფი არჩევანი (დღის მონაკვეთი):
          </div>
          <div
            style={{
              display: "flex",
              gap: "0.45rem",
              flexWrap: "wrap",
            }}
          >
            {TIME_PERIODS.map((p) => {
              const isSelected =
                selectedPeriodId === p.id ||
                (hour === p.time.slice(0, 2) && minute === p.time.slice(3, 5));
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePeriodSelect(p.id, p.time)}
                  disabled={disabled}
                  style={{
                    padding: "0.4rem 0.65rem",
                    borderRadius: "8px",
                    border: `1.5px solid ${
                      isSelected
                        ? "var(--jester-brand-orange-500)"
                        : "var(--jester-color-border-subtle)"
                    }`,
                    backgroundColor: isSelected
                      ? "var(--jester-brand-orange-50)"
                      : "var(--jester-color-surface)",
                    color: isSelected
                      ? "var(--jester-brand-orange-900)"
                      : "var(--jester-color-text-primary)",
                    fontSize: "0.785rem",
                    fontWeight: isSelected ? 700 : 500,
                    cursor: disabled ? "not-allowed" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.3rem",
                    transition: "all 0.15s ease",
                  }}
                  title={`${p.label} (${p.range})`}
                >
                  <span>{p.icon}</span>
                  <span>{p.label}</span>
                  <span
                    style={{
                      fontSize: "0.7rem",
                      color: isSelected
                        ? "var(--jester-brand-orange-700)"
                        : "var(--jester-color-text-secondary)",
                    }}
                  >
                    ({p.time})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Two Horizontal Dropdown Segments (Hour & Minute) */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          gap: "0.5rem",
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        {/* SEGMENT 1: HOUR (საათი) */}
        <div style={{ flex: "2 1 140px", minWidth: "120px" }}>
          <label
            htmlFor={hourId}
            style={{
              display: "block",
              fontSize: "0.75rem",
              fontWeight: 600,
              color: "var(--jester-color-onboard-subtitle)",
              marginBottom: "0.25rem",
            }}
          >
            საათი
          </label>
          <div style={{ position: "relative", width: "100%" }}>
            <select
              id={hourId}
              name="birth_hour"
              value={hour}
              onChange={handleHourChange}
              disabled={disabled}
              required={required}
              aria-label="დაბადების საათი"
              aria-invalid={isInvalid}
              style={{
                ...controlBaseStyle,
                width: "100%",
                padding: "0 1.6rem 0 0.75rem",
                appearance: "none",
                WebkitAppearance: "none",
                MozAppearance: "none",
              }}
              onFocus={(e) => {
                if (!isInvalid) {
                  e.target.style.borderColor = "var(--jester-color-brand-dark)";
                  e.target.style.boxShadow = "var(--jester-shadow-focus-ring)";
                }
              }}
              onBlur={(e) => {
                if (!isInvalid) {
                  e.target.style.borderColor = "var(--jester-color-border-interactive)";
                  e.target.style.boxShadow = "none";
                }
              }}
            >
              <option value="" disabled>
                საათი (00 - 23)
              </option>
              {HOURS_OPTIONS.map((h) => (
                <option key={h.value} value={h.value}>
                  {h.label}
                </option>
              ))}
            </select>
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                right: "0.6rem",
                top: "50%",
                transform: "translateY(-50%)",
                pointerEvents: "none",
                color: "var(--jester-color-onboard-subtitle)",
                fontSize: "0.75rem",
              }}
            >
              ▼
            </span>
          </div>
        </div>

        {/* Colon Divider */}
        <div
          aria-hidden="true"
          style={{
            height: "46px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "1.25rem",
            fontWeight: 700,
            color: "var(--jester-color-onboard-subtitle)",
            paddingBottom: "2px",
          }}
        >
          :
        </div>

        {/* SEGMENT 2: MINUTE (წუთი) */}
        <div style={{ flex: "1.5 1 110px", minWidth: "95px" }}>
          <label
            htmlFor={minuteId}
            style={{
              display: "block",
              fontSize: "0.75rem",
              fontWeight: 600,
              color: "var(--jester-color-onboard-subtitle)",
              marginBottom: "0.25rem",
            }}
          >
            წუთი
          </label>
          <div style={{ position: "relative", width: "100%" }}>
            <select
              id={minuteId}
              name="birth_minute"
              value={minute}
              onChange={handleMinuteChange}
              disabled={disabled}
              required={required}
              aria-label="დაბადების წუთი"
              aria-invalid={isInvalid}
              style={{
                ...controlBaseStyle,
                width: "100%",
                padding: "0 1.6rem 0 0.75rem",
                appearance: "none",
                WebkitAppearance: "none",
                MozAppearance: "none",
              }}
              onFocus={(e) => {
                if (!isInvalid) {
                  e.target.style.borderColor = "var(--jester-color-brand-dark)";
                  e.target.style.boxShadow = "var(--jester-shadow-focus-ring)";
                }
              }}
              onBlur={(e) => {
                if (!isInvalid) {
                  e.target.style.borderColor = "var(--jester-color-border-interactive)";
                  e.target.style.boxShadow = "none";
                }
              }}
            >
              <option value="" disabled>
                წუთი (00 - 59)
              </option>
              {MINUTES_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                right: "0.6rem",
                top: "50%",
                transform: "translateY(-50%)",
                pointerEvents: "none",
                color: "var(--jester-color-onboard-subtitle)",
                fontSize: "0.75rem",
              }}
            >
              ▼
            </span>
          </div>
        </div>
      </div>

      {/* Quick Round Minute Presets (for Exact Time) */}
      {precision === "exact" && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.4rem",
            marginTop: "0.5rem",
          }}
        >
          <span
            style={{
              fontSize: "0.725rem",
              color: "var(--jester-color-onboard-subtitle)",
            }}
          >
            წუთის სწრაფი არჩევა:
          </span>
          {QUICK_MINUTE_PRESETS.map((p) => {
            const isMatch = minute === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => handleQuickMinute(p)}
                disabled={disabled}
                style={{
                  padding: "0.2rem 0.5rem",
                  borderRadius: "6px",
                  border: `1px solid ${
                    isMatch
                      ? "var(--jester-brand-orange-500)"
                      : "var(--jester-color-border-subtle)"
                  }`,
                  backgroundColor: isMatch
                    ? "var(--jester-brand-orange-50)"
                    : "var(--jester-color-surface)",
                  color: isMatch
                    ? "var(--jester-brand-orange-900)"
                    : "var(--jester-color-text-secondary)",
                  fontSize: "0.725rem",
                  fontWeight: isMatch ? 700 : 500,
                  cursor: disabled ? "not-allowed" : "pointer",
                }}
              >
                :{p}
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Time Preview Badge */}
      {hour && minute && (
        <div
          style={{
            marginTop: "0.55rem",
            display: "inline-flex",
            alignItems: "center",
            gap: "0.4rem",
            fontSize: "0.8rem",
            color: "var(--jester-brand-orange-900)",
            backgroundColor: "var(--jester-brand-orange-50)",
            border: "1px solid var(--jester-brand-orange-200)",
            padding: "0.25rem 0.6rem",
            borderRadius: "6px",
            fontWeight: 600,
          }}
        >
          <span>🕒 არჩეული დრო: {hour}:{minute}</span>
          <span style={{ fontSize: "0.75rem", opacity: 0.8 }}>
            ({precision === "exact" ? "ზუსტი" : "მიახლოებითი"})
          </span>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div
          id={errorId}
          role="alert"
          style={{
            marginTop: "0.45rem",
            fontSize: "0.8rem",
            color: "var(--jester-color-danger-text)",
            display: "flex",
            alignItems: "center",
            gap: "0.35rem",
          }}
        >
          <span>⚠️</span>
          <span>{error}</span>
        </div>
      )}

      {/* Helper Text */}
      {!error && helperText && (
        <div
          id={helperId}
          style={{
            marginTop: "0.45rem",
            fontSize: "0.785rem",
            color: "var(--jester-color-onboard-subtitle)",
            lineHeight: 1.4,
          }}
        >
          {helperText}
        </div>
      )}
    </fieldset>
  );
};
