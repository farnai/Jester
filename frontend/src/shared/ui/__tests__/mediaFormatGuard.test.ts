import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mediaTokens } from "../../../ui/tokens/media.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_DIR = path.resolve(__dirname, "../../..");

describe("Canonical Media & Image Format Design System Guard", () => {
  it("defines the canonical 3:4 portrait and 1:1 avatar tokens", () => {
    assert.equal(mediaTokens.ratios.portrait, "3 / 4");
    assert.equal(mediaTokens.ratios.avatar, "1 / 1");
    assert.equal(mediaTokens.focalPoint.portrait, "center 20%");
    assert.equal(mediaTokens.delivery.maxGallerySlots, 6);
  });

  it("exposes --jester-media-* tokens in src/index.css", () => {
    const indexCss = fs.readFileSync(path.join(SRC_DIR, "index.css"), "utf-8");
    assert.match(indexCss, /--jester-media-ratio-portrait:\s*3\s*\/\s*4\s*;/);
    assert.match(indexCss, /--jester-media-ratio-avatar:\s*1\s*\/\s*1\s*;/);
    assert.match(indexCss, /--jester-media-focal-portrait:\s*center\s+20%\s*;/);
  });

  it("enforces --jester-media-ratio-portrait without mixed photo ratios on active portrait surfaces", () => {
    const portraitStylesheets = [
      "modules/discover/discovery.css",
      "modules/people/social-profile.css",
      "modules/people/person-profile.css",
      "modules/home/homeRebuild.css",
    ];

    const forbiddenRatioPattern = /aspect-ratio:\s*(?:4\s*\/\s*5|4\s*\/\s*4\.5|4\s*\/\s*4|4\s*\/\s*3)\b/;

    for (const relPath of portraitStylesheets) {
      const content = fs.readFileSync(path.join(SRC_DIR, relPath), "utf-8");
      assert.match(
        content,
        /var\(--jester-media-ratio-portrait\)/,
        `${relPath} must use var(--jester-media-ratio-portrait)`
      );
      assert.match(
        content,
        /var\(--jester-media-focal-portrait\)/,
        `${relPath} must use var(--jester-media-focal-portrait)`
      );
      assert.doesNotMatch(
        content,
        forbiddenRatioPattern,
        `${relPath} contains drifted portrait aspect-ratio outside JESTER Media Standard v1`
      );
    }

    const socialProfileCss = fs.readFileSync(
      path.join(SRC_DIR, "modules/people/social-profile.css"),
      "utf-8"
    );
    assert.doesNotMatch(
      socialProfileCss,
      /\.social-thumbnails\s+button\s*\{[^}]*aspect-ratio:\s*1\b/s,
      "Gallery thumbnails in social-profile.css must use 3:4 portrait, not 1:1 cubes"
    );

    const homeRebuildCss = fs.readFileSync(
      path.join(SRC_DIR, "modules/home/homeRebuild.css"),
      "utf-8"
    );
    assert.match(
      homeRebuildCss,
      /\.home-hero-portrait-frame,\s*\.home-hero-portrait-frame\.is-initials\s*\{[^}]*aspect-ratio:\s*var\(--jester-media-ratio-portrait\)/s,
      "Hero photo and initials fallback must share the canonical 3:4 portrait aspect ratio"
    );
  });
});
