import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_DIR = path.resolve(__dirname, "../../..");

test("BirthDataOnboardingPage initializes precision unset and syncs interests after Step 6", () => {
  const pageSrc = fs.readFileSync(
    path.join(SRC_DIR, "modules/onboarding/BirthDataOnboardingPage.tsx"),
    "utf-8"
  );
  const birthTimeSrc = fs.readFileSync(
    path.join(SRC_DIR, "modules/onboarding/steps/BirthTimeStep.tsx"),
    "utf-8"
  );
  const enrichmentSrc = fs.readFileSync(
    path.join(SRC_DIR, "modules/onboarding/steps/ProfileEnrichmentModule.tsx"),
    "utf-8"
  );

  // Must not silently default to "exact" / "12:00"
  assert.match(pageSrc, /useState<BirthTimePrecision\s*\|\s*"">\(""\)/);
  assert.ok(!pageSrc.includes('useState<string>("12:00")'));
  assert.ok(!birthTimeSrc.includes('setBirthTime("12:00")'));

  // Must sync selectedInterests after Step 6 enrichment completes
  assert.match(pageSrc, /onInterestsChange=\{setSelectedInterests\}/);
  assert.match(pageSrc, /API\.interests\.getMyInterests\(\)/);

  // ProfileEnrichmentModule must persist subStage & surface preload errors instead of silencing to []
  assert.match(enrichmentSrc, /jester:onboarding:substage:/);
  assert.match(enrichmentSrc, /setPreloadFailed\(true\)/);
});

test("ProtectedRoute preserves query string when redirecting / to /auth/register", () => {
  const src = fs.readFileSync(path.join(SRC_DIR, "navigation/ProtectedRoute.tsx"), "utf-8");
  assert.match(src, /\/auth\/register\$\{location\.search\}/);
});

test("AppShell and NotificationsPage share notifications React Query cache key", () => {
  const shellSrc = fs.readFileSync(path.join(SRC_DIR, "shared/AppShell.tsx"), "utf-8");
  const notifSrc = fs.readFileSync(
    path.join(SRC_DIR, "modules/notifications/NotificationsPage.tsx"),
    "utf-8"
  );

  assert.match(shellSrc, /queryKey:\s*\['notifications',\s*user\?\.id\]/);
  assert.match(shellSrc, /invalidateQueries\(\{\s*queryKey:\s*\['notifications',\s*user\.id\]\s*\}\)/);
  assert.match(notifSrc, /queryKey:\s*\["notifications",\s*user\?\.id\]/);
  assert.ok(!notifSrc.includes('navigate("/self/astrology")'));
});
