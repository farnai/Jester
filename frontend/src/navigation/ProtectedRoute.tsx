import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../core/auth/useAuth";
import { LoadingState } from "../shared/StatusState";

export const ProtectedRoute: React.FC<{
  children: React.ReactElement;
  requireOnboardingComplete?: boolean;
  requireBirthData?: boolean;
}> = ({ children, requireOnboardingComplete, requireBirthData }) => {
  const { user, isLoading, onboardingCompleted, profileError, refreshProfile, signOut } = useAuth();
  const location = useLocation();
  const mustBeComplete = requireOnboardingComplete ?? requireBirthData ?? true;

  if (isLoading) {
    return <LoadingState message="სესიის აღდგენა / Restoring session..." />;
  }

  if (!user) {
    // If visitor lands on root without auth, direct to public landing & registration (preserving campaign UTM params)
    if (location.pathname === "/") {
      return <Navigate to={`/auth/register${location.search}`} replace />;
    }
    // Deep links retain 'from' redirect to Login
    return <Navigate to="/auth/login" state={{ from: location }} replace />;
  }

  if (profileError) {
    return <div role="alert">
      <p>{profileError}</p>
      <button onClick={() => { void refreshProfile(); }}>ხელახლა ცდა</button>
      <button onClick={() => { void signOut().catch(() => {}); }}>გამოსვლა</button>
    </div>;
  }

  // If user has not completed onboarding and tries to access authenticated main app
  if (mustBeComplete && !onboardingCompleted) {
    if (!location.pathname.startsWith("/onboarding")) {
      return <Navigate to="/onboarding" replace />;
    }
  }

  // If user has already completed onboarding and tries to access onboarding routes
  if (!mustBeComplete && onboardingCompleted && location.pathname.startsWith("/onboarding")) {
    return <Navigate to="/" replace />;
  }

  return children;
};
