import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROUTES_PATH = path.resolve(__dirname, "../AppRoutes.tsx");

test("internal QA, lab, and debug routes are strictly gated behind ENABLE_INTERNAL_ROUTES", () => {
  const source = fs.readFileSync(APP_ROUTES_PATH, "utf-8");

  assert.match(
    source,
    /const\s+ENABLE_INTERNAL_ROUTES\s*=\s*import\.meta\.env\.DEV\s*\|\|\s*import\.meta\.env\.VITE_ENABLE_INTERNAL_ROUTES\s*===\s*"true"/
  );

  const gateMatch = source.match(/\{ENABLE_INTERNAL_ROUTES\s*&&\s*\(\s*<>([\s\S]*?)<\/>\s*\)\}/);
  assert.ok(gateMatch, "Expected {ENABLE_INTERNAL_ROUTES && (<>...</>)} block in AppRoutes.tsx");

  const gatedBlock = gateMatch[1];
  const outsideBlock = source.replace(gateMatch[0], "");

  const internalPaths = [
    "/visual-lab",
    "/__lab",
    "/__debug/backend-audit",
    "/__lab/backend-audit",
    "/debug/backend-audit",
    "/smoke-test",
    "/ux-test",
    "/content-inspector",
    "/inspector",
  ];

  for (const routePath of internalPaths) {
    assert.ok(gatedBlock.includes(`path="${routePath}"`), `${routePath} must live inside ENABLE_INTERNAL_ROUTES`);
    assert.ok(!outsideBlock.includes(`path="${routePath}"`), `${routePath} must never be mounted unconditionally`);
  }
});
