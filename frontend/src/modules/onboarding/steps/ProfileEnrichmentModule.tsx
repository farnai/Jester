import React, { useState, useEffect } from "react";
import { API } from "../../../core/api/endpoints";
import { InterestsStep } from "./InterestsStep";
import { PersonalityStep } from "./PersonalityStep";
import { IntentionsStep } from "./IntentionsStep";
import "./interests.css";

export interface ProfileEnrichmentModuleProps {
  onComplete: () => void;
  onBackToStep5: () => void;
  userId?: string;
  onInterestsChange?: (ids: string[]) => void;
}

function readPersistedSubStage(userId?: string): 1 | 2 | 3 {
  if (typeof window === "undefined" || !userId) return 1;
  try {
    const raw = window.sessionStorage.getItem(`jester:onboarding:substage:${userId}`);
    if (raw === "2") return 2;
    if (raw === "3") return 3;
  } catch {
    // ignore storage errors
  }
  return 1;
}

export const ProfileEnrichmentModule: React.FC<ProfileEnrichmentModuleProps> = ({
  onComplete,
  onBackToStep5,
  userId,
  onInterestsChange,
}) => {
  const [subStage, setSubStage] = useState<1 | 2 | 3>(() => readPersistedSubStage(userId));
  const [savedInterests, setSavedInterests] = useState<string[]>([]);
  const [savedTraits, setSavedTraits] = useState<string[]>([]);
  const [savedIntentions, setSavedIntentions] = useState<string[]>([]);
  const [moduleError, setModuleError] = useState<string | null>(null);
  const [preloadFailed, setPreloadFailed] = useState(false);
  const [reloadAttempt, setReloadAttempt] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined" || !userId) return;
    try {
      window.sessionStorage.setItem(`jester:onboarding:substage:${userId}`, String(subStage));
    } catch {
      // ignore
    }
  }, [subStage, userId]);

  const clearPersistedSubStage = () => {
    if (typeof window === "undefined" || !userId) return;
    try {
      window.sessionStorage.removeItem(`jester:onboarding:substage:${userId}`);
    } catch {
      // ignore
    }
  };

  // Pre-load existing selections safely without silently erasing on failure
  useEffect(() => {
    let isMounted = true;
    setPreloadFailed(false);
    Promise.all([
      API.interests.getMyInterests(),
      API.personality.getMyTraits(),
      API.intentions.getMyIntentions(),
    ])
      .then(([intRes, traitRes, intentRes]) => {
        if (!isMounted) return;
        const ints = intRes.interest_ids || [];
        setSavedInterests(ints);
        setSavedTraits(traitRes.trait_ids || []);
        setSavedIntentions(intentRes.intention_ids || []);
        onInterestsChange?.(ints);
      })
      .catch(() => {
        if (isMounted) setPreloadFailed(true);
      });

    return () => {
      isMounted = false;
    };
  }, [reloadAttempt]);

  // 1. Interests Handlers
  const handleInterestsNext = async (selected: string[]) => {
    setModuleError(null);
    try {
      await API.interests.setMyInterests(selected);
      setSavedInterests(selected);
      onInterestsChange?.(selected);
      setSubStage(2);
    } catch (err: any) {
      setModuleError(err.message || "ინტერესების შენახვა ვერ მოხერხდა.");
    }
  };

  // 2. Personality Handlers
  const handlePersonalityNext = async (selected: string[]) => {
    setModuleError(null);
    try {
      await API.personality.setMyTraits(selected);
      setSavedTraits(selected);
      setSubStage(3);
    } catch (err: any) {
      setModuleError(err.message || "ხასიათის თვისებების შენახვა ვერ მოხერხდა.");
    }
  };

  // 3. Intentions Handlers
  const handleIntentionsNext = async (selected: string[]) => {
    setModuleError(null);
    try {
      await API.intentions.setMyIntentions(selected);
      setSavedIntentions(selected);
      clearPersistedSubStage();
      onComplete();
    } catch (err: any) {
      setModuleError(err.message || "მიზნების შენახვა ვერ მოხერხდა.");
    }
  };

  // Exit all remaining optional stages immediately
  const handleSkipAll = () => {
    setModuleError(null);
    clearPersistedSubStage();
    onComplete();
  };

  return (
    <div className="onboarding-v3-enrichment-container">
      {preloadFailed && (
        <div className="onboarding-v3-alert" role="alert">
          <span className="onboarding-v3-alert-icon">⚠️</span>
          <span>არსებული არჩევანის ჩატვირთვა ვერ მოხერხდა. სცადე ხელახლა, რათა წინა მონაცემები არ გადაიფაროს.</span>
          <button type="button" onClick={() => setReloadAttempt((v) => v + 1)}>ხელახლა ცდა</button>
        </div>
      )}
      {moduleError && (
        <div className="onboarding-v3-alert" role="alert">
          <span className="onboarding-v3-alert-icon">⚠️</span>
          <span>{moduleError}</span>
        </div>
      )}

      {/* Sub-stage Indicator Pills */}
      <div className="onboarding-v3-substeps-indicator" aria-label="პროფილის შევსების ქვესაფეხურები">
        <button
          type="button"
          onClick={() => setSubStage(1)}
          className={`onboarding-v3-substep-tab ${subStage === 1 ? "active" : "done"}`}
        >
          <span>1. ინტერესები</span>
          {savedInterests.length > 0 && <span className="substep-badge">{savedInterests.length}</span>}
        </button>

        <button
          type="button"
          onClick={() => setSubStage(2)}
          className={`onboarding-v3-substep-tab ${subStage === 2 ? "active" : subStage > 2 ? "done" : ""}`}
        >
          <span>2. ხასიათი</span>
          {savedTraits.length > 0 && <span className="substep-badge">{savedTraits.length}</span>}
        </button>

        <button
          type="button"
          onClick={() => setSubStage(3)}
          className={`onboarding-v3-substep-tab ${subStage === 3 ? "active" : ""}`}
        >
          <span>3. რას ვეძებ</span>
          {savedIntentions.length > 0 && <span className="substep-badge">{savedIntentions.length}</span>}
        </button>
      </div>

      {subStage === 1 && (
        <InterestsStep
          selectedIds={savedInterests}
          onNext={handleInterestsNext}
          onSkipAll={handleSkipAll}
          onBack={onBackToStep5}
        />
      )}

      {subStage === 2 && (
        <PersonalityStep
          selectedIds={savedTraits}
          onNext={handlePersonalityNext}
          onSkipAll={handleSkipAll}
          onBack={() => setSubStage(1)}
        />
      )}

      {subStage === 3 && (
        <IntentionsStep
          selectedIds={savedIntentions}
          onNext={handleIntentionsNext}
          onSkipAll={handleSkipAll}
          onBack={() => setSubStage(2)}
        />
      )}
    </div>
  );
};
