/**
 * Card themes: a name for a handful of settings that go together — the desk,
 * the card's face, its border and corners, the front's color and the back's
 * text color and font. Picking one writes those settings; changing any of
 * them afterwards leaves the theme name but marks it "customized" (the dot on
 * the Theme menu), as in the other views.
 */
import type { ArticleBackground } from "./articleSettings";
import type { CardShadowWeight } from "./cardModel";
import type { MindMapFont } from "./fontToolbar";

// Type-only imports above: this file stays free of the DOM-bound settings
// modules, so it can be tested in plain Node. The defaults it needs are
// repeated here (DEFAULT_TEXT_FONT, and no text color).
const DEFAULT_FONT: MindMapFont = "arial";

export const CARD_THEMES = [
  "classic",
  "paper",
  "night",
  "sepia",
  "forest",
  "ocean",
  "mono",
] as const;

export type CardTheme = (typeof CARD_THEMES)[number];

export const isCardTheme = (value: unknown): value is CardTheme =>
  typeof value === "string" && (CARD_THEMES as readonly string[]).includes(value);

/** The settings a theme sets. Empty strings follow JupyterLab's own colors. */
export type CardThemePreset = {
  /** Desk preset behind the deck, and an exact color that overrides it. */
  background: ArticleBackground;
  backgroundColor: string;
  /** The card's face (empty: JupyterLab's layout color). */
  cardColor: string;
  cardBorderColor: string;
  cardBorderWidth: number;
  cardRadius: number;
  cardShadow: CardShadowWeight;
  /** The front's text color (empty: inherit). */
  frontColor: string;
  /** The back's text color (empty: the default) and font. */
  color: string;
  font: MindMapFont;
};

export const CARD_THEME_PRESETS: Record<CardTheme, CardThemePreset> = {
  classic: {
    background: "theme",
    backgroundColor: "",
    cardColor: "",
    cardBorderColor: "",
    cardBorderWidth: 1,
    cardRadius: 12,
    cardShadow: "normal",
    frontColor: "",
    color: "",
    font: DEFAULT_FONT,
  },
  paper: {
    background: "paper",
    backgroundColor: "",
    cardColor: "#fffdf7",
    cardBorderColor: "#d8cdb6",
    cardBorderWidth: 1,
    cardRadius: 4,
    cardShadow: "light",
    frontColor: "#3b3225",
    color: "#4a3f30",
    font: "georgia",
  },
  night: {
    background: "ink",
    backgroundColor: "",
    cardColor: "#1f2125",
    cardBorderColor: "#3a3d44",
    cardBorderWidth: 1,
    cardRadius: 14,
    cardShadow: "strong",
    frontColor: "#f2f2f4",
    color: "#d9dadf",
    font: DEFAULT_FONT,
  },
  sepia: {
    background: "sepia",
    backgroundColor: "",
    cardColor: "#f7edd8",
    cardBorderColor: "#d4bf98",
    cardBorderWidth: 1,
    cardRadius: 10,
    cardShadow: "light",
    frontColor: "#4a3b27",
    color: "#5a4a35",
    font: "georgia",
  },
  forest: {
    background: "eye-care",
    backgroundColor: "",
    cardColor: "#f6fbf2",
    cardBorderColor: "#9db98f",
    cardBorderWidth: 1,
    cardRadius: 14,
    cardShadow: "normal",
    frontColor: "#1f4d2c",
    color: "#2b4733",
    font: DEFAULT_FONT,
  },
  ocean: {
    background: "mist",
    backgroundColor: "",
    cardColor: "#ffffff",
    cardBorderColor: "#9fb6cf",
    cardBorderWidth: 1,
    cardRadius: 16,
    cardShadow: "normal",
    frontColor: "#17406b",
    color: "#2a3f55",
    font: DEFAULT_FONT,
  },
  mono: {
    background: "theme",
    backgroundColor: "#f2f2f2",
    cardColor: "#ffffff",
    cardBorderColor: "#111111",
    cardBorderWidth: 2,
    cardRadius: 0,
    cardShadow: "none",
    frontColor: "#111111",
    color: "#111111",
    font: DEFAULT_FONT,
  },
};

export const cardThemePreset = (theme: CardTheme): CardThemePreset => ({
  ...CARD_THEME_PRESETS[theme],
});

/** The desk presets' colors (cards.css), for the theme thumbnails. */
const DESK_PRESET_COLORS: Record<ArticleBackground, string> = {
  theme: "#f5f5f5",
  paper: "#ebe4d6",
  newspaper: "#e4d8bc",
  "eye-care": "#dfe8d6",
  ink: "#121314",
  sepia: "#e8d9c0",
  mist: "#dce3ea",
};

/** What a theme's thumbnail paints: the desk and the card on it. */
export const cardThemeSwatch = (
  theme: CardTheme,
): {
  desk: string;
  face: string;
  border: string;
  borderWidth: number;
  radius: number;
  text: string;
} => {
  const preset = CARD_THEME_PRESETS[theme];
  return {
    desk: preset.backgroundColor || DESK_PRESET_COLORS[preset.background],
    face: preset.cardColor || "#ffffff",
    border: preset.cardBorderColor || "#cfcfcf",
    borderWidth: Math.max(1, preset.cardBorderWidth),
    radius: Math.min(6, preset.cardRadius / 2),
    text: preset.frontColor || "#333333",
  };
};
