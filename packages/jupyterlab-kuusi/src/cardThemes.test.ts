import assert from "node:assert/strict";
import test from "node:test";

import {
  CARD_THEMES,
  CARD_THEME_PRESETS,
  cardThemePreset,
  cardThemeSwatch,
  isCardTheme,
} from "./cardThemes";

test("every theme name has a preset, and only those are themes", () => {
  for (const theme of CARD_THEMES) {
    assert.ok(CARD_THEME_PRESETS[theme], theme);
    assert.equal(isCardTheme(theme), true);
  }
  assert.equal(isCardTheme("neon"), false);
  assert.equal(isCardTheme(undefined), false);
});

test("a preset is a copy: editing it cannot change the theme", () => {
  const copy = cardThemePreset("paper");
  copy.cardColor = "#000000";
  assert.equal(CARD_THEME_PRESETS.paper.cardColor, "#fffdf7");
});

test("themes differ from each other where it matters", () => {
  const faces = new Set(CARD_THEMES.map((t) => CARD_THEME_PRESETS[t].cardColor));
  assert.ok(faces.size >= 5);
  assert.equal(CARD_THEME_PRESETS.mono.cardRadius, 0);
  assert.equal(CARD_THEME_PRESETS.mono.cardShadow, "none");
});

test("a thumbnail paints the desk color of a theme's preset, or its own color", () => {
  assert.equal(cardThemeSwatch("night").desk, "#121314");
  assert.equal(cardThemeSwatch("mono").desk, "#f2f2f2");
  assert.equal(cardThemeSwatch("paper").face, "#fffdf7");
});
