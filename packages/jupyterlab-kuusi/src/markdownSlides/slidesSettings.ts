import type { ISettingRegistry } from "@jupyterlab/settingregistry";
import type { JSONValue } from "@lumino/coreutils";

import {
  DEFAULT_TEXT_FONT,
  mindMapFontFamilyCss,
  normalizeBodyFontSizePx,
  nearestHeadingStep,
  normalizeCodeFontSize,
  type CodeFontSize,
  type BodyFontSizePx,
  type MindMapFont,
  type MindMapFontSize,
  migrateFont,
} from "../fontToolbar";
import {
  CODE_BORDER_RANGE,
  CODE_RADIUS_RANGE,
  CODE_WIDTH_RANGE,
  HEADING_LEVELS,
  IMAGE_BORDER_RANGE,
  IMAGE_RADIUS_RANGE,
  IMAGE_SCALE_RANGE,
  LETTER_SPACING_RANGE,
  PARAGRAPH_INDENT_RANGE,
  PARAGRAPH_SPACING_RANGE,
  headingId,
  isCodeStyle,
  isImageAlign,
  isImageBorderStyle,
  isImageWidth,
  isImageWrap,
  isLinkStyle,
  isParagraphAlign,
  isTextAlign,
  isTypographyColor,
  isTypographyFont,
  makeHeadingStyle,
  migrateLetterSpacingToPt,
  migrateParagraphMeasureToPt,
  normalizeHeadingStyles,
  normalizeInRange,
  type CodeFont,
  type CodeStyle,
  type CodeTheme,
  type HeadingStyles,
  type ImageAlign,
  type ImageBorderStyle,
  type ImageWidth,
  type ImageWrap,
  type LinkStyle,
  type NumberRange,
  type ParagraphAlign,
  type TextAlign,
} from "../typographySettings";
import {
  DEFAULT_CODE_FONT,
  DEFAULT_CODE_FONT_SIZE,
  DEFAULT_CODE_THEME,
  applyCodeAppearance,
  isCodeFont,
  isCodeTheme,
} from "../codeThemes";
import {
  DEFAULT_TABLE_APPEARANCE,
  DEFAULT_TABLE_BORDER_WIDTH,
  DEFAULT_TABLE_STYLE,
  DEFAULT_TABLE_TRANSPARENCY,
  TABLE_BORDER_RANGE,
  TABLE_TRANSPARENCY_RANGE,
  TABLE_WIDTH_RANGE,
  applyTableAppearance,
  isTableAlign,
  isTableColumnWidth,
  isTableStyle,
  type TableAlign,
  type TableColumnWidth,
  type TableStyle,
} from "../tableSettings";
import {
  DEFAULT_BLOCKQUOTE_WEIGHT,
  DEFAULT_HR_WEIGHT,
  DEFAULT_HR_STYLE,
  DEFAULT_HR_THICKNESS,
  HR_THICKNESS_RANGE,
  isRuleLineStyle,
  type RuleLineStyle,
  DEFAULT_LIST_STYLE,
  applyElementChromeAppearance,
  isListStyle,
  isRuleWeight,
  type ListStyle,
  type RuleWeight,
} from "../elementChromeSettings";
import type { MarkdownSlideSplitMode } from "./splitMarkdownSlides";
import {
  isSlidesHeaderSource,
  type SlidesHeaderSource,
} from "./slidesHeader";
import {
  isPageNumberStart,
  type PageNumberStart,
} from "../pageNumberStart";

export type { SlidesHeaderSource } from "./slidesHeader";
export { isSlidesHeaderSource } from "./slidesHeader";
export type { PageNumberStart } from "../pageNumberStart";

export const SLIDES_SETTINGS_PLUGIN_ID = "jupyterlab-kuusi:markdown-slides";

export const isSlidesTheme = (value: unknown): value is SlidesTheme =>
  value === "classic" ||
  value === "night" ||
  value === "forest" ||
  value === "ocean" ||
  value === "slate" ||
  value === "paper" ||
  value === "metropolis" ||
  value === "madrid" ||
  value === "berlin" ||
  value === "copenhagen" ||
  value === "singapore";

export type SlidesTheme =
  | "classic"
  | "night"
  | "forest"
  | "ocean"
  | "slate"
  | "paper"
  | "metropolis"
  | "madrid"
  | "berlin"
  | "copenhagen"
  | "singapore";

export type SlidesRatio = "16:9" | "4:3" | "1:1";

export type SlidesPadding = "compact" | "normal" | "loose";

/** Preset padding on every side, in px (matches the old rem steps at 16px root). */
export const SLIDES_PADDING_PRESET_PX: Record<SlidesPadding, number> = {
  compact: 20,
  normal: 32,
  loose: 44,
};

/** Custom horizontal / vertical padding range (px). */
export const SLIDES_PADDING_RANGE: NumberRange = { min: 0, max: 96, step: 2 };

export type SlidesContentAlign = "top" | "center" | "bottom";

/** Horizontal alignment on the title page; "auto" keeps the theme's own. */
export type SlidesTitleAlign = "auto" | "left" | "center" | "right";

export const isSlidesTitleAlign = (value: unknown): value is SlidesTitleAlign =>
  value === "auto" || value === "left" || value === "center" || value === "right";

/** On-slide footer page number format (not the under-stage nav counter). */
export type SlidesPageNumberStyle = "page" | "page-of-total" | "dash";

export type SlidesFont = MindMapFont;
export type SlidesFontSize = BodyFontSizePx;

export const SLIDES_CHROME_FONT_SIZE_RANGE: NumberRange = { min: 8, max: 32, step: 1 };
export const SLIDES_HEADER_HEIGHT_RANGE: NumberRange = { min: 20, max: 80, step: 2 };
export const SLIDES_FOOTER_RULE_RANGE: NumberRange = { min: 0, max: 6, step: 1 };
export const SLIDES_PROGRESS_HEIGHT_RANGE: NumberRange = { min: 1, max: 16, step: 1 };
export const SLIDES_CHROME_OPACITY_RANGE: NumberRange = { min: 10, max: 100, step: 5 };

export const SLIDES_LINE_HEIGHT_RANGE: NumberRange = {
  min: 0.9,
  max: 2.4,
  step: 0.05,
};

export type SlidesSettings = {
  theme: SlidesTheme;
  ratio: SlidesRatio;
  splitMode: MarkdownSlideSplitMode;
  padding: SlidesPadding;
  /** Left / right padding inside the stage, in px. */
  paddingX: number;
  /** Top / bottom padding inside the stage, in px. */
  paddingY: number;
  /** Title-page top padding, in px (independent of body slides). */
  titlePaddingTop: number;
  /** Title-page right padding, in px. */
  titlePaddingRight: number;
  /** Title-page bottom padding, in px. */
  titlePaddingBottom: number;
  /** Title-page left padding, in px. */
  titlePaddingLeft: number;
  /** Title page: the heading (and its rule). */
  titleAlign: SlidesTitleAlign;
  /** Title page: everything under the heading (author, date, body). */
  titleBodyAlign: SlidesTitleAlign;
  contentAlign: SlidesContentAlign;
  font: SlidesFont;
  fontSize: SlidesFontSize;
  lineHeight: number;
  letterSpacing: number;
  /** Empty string follows the theme foreground. */
  textColor: string;
  /** Empty inherits body text color for bold. */
  strongColor: string;
  /** Margin between paragraphs and list items, in pt. */
  paragraphSpacing: number;
  paragraphIndent: number;
  paragraphAlign: ParagraphAlign;
  linkStyle: LinkStyle;
  /** Per-level heading styles; the default font follows the body font. */
  headers: HeadingStyles;
  /** Empty string follows the theme accent. */
  accentColor: string;
  showNavButtons: boolean;
  showPageNumber: boolean;
  /** On-slide footer page label: `3`, `3 / 12`, or `3 – 12`. */
  pageNumberStyle: SlidesPageNumberStyle;
  /** Horizontal placement of the on-slide page number. */
  pageNumberAlign: TextAlign;
  /** Number from the first slide, or skip the first and start on slide 2. */
  pageNumberStart: PageNumberStart;
  showHeader: boolean;
  /** Show the header from the first slide, or skip slide 1. */
  headerStart: PageNumberStart;
  /** Heading level or custom text for the in-stage header bar. */
  headerSource: SlidesHeaderSource;
  /** Used when headerSource is "custom". */
  headerCustomText: string;
  /** Header bar height in px. */
  headerHeight: number;
  /** Header font; empty follows the slide font. */
  headerFont: SlidesFont | "";
  /** Header text size in px. */
  headerFontSize: number;
  /**
   * Deprecated single footer template. Migrated into {@link footerLeftText}
   * when the three-slot fields are absent.
   */
  footerText: string;
  /** Left footer template; supports slide tokens. */
  footerLeftText: string;
  /** Center footer template; supports slide tokens. */
  footerCenterText: string;
  /** Right footer template; supports slide tokens. */
  footerRightText: string;
  /** Footer font; empty follows the slide font. */
  footerFont: SlidesFont | "";
  /** Footer text size in px. */
  footerFontSize: number;
  /** Header bar color; empty follows the accent color. */
  headerColor: string;
  /** Header text color; empty is white. */
  headerTextColor: string;
  /** Header bar opacity, % (10–100). */
  headerOpacity: number;
  /** Footer divider line thickness in px (0 hides it). */
  footerRuleWidth: number;
  /** Footer text color; empty follows the theme. */
  footerColor: string;
  /** Footer strip background; empty is transparent. */
  footerBackground: string;
  /** Footer opacity, % (10–100). */
  footerOpacity: number;
  showFooter: boolean;
  /** Show the footer from the first slide, or skip slide 1. */
  footerStart: PageNumberStart;
  /** Progress bar thickness in px. */
  progressHeight: number;
  /** Progress bar color; empty follows the accent color. */
  progressColor: string;
  /** Progress bar opacity, % (10–100). */
  progressOpacity: number;
  /** Soft glow under the progress bar. */
  progressShadow: boolean;
  showProgress: boolean;
  stageShadow: boolean;
  /** Stage corner radius in px (0 = sharp / Beamer-like). */
  stageRadius: number;
  codeStyle: CodeStyle;
  codeTheme: CodeTheme;
  codeFont: CodeFont;
  codeFontSize: CodeFontSize;
  /** Draw a bordered frame around fenced code blocks. */
  codeFrame: boolean;
  /** Empty string follows the theme code border color. */
  codeFrameColor: string;
  /** Border radius in px. */
  codeFrameRadius: number;
  /** Border stroke width in px. */
  codeFrameBorder: number;
  /** Code block max-width as percent of the slide content. */
  codeFrameWidth: number;
  tableStyle: TableStyle;
  tableBorderWidth: number;
  /** Table cell fill transparency in percent (100 = see-through). */
  tableTransparency: number;
  tableHeaderRowBold: boolean;
  tableHeaderColumnBold: boolean;
  tableHeaderRowAlign: TableAlign;
  tableHeaderColumnAlign: TableAlign;
  tableColumnWidth: TableColumnWidth;
  tableWidth: number;
  /** Table text size as a percentage of slide body text (60–100). */
  tableFontPercent: number;
  listStyle: ListStyle;
  blockquoteWeight: RuleWeight;
  hrWeight: RuleWeight;
  hrThickness: number;
  hrColor: string;
  hrStyle: RuleLineStyle;
  codeBackground: string;
  blockquoteBackground: string;
  blockquoteColor: string;
  blockquoteBarColor: string;
  imageWidth: ImageWidth;
  imageAlign: ImageAlign;
  imageWrap: ImageWrap;
  imageBorderStyle: ImageBorderStyle;
  imageBorderWidth: number;
  imageBorderColor: string;
  imageRadius: number;
  imageScale: number;
  showTextCount: boolean;
  showPageCount: boolean;
  showFileSize: boolean;
  /** Speaker-notes strip font; empty follows the slide font. */
  noteFont: SlidesFont | "";
  /** Speaker-notes strip text size in px. */
  noteFontSize: number;
  /** Speaker-notes strip text color; empty follows the theme. */
  noteColor: string;
  /** Speaker-notes strip background; empty uses the theme's own panel shade. */
  noteBackground: string;
  /** Speaker-notes strip border style. */
  noteBorderStyle: ImageBorderStyle;
  /** Speaker-notes strip border width in px. */
  noteBorderWidth: number;
  /** Speaker-notes strip border color; empty follows the theme accent. */
  noteBorderColor: string;
  /** Soft drop shadow under the speaker-notes strip. */
  noteShadow: boolean;
  /** Speaker-notes strip opacity, % (10–100). */
  noteOpacity: number;
  /** Speaker-notes strip corner radius in px. */
  noteRadius: number;
};

/** Heading sizes are relative to the slide body size (which tracks the stage). */
const SLIDES_HEADING_SIZE_EM: Record<MindMapFontSize, string> = {
  xxs: "0.9em",
  xs: "1em",
  sm: "1.1em",
  md: "1.2em",
  lg: "1.35em",
  xl: "1.75em",
  xxl: "2.1em",
};

const slidesHeadings = (
  font: SlidesFont,
  align: TextAlign,
  h1: MindMapFontSize,
  h2: MindMapFontSize,
): HeadingStyles => ({
  h1: makeHeadingStyle({ font, align, fontSize: h1 }),
  h2: makeHeadingStyle({ font, align, fontSize: h2 }),
  h3: makeHeadingStyle({ font, align: "left", fontSize: "md" }),
  h4: makeHeadingStyle({ font, align: "left", fontSize: "sm" }),
  h5: makeHeadingStyle({ font, align: "left", fontSize: "xs" }),
  h6: makeHeadingStyle({ font, align: "left", fontSize: "xxs" }),
});

/**
 * Layout / typography / chrome stamped when selecting a Slides theme.
 * Ratio, split mode, code palette, and image chrome stay per-user.
 */
type SlidesThemeChrome = Pick<
  SlidesSettings,
  | "padding"
  | "contentAlign"
  | "font"
  | "fontSize"
  | "lineHeight"
  | "letterSpacing"
  | "textColor"
  | "strongColor"
  | "paragraphSpacing"
  | "paragraphIndent"
  | "paragraphAlign"
  | "linkStyle"
  | "headers"
  | "accentColor"
  | "showHeader"
  | "showFooter"
  | "showProgress"
  | "showPageNumber"
  | "stageShadow"
  | "stageRadius"
  | "codeStyle"
>;

export const SLIDES_THEME_PRESETS: Record<SlidesTheme, SlidesThemeChrome> = {
  classic: {
    padding: "normal",
    contentAlign: "top",
    font: "notebook",
    fontSize: 14,
    lineHeight: 1.45,
    letterSpacing: 0,
    textColor: "",
    strongColor: "",
    paragraphSpacing: 5,
    paragraphIndent: 0,
    paragraphAlign: "left",
    linkStyle: "default",
    headers: slidesHeadings("notebook", "left", "xl", "lg"),
    accentColor: "",
    showHeader: true,
    showFooter: true,
    showProgress: false,
    showPageNumber: true,
    stageShadow: true,
    stageRadius: 10,
    codeStyle: "muted",
  },
  night: {
    padding: "loose",
    contentAlign: "center",
    font: "arial",
    fontSize: 16,
    lineHeight: 1.5,
    letterSpacing: 0.2,
    textColor: "",
    strongColor: "",
    paragraphSpacing: 8,
    paragraphIndent: 0,
    paragraphAlign: "left",
    linkStyle: "accent",
    headers: slidesHeadings("arial", "left", "xxl", "xl"),
    accentColor: "",
    showHeader: false,
    showFooter: true,
    showProgress: false,
    showPageNumber: true,
    stageShadow: true,
    stageRadius: 10,
    codeStyle: "contrast",
  },
  forest: {
    padding: "normal",
    contentAlign: "top",
    font: "georgia",
    fontSize: 15,
    lineHeight: 1.55,
    letterSpacing: 0.15,
    textColor: "",
    strongColor: "",
    paragraphSpacing: 7,
    paragraphIndent: 0,
    paragraphAlign: "left",
    linkStyle: "underline",
    headers: slidesHeadings("georgia", "left", "xl", "lg"),
    accentColor: "",
    showHeader: true,
    showFooter: true,
    showProgress: false,
    showPageNumber: true,
    stageShadow: true,
    stageRadius: 10,
    codeStyle: "muted",
  },
  ocean: {
    padding: "normal",
    contentAlign: "center",
    font: "arial",
    fontSize: 14,
    lineHeight: 1.45,
    letterSpacing: 0.1,
    textColor: "",
    strongColor: "",
    paragraphSpacing: 6,
    paragraphIndent: 0,
    paragraphAlign: "left",
    linkStyle: "accent",
    headers: slidesHeadings("arial", "center", "xxl", "xl"),
    accentColor: "",
    showHeader: false,
    showFooter: true,
    showProgress: true,
    showPageNumber: true,
    stageShadow: true,
    stageRadius: 10,
    codeStyle: "contrast",
  },
  slate: {
    padding: "compact",
    contentAlign: "top",
    font: "arial",
    fontSize: 14,
    lineHeight: 1.4,
    letterSpacing: 0,
    textColor: "",
    strongColor: "",
    paragraphSpacing: 4,
    paragraphIndent: 0,
    paragraphAlign: "left",
    linkStyle: "accent",
    headers: slidesHeadings("arial", "left", "xl", "lg"),
    accentColor: "",
    showHeader: true,
    showFooter: false,
    showProgress: true,
    showPageNumber: true,
    stageShadow: false,
    stageRadius: 0,
    codeStyle: "contrast",
  },
  paper: {
    padding: "loose",
    contentAlign: "top",
    font: "georgia",
    fontSize: 15,
    lineHeight: 1.6,
    letterSpacing: 0.3,
    textColor: "",
    strongColor: "",
    paragraphSpacing: 9,
    paragraphIndent: 0,
    paragraphAlign: "left",
    linkStyle: "underline",
    headers: slidesHeadings("garamond", "left", "xl", "lg"),
    accentColor: "",
    showHeader: true,
    showFooter: true,
    showProgress: false,
    showPageNumber: true,
    stageShadow: true,
    stageRadius: 10,
    codeStyle: "plain",
  },
  metropolis: {
    padding: "compact",
    contentAlign: "top",
    // system-ui stands in for Metropolis's Fira Sans when Fira is unavailable.
    font: "system-ui",
    fontSize: 14,
    lineHeight: 1.35,
    letterSpacing: 0.02,
    textColor: "",
    strongColor: "",
    paragraphSpacing: 4,
    paragraphIndent: 0,
    paragraphAlign: "left",
    linkStyle: "accent",
    headers: slidesHeadings("system-ui", "left", "xxl", "xl"),
    accentColor: "",
    showHeader: true,
    showFooter: false,
    showProgress: true,
    showPageNumber: true,
    stageShadow: false,
    stageRadius: 0,
    codeStyle: "muted",
  },
  madrid: {
    padding: "normal",
    contentAlign: "top",
    font: "helvetica",
    fontSize: 14,
    lineHeight: 1.4,
    letterSpacing: 0,
    textColor: "",
    strongColor: "",
    paragraphSpacing: 5,
    paragraphIndent: 0,
    paragraphAlign: "left",
    linkStyle: "default",
    headers: slidesHeadings("helvetica", "left", "xl", "lg"),
    accentColor: "",
    showHeader: true,
    showFooter: true,
    showProgress: false,
    showPageNumber: true,
    stageShadow: true,
    stageRadius: 0,
    codeStyle: "muted",
  },
  berlin: {
    padding: "compact",
    contentAlign: "top",
    font: "arial",
    fontSize: 14,
    lineHeight: 1.4,
    letterSpacing: 0.1,
    textColor: "",
    strongColor: "",
    paragraphSpacing: 4,
    paragraphIndent: 0,
    paragraphAlign: "left",
    linkStyle: "accent",
    headers: slidesHeadings("arial", "left", "xl", "lg"),
    accentColor: "",
    showHeader: false,
    showFooter: true,
    showProgress: true,
    showPageNumber: true,
    stageShadow: false,
    stageRadius: 0,
    codeStyle: "contrast",
  },
  copenhagen: {
    padding: "loose",
    contentAlign: "top",
    font: "arial",
    fontSize: 14,
    lineHeight: 1.5,
    letterSpacing: 0.2,
    textColor: "",
    strongColor: "",
    paragraphSpacing: 7,
    paragraphIndent: 0,
    paragraphAlign: "left",
    linkStyle: "default",
    headers: slidesHeadings("arial", "left", "xl", "lg"),
    accentColor: "",
    showHeader: true,
    showFooter: true,
    showProgress: false,
    showPageNumber: true,
    stageShadow: false,
    stageRadius: 0,
    codeStyle: "plain",
  },
  singapore: {
    padding: "normal",
    contentAlign: "center",
    font: "arial",
    fontSize: 15,
    lineHeight: 1.4,
    letterSpacing: 0.05,
    textColor: "",
    strongColor: "",
    paragraphSpacing: 6,
    paragraphIndent: 0,
    paragraphAlign: "left",
    linkStyle: "accent",
    headers: slidesHeadings("arial", "center", "xxl", "xl"),
    accentColor: "",
    showHeader: true,
    showFooter: false,
    showProgress: true,
    showPageNumber: true,
    stageShadow: true,
    stageRadius: 0,
    codeStyle: "muted",
  },
};

export const slidesPaddingAxes = (
  padding: SlidesPadding,
): Pick<SlidesSettings, "padding" | "paddingX" | "paddingY"> => {
  const px = SLIDES_PADDING_PRESET_PX[padding];
  return { padding, paddingX: px, paddingY: px };
};

/** Which preset both axes currently match, or null when customized. */
export const matchingSlidesPaddingPreset = (
  paddingX: number,
  paddingY: number,
): SlidesPadding | null => {
  if (paddingX !== paddingY) {
    return null;
  }

  const entry = (
    Object.entries(SLIDES_PADDING_PRESET_PX) as Array<[SlidesPadding, number]>
  ).find(([, px]) => px === paddingX);

  return entry?.[0] ?? null;
};

export const slidesThemeChrome = (
  theme: SlidesTheme,
): SlidesThemeChrome & Pick<SlidesSettings, "paddingX" | "paddingY"> => {
  const chrome = SLIDES_THEME_PRESETS[theme];
  return { ...chrome, ...slidesPaddingAxes(chrome.padding) };
};

export const DEFAULT_SLIDES_SETTINGS: SlidesSettings = {
  theme: "classic",
  ratio: "16:9",
  splitMode: "auto",
  ...slidesThemeChrome("classic"),
  titlePaddingTop: 32,
  titlePaddingRight: 32,
  titlePaddingBottom: 32,
  titlePaddingLeft: 32,
  titleAlign: "auto",
  titleBodyAlign: "auto",
  showNavButtons: true,
  pageNumberStyle: "page-of-total",
  pageNumberAlign: "right",
  pageNumberStart: "first",
  headerStart: "first",
  headerSource: "h1",
  headerCustomText: "",
  headerHeight: 32,
  headerFont: "",
  headerFontSize: 13,
  footerFont: "",
  footerText: "",
  footerLeftText: "",
  footerCenterText: "",
  footerRightText: "",
  footerFontSize: 11,
  progressHeight: 3,
  progressColor: "",
  progressOpacity: 100,
  progressShadow: false,
  headerColor: "",
  headerTextColor: "",
  headerOpacity: 100,
  footerRuleWidth: 1,
  footerColor: "",
  footerBackground: "",
  footerOpacity: 100,
  footerStart: "first",
  codeTheme: DEFAULT_CODE_THEME,
  codeFont: DEFAULT_CODE_FONT,
  codeFontSize: DEFAULT_CODE_FONT_SIZE,
  codeFrame: true,
  codeFrameColor: "",
  codeFrameRadius: 8,
  codeFrameBorder: 1,
  codeFrameWidth: 100,
  tableStyle: DEFAULT_TABLE_STYLE,
  tableBorderWidth: DEFAULT_TABLE_BORDER_WIDTH,
  tableTransparency: DEFAULT_TABLE_TRANSPARENCY,
  tableHeaderRowBold: DEFAULT_TABLE_APPEARANCE.tableHeaderRowBold,
  tableHeaderColumnBold: DEFAULT_TABLE_APPEARANCE.tableHeaderColumnBold,
  tableHeaderRowAlign: DEFAULT_TABLE_APPEARANCE.tableHeaderRowAlign,
  tableHeaderColumnAlign: DEFAULT_TABLE_APPEARANCE.tableHeaderColumnAlign,
  tableColumnWidth: DEFAULT_TABLE_APPEARANCE.tableColumnWidth,
  tableWidth: DEFAULT_TABLE_APPEARANCE.tableWidth,
  tableFontPercent: 100,
  listStyle: DEFAULT_LIST_STYLE,
  blockquoteWeight: DEFAULT_BLOCKQUOTE_WEIGHT,
  hrWeight: DEFAULT_HR_WEIGHT,
  hrThickness: DEFAULT_HR_THICKNESS,
  hrColor: "",
  hrStyle: DEFAULT_HR_STYLE,
  codeBackground: "",
  blockquoteBackground: "",
  blockquoteColor: "",
  blockquoteBarColor: "",
  imageWidth: "wide",
  imageAlign: "center",
  imageWrap: "none",
  imageBorderStyle: "none",
  imageBorderWidth: 1,
  imageBorderColor: "",
  imageRadius: 0,
  imageScale: 100,
  showTextCount: false,
  showPageCount: false,
  showFileSize: false,
  noteFont: "",
  noteFontSize: 14,
  noteColor: "",
  noteBackground: "",
  noteBorderStyle: "none",
  noteBorderWidth: 1,
  noteBorderColor: "",
  noteShadow: false,
  noteOpacity: 100,
  noteRadius: 10,
};

/** Pre-0.3 `headingScale` (H1/H2 only) → per-level heading sizes. */
const LEGACY_HEADING_SCALE: Record<string, HeadingStyles> = {
  sm: slidesHeadings("notebook", "left", "lg", "md"),
  md: slidesHeadings("notebook", "left", "xl", "lg"),
  lg: slidesHeadings("notebook", "left", "xxl", "xl"),
};

/** Pre-0.3 `listDensity` → paragraph spacing (em). */
const LEGACY_LIST_DENSITY: Record<string, number> = {
  compact: 3,
  normal: 5,
  loose: 8,
};

const isRatio = (value: unknown): value is SlidesRatio =>
  value === "16:9" || value === "4:3" || value === "1:1";

const isSplitMode = (value: unknown): value is MarkdownSlideSplitMode =>
  value === "auto" || value === "rules" || value === "headings";

const isPadding = (value: unknown): value is SlidesPadding =>
  value === "compact" || value === "normal" || value === "loose";

const isContentAlign = (value: unknown): value is SlidesContentAlign =>
  value === "top" || value === "center" || value === "bottom";

const isPageNumberStyle = (value: unknown): value is SlidesPageNumberStyle =>
  value === "page" || value === "page-of-total" || value === "dash";

const normalizeBoolean = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

export const normalizeSlidesSettings = (value: unknown): SlidesSettings => {
  const defaults = DEFAULT_SLIDES_SETTINGS;
  const raw =
    value && typeof value === "object"
      ? (value as Partial<SlidesSettings> & {
          headingScale?: unknown;
          listDensity?: unknown;
        })
      : {};
  const hasHeaders =
    raw.headers !== null &&
    typeof raw.headers === "object" &&
    Object.keys(raw.headers).length > 0;
  const headerDefaults =
    (typeof raw.headingScale === "string" &&
      LEGACY_HEADING_SCALE[raw.headingScale]) ||
    defaults.headers;
  const spacingDefault =
    (typeof raw.listDensity === "string" &&
      LEGACY_LIST_DENSITY[raw.listDensity]) ||
    defaults.paragraphSpacing;

  return {
    theme: isSlidesTheme(raw.theme) ? raw.theme : defaults.theme,
    ratio: isRatio(raw.ratio) ? raw.ratio : defaults.ratio,
    splitMode: isSplitMode(raw.splitMode) ? raw.splitMode : defaults.splitMode,
    padding: isPadding(raw.padding) ? raw.padding : defaults.padding,
    paddingX: normalizeInRange(
      raw.paddingX,
      SLIDES_PADDING_RANGE,
      isPadding(raw.padding)
        ? SLIDES_PADDING_PRESET_PX[raw.padding]
        : defaults.paddingX,
    ),
    paddingY: normalizeInRange(
      raw.paddingY,
      SLIDES_PADDING_RANGE,
      isPadding(raw.padding)
        ? SLIDES_PADDING_PRESET_PX[raw.padding]
        : defaults.paddingY,
    ),
    titlePaddingTop: normalizeInRange(
      raw.titlePaddingTop,
      SLIDES_PADDING_RANGE,
      defaults.titlePaddingTop,
    ),
    titlePaddingRight: normalizeInRange(
      raw.titlePaddingRight,
      SLIDES_PADDING_RANGE,
      defaults.titlePaddingRight,
    ),
    titlePaddingBottom: normalizeInRange(
      raw.titlePaddingBottom,
      SLIDES_PADDING_RANGE,
      defaults.titlePaddingBottom,
    ),
    titlePaddingLeft: normalizeInRange(
      raw.titlePaddingLeft,
      SLIDES_PADDING_RANGE,
      defaults.titlePaddingLeft,
    ),
    titleAlign: isSlidesTitleAlign(raw.titleAlign)
      ? raw.titleAlign
      : defaults.titleAlign,
    titleBodyAlign: isSlidesTitleAlign(raw.titleBodyAlign)
      ? raw.titleBodyAlign
      : defaults.titleBodyAlign,
    contentAlign: isContentAlign(raw.contentAlign)
      ? raw.contentAlign
      : defaults.contentAlign,
    font: isTypographyFont(raw.font) ? migrateFont(raw.font) : defaults.font,
    fontSize: normalizeBodyFontSizePx(raw.fontSize, defaults.fontSize),
    lineHeight: normalizeInRange(
      raw.lineHeight,
      SLIDES_LINE_HEIGHT_RANGE,
      defaults.lineHeight,
    ),
    letterSpacing: normalizeInRange(
      typeof raw.letterSpacing === "number"
        ? migrateLetterSpacingToPt(raw.letterSpacing)
        : raw.letterSpacing,
      LETTER_SPACING_RANGE,
      defaults.letterSpacing,
    ),
    textColor: isTypographyColor(raw.textColor)
      ? raw.textColor
      : defaults.textColor,
    strongColor: isTypographyColor(raw.strongColor)
      ? raw.strongColor
      : defaults.strongColor,
    paragraphSpacing: normalizeInRange(
      typeof raw.paragraphSpacing === "number"
        ? migrateParagraphMeasureToPt(raw.paragraphSpacing)
        : raw.paragraphSpacing,
      PARAGRAPH_SPACING_RANGE,
      spacingDefault,
    ),
    paragraphIndent: normalizeInRange(
      typeof raw.paragraphIndent === "number"
        ? migrateParagraphMeasureToPt(raw.paragraphIndent)
        : raw.paragraphIndent,
      PARAGRAPH_INDENT_RANGE,
      defaults.paragraphIndent,
    ),
    paragraphAlign: isParagraphAlign(raw.paragraphAlign)
      ? raw.paragraphAlign
      : defaults.paragraphAlign,
    linkStyle: isLinkStyle(raw.linkStyle) ? raw.linkStyle : defaults.linkStyle,
    headers: hasHeaders
      ? normalizeHeadingStyles(raw.headers, defaults.headers)
      : headerDefaults,
    accentColor: isTypographyColor(raw.accentColor)
      ? raw.accentColor
      : defaults.accentColor,
    showNavButtons: normalizeBoolean(
      raw.showNavButtons,
      defaults.showNavButtons,
    ),
    showPageNumber: normalizeBoolean(
      raw.showPageNumber,
      defaults.showPageNumber,
    ),
    pageNumberStyle: isPageNumberStyle(raw.pageNumberStyle)
      ? raw.pageNumberStyle
      : defaults.pageNumberStyle,
    pageNumberAlign: isTextAlign(raw.pageNumberAlign)
      ? raw.pageNumberAlign
      : defaults.pageNumberAlign,
    pageNumberStart: isPageNumberStart(raw.pageNumberStart)
      ? raw.pageNumberStart
      : defaults.pageNumberStart,
    showHeader: normalizeBoolean(raw.showHeader, defaults.showHeader),
    headerStart: isPageNumberStart(raw.headerStart)
      ? raw.headerStart
      : defaults.headerStart,
    headerSource: isSlidesHeaderSource(raw.headerSource)
      ? raw.headerSource
      : defaults.headerSource,
    headerCustomText:
      typeof raw.headerCustomText === "string"
        ? raw.headerCustomText
        : defaults.headerCustomText,
    headerFont: isTypographyFont(raw.headerFont)
      ? migrateFont(raw.headerFont)
      : defaults.headerFont,
    headerFontSize: normalizeInRange(
      raw.headerFontSize,
      SLIDES_CHROME_FONT_SIZE_RANGE,
      defaults.headerFontSize,
    ),
    footerText:
      typeof raw.footerText === "string"
        ? raw.footerText.slice(0, 200)
        : defaults.footerText,
    footerLeftText: (() => {
      if (typeof raw.footerLeftText === "string") {
        return raw.footerLeftText.slice(0, 200);
      }
      // Older settings only had footerText (shown on the left).
      if (typeof raw.footerText === "string" && raw.footerText.trim()) {
        return raw.footerText.slice(0, 200);
      }
      return defaults.footerLeftText;
    })(),
    footerCenterText:
      typeof raw.footerCenterText === "string"
        ? raw.footerCenterText.slice(0, 200)
        : defaults.footerCenterText,
    footerRightText:
      typeof raw.footerRightText === "string"
        ? raw.footerRightText.slice(0, 200)
        : defaults.footerRightText,
    footerFont: isTypographyFont(raw.footerFont)
      ? migrateFont(raw.footerFont)
      : defaults.footerFont,
    footerFontSize: normalizeInRange(
      raw.footerFontSize,
      SLIDES_CHROME_FONT_SIZE_RANGE,
      defaults.footerFontSize,
    ),
    headerHeight: normalizeInRange(
      raw.headerHeight,
      SLIDES_HEADER_HEIGHT_RANGE,
      defaults.headerHeight,
    ),
    headerColor: isTypographyColor(raw.headerColor)
      ? raw.headerColor
      : defaults.headerColor,
    headerTextColor: isTypographyColor(raw.headerTextColor)
      ? raw.headerTextColor
      : defaults.headerTextColor,
    headerOpacity: normalizeInRange(
      raw.headerOpacity,
      SLIDES_CHROME_OPACITY_RANGE,
      defaults.headerOpacity,
    ),
    footerRuleWidth: normalizeInRange(
      raw.footerRuleWidth,
      SLIDES_FOOTER_RULE_RANGE,
      defaults.footerRuleWidth,
    ),
    footerColor: isTypographyColor(raw.footerColor)
      ? raw.footerColor
      : defaults.footerColor,
    footerBackground: isTypographyColor(raw.footerBackground)
      ? raw.footerBackground
      : defaults.footerBackground,
    footerOpacity: normalizeInRange(
      raw.footerOpacity,
      SLIDES_CHROME_OPACITY_RANGE,
      defaults.footerOpacity,
    ),
    showFooter: normalizeBoolean(raw.showFooter, defaults.showFooter),
    footerStart: isPageNumberStart(raw.footerStart)
      ? raw.footerStart
      : defaults.footerStart,
    progressHeight: normalizeInRange(
      raw.progressHeight,
      SLIDES_PROGRESS_HEIGHT_RANGE,
      defaults.progressHeight,
    ),
    progressColor: isTypographyColor(raw.progressColor)
      ? raw.progressColor
      : defaults.progressColor,
    progressOpacity: normalizeInRange(
      raw.progressOpacity,
      SLIDES_CHROME_OPACITY_RANGE,
      defaults.progressOpacity,
    ),
    progressShadow: normalizeBoolean(raw.progressShadow, defaults.progressShadow),
    showProgress: normalizeBoolean(raw.showProgress, defaults.showProgress),
    stageShadow: normalizeBoolean(raw.stageShadow, defaults.stageShadow),
    stageRadius: normalizeInRange(
      raw.stageRadius,
      CODE_RADIUS_RANGE,
      defaults.stageRadius,
    ),
    codeStyle: isCodeStyle(raw.codeStyle) ? raw.codeStyle : defaults.codeStyle,
    codeTheme: isCodeTheme(raw.codeTheme) ? raw.codeTheme : defaults.codeTheme,
    codeFont: isCodeFont(raw.codeFont) ? raw.codeFont : defaults.codeFont,
    codeFontSize:
      normalizeCodeFontSize(raw.codeFontSize) ?? defaults.codeFontSize,
    codeFrame: normalizeBoolean(raw.codeFrame, defaults.codeFrame),
    codeFrameColor: isTypographyColor(raw.codeFrameColor)
      ? raw.codeFrameColor
      : defaults.codeFrameColor,
    codeFrameRadius: normalizeInRange(
      raw.codeFrameRadius,
      CODE_RADIUS_RANGE,
      defaults.codeFrameRadius,
    ),
    codeFrameBorder: normalizeInRange(
      raw.codeFrameBorder,
      CODE_BORDER_RANGE,
      defaults.codeFrameBorder,
    ),
    codeFrameWidth: normalizeInRange(
      raw.codeFrameWidth,
      CODE_WIDTH_RANGE,
      defaults.codeFrameWidth,
    ),
    tableStyle: isTableStyle(raw.tableStyle)
      ? raw.tableStyle
      : defaults.tableStyle,
    tableBorderWidth: normalizeInRange(
      raw.tableBorderWidth,
      TABLE_BORDER_RANGE,
      defaults.tableBorderWidth,
    ),
    tableTransparency: normalizeInRange(
      raw.tableTransparency,
      TABLE_TRANSPARENCY_RANGE,
      defaults.tableTransparency,
    ),
    tableHeaderRowBold:
      typeof raw.tableHeaderRowBold === "boolean"
        ? raw.tableHeaderRowBold
        : defaults.tableHeaderRowBold,
    tableHeaderColumnBold:
      typeof raw.tableHeaderColumnBold === "boolean"
        ? raw.tableHeaderColumnBold
        : defaults.tableHeaderColumnBold,
    tableHeaderRowAlign: isTableAlign(raw.tableHeaderRowAlign)
      ? raw.tableHeaderRowAlign
      : defaults.tableHeaderRowAlign,
    tableHeaderColumnAlign: isTableAlign(raw.tableHeaderColumnAlign)
      ? raw.tableHeaderColumnAlign
      : defaults.tableHeaderColumnAlign,
    tableColumnWidth: isTableColumnWidth(raw.tableColumnWidth)
      ? raw.tableColumnWidth
      : defaults.tableColumnWidth,
    tableWidth: normalizeInRange(
      raw.tableWidth,
      TABLE_WIDTH_RANGE,
      defaults.tableWidth,
    ),
    tableFontPercent:
      typeof raw.tableFontPercent === "number" &&
      Number.isFinite(raw.tableFontPercent)
        ? Math.min(100, Math.max(60, Math.round(raw.tableFontPercent)))
        : defaults.tableFontPercent,
    listStyle: isListStyle(raw.listStyle) ? raw.listStyle : defaults.listStyle,
    blockquoteWeight: isRuleWeight(raw.blockquoteWeight)
      ? raw.blockquoteWeight
      : defaults.blockquoteWeight,
    hrWeight: isRuleWeight(raw.hrWeight) ? raw.hrWeight : defaults.hrWeight,
    hrThickness: normalizeInRange(raw.hrThickness, HR_THICKNESS_RANGE, defaults.hrThickness),
    hrColor: isTypographyColor(raw.hrColor) ? raw.hrColor : defaults.hrColor,
    hrStyle: isRuleLineStyle(raw.hrStyle) ? raw.hrStyle : defaults.hrStyle,
    codeBackground: isTypographyColor(raw.codeBackground)
      ? raw.codeBackground
      : defaults.codeBackground,
    blockquoteBackground: isTypographyColor(raw.blockquoteBackground)
      ? raw.blockquoteBackground
      : defaults.blockquoteBackground,
    blockquoteColor: isTypographyColor(raw.blockquoteColor)
      ? raw.blockquoteColor
      : defaults.blockquoteColor,
    blockquoteBarColor: isTypographyColor(raw.blockquoteBarColor)
      ? raw.blockquoteBarColor
      : defaults.blockquoteBarColor,
    imageWidth: isImageWidth(raw.imageWidth)
      ? raw.imageWidth
      : defaults.imageWidth,
    imageAlign: isImageAlign(raw.imageAlign)
      ? raw.imageAlign
      : defaults.imageAlign,
    imageWrap: isImageWrap(raw.imageWrap) ? raw.imageWrap : defaults.imageWrap,
    imageBorderStyle: isImageBorderStyle(raw.imageBorderStyle)
      ? raw.imageBorderStyle
      : defaults.imageBorderStyle,
    imageBorderWidth: normalizeInRange(
      raw.imageBorderWidth,
      IMAGE_BORDER_RANGE,
      defaults.imageBorderWidth,
    ),
    imageBorderColor: isTypographyColor(raw.imageBorderColor)
      ? raw.imageBorderColor
      : defaults.imageBorderColor,
    imageRadius: normalizeInRange(
      raw.imageRadius,
      IMAGE_RADIUS_RANGE,
      defaults.imageRadius,
    ),
    imageScale: normalizeInRange(
      raw.imageScale,
      IMAGE_SCALE_RANGE,
      defaults.imageScale,
    ),
    showTextCount: normalizeBoolean(raw.showTextCount, defaults.showTextCount),
    showPageCount: normalizeBoolean(raw.showPageCount, defaults.showPageCount),
    showFileSize: normalizeBoolean(raw.showFileSize, defaults.showFileSize),
    noteFont: isTypographyFont(raw.noteFont)
      ? migrateFont(raw.noteFont)
      : defaults.noteFont,
    noteFontSize: normalizeInRange(
      raw.noteFontSize,
      SLIDES_CHROME_FONT_SIZE_RANGE,
      defaults.noteFontSize,
    ),
    noteColor: isTypographyColor(raw.noteColor)
      ? raw.noteColor
      : defaults.noteColor,
    noteBackground: isTypographyColor(raw.noteBackground)
      ? raw.noteBackground
      : defaults.noteBackground,
    noteBorderStyle: isImageBorderStyle(raw.noteBorderStyle)
      ? raw.noteBorderStyle
      : defaults.noteBorderStyle,
    noteBorderWidth: normalizeInRange(
      raw.noteBorderWidth,
      IMAGE_BORDER_RANGE,
      defaults.noteBorderWidth,
    ),
    noteBorderColor: isTypographyColor(raw.noteBorderColor)
      ? raw.noteBorderColor
      : defaults.noteBorderColor,
    noteShadow: normalizeBoolean(raw.noteShadow, defaults.noteShadow),
    noteOpacity: normalizeInRange(
      raw.noteOpacity,
      SLIDES_CHROME_OPACITY_RANGE,
      defaults.noteOpacity,
    ),
    noteRadius: normalizeInRange(
      raw.noteRadius,
      IMAGE_RADIUS_RANGE,
      defaults.noteRadius,
    ),
  };
};

const setOrRemove = (
  host: HTMLElement,
  property: string,
  value: string,
): void => {
  if (value) {
    host.style.setProperty(property, value);
  } else {
    host.style.removeProperty(property);
  }
};

export const applySlidesAppearance = (
  host: HTMLElement,
  settings: SlidesSettings,
): void => {
  host.classList.add("jp-KuusiMarkdownSlides");
  host.dataset.kuusiSlidesTheme = settings.theme;
  host.dataset.kuusiSlidesRatio = settings.ratio;
  host.dataset.kuusiSlidesSplit = settings.splitMode;
  host.dataset.kuusiSlidesPadding = settings.padding;
  host.style.setProperty("--kuusi-slides-padding-x", `${settings.paddingX}px`);
  host.style.setProperty("--kuusi-slides-padding-y", `${settings.paddingY}px`);
  // Keep the single-token var for any leftover consumers (header/footer used it).
  host.style.setProperty("--kuusi-slides-padding", `${settings.paddingY}px`);
  host.style.setProperty(
    "--kuusi-slides-title-padding-top",
    `${settings.titlePaddingTop}px`,
  );
  host.style.setProperty(
    "--kuusi-slides-title-padding-right",
    `${settings.titlePaddingRight}px`,
  );
  host.style.setProperty(
    "--kuusi-slides-title-padding-bottom",
    `${settings.titlePaddingBottom}px`,
  );
  host.style.setProperty(
    "--kuusi-slides-title-padding-left",
    `${settings.titlePaddingLeft}px`,
  );
  host.dataset.kuusiSlidesAlign = settings.contentAlign;
  host.dataset.kuusiSlidesTitleAlign = settings.titleAlign;
  host.dataset.kuusiSlidesTitleBodyAlign = settings.titleBodyAlign;
  host.dataset.kuusiSlidesFont = settings.font;
  host.dataset.kuusiSlidesFontSize = String(settings.fontSize);
  host.style.setProperty("--kuusi-slides-font-size-px", String(settings.fontSize));
  host.style.removeProperty("--kuusi-slides-font-size");
  host.dataset.kuusiSlidesParagraphAlign = settings.paragraphAlign;
  host.dataset.kuusiSlidesLinkStyle = settings.linkStyle;
  host.dataset.kuusiSlidesCodeStyle = settings.codeStyle;
  applyCodeAppearance(
    host,
    {
      codeTheme: settings.codeTheme,
      codeFont: settings.codeFont,
      codeFontSize: settings.codeFontSize,
    },
    "kuusiSlidesCodeTheme",
  );
  applyTableAppearance(host, {
    tableStyle: settings.tableStyle,
    tableBorderWidth: settings.tableBorderWidth,
    tableTransparency: settings.tableTransparency,
    tableHeaderRowBold: settings.tableHeaderRowBold,
    tableHeaderColumnBold: settings.tableHeaderColumnBold,
    tableHeaderRowAlign: settings.tableHeaderRowAlign,
    tableHeaderColumnAlign: settings.tableHeaderColumnAlign,
    tableColumnWidth: settings.tableColumnWidth,
    tableWidth: settings.tableWidth,
  });
  host.style.setProperty(
    "--kuusi-slides-table-font",
    `${settings.tableFontPercent}%`,
  );
  applyElementChromeAppearance(host, {
    listStyle: settings.listStyle,
    blockquoteWeight: settings.blockquoteWeight,
    hrWeight: settings.hrWeight,
    hrThickness: settings.hrThickness,
    hrColor: settings.hrColor,
    hrStyle: settings.hrStyle,
    codeBackground: settings.codeBackground,
    blockquoteBackground: settings.blockquoteBackground,
    blockquoteColor: settings.blockquoteColor,
    blockquoteBarColor: settings.blockquoteBarColor,
  });
  host.dataset.kuusiSlidesShowNav = settings.showNavButtons ? "1" : "0";
  // Under-stage counter is view chrome (with nav), not the on-slide footer page.
  host.dataset.kuusiSlidesShowCounter = settings.showNavButtons ? "1" : "0";
  host.dataset.kuusiSlidesShowHeader = settings.showHeader ? "1" : "0";
  host.dataset.kuusiSlidesShowFooter = settings.showFooter ? "1" : "0";
  host.dataset.kuusiSlidesShowPageNumber = settings.showPageNumber ? "1" : "0";
  host.dataset.kuusiSlidesPageNumberAlign = settings.pageNumberAlign;
  host.dataset.kuusiSlidesPageNumberStyle = settings.pageNumberStyle;
  host.dataset.kuusiSlidesShowProgress = settings.showProgress ? "1" : "0";
  host.dataset.kuusiSlidesShadow = settings.stageShadow ? "1" : "0";
  host.style.setProperty(
    "--kuusi-slides-stage-radius",
    `${settings.stageRadius}px`,
  );
  host.dataset.kuusiSlidesCodeFrame = settings.codeFrame ? "1" : "0";
  host.dataset.kuusiSlidesImageWidth = settings.imageWidth;
  host.dataset.kuusiSlidesImageAlign = settings.imageAlign;
  host.dataset.kuusiSlidesImageWrap = settings.imageWrap;
  host.dataset.kuusiSlidesImageBorder = settings.imageBorderStyle;
  delete host.dataset.kuusiSlidesDensity;
  delete host.dataset.kuusiSlidesHeadingScale;
  host.style.setProperty(
    "--kuusi-slides-font-family",
    mindMapFontFamilyCss(settings.font),
  );
  host.style.setProperty(
    "--kuusi-slides-line-height",
    String(settings.lineHeight),
  );
  host.style.setProperty(
    "--kuusi-slides-letter-spacing",
    `${settings.letterSpacing}pt`,
  );
  host.style.setProperty(
    "--kuusi-slides-paragraph-spacing",
    `${settings.paragraphSpacing}pt`,
  );
  host.style.setProperty(
    "--kuusi-slides-paragraph-indent",
    `${settings.paragraphIndent}pt`,
  );
  host.style.setProperty(
    "--kuusi-slides-code-radius",
    `${settings.codeFrameRadius}px`,
  );
  host.style.setProperty(
    "--kuusi-slides-code-border-width",
    `${settings.codeFrameBorder}px`,
  );
  host.style.setProperty(
    "--kuusi-slides-code-width",
    `${settings.codeFrameWidth}%`,
  );
  setOrRemove(host, "--kuusi-slides-page-fg", settings.textColor);
  setOrRemove(host, "--kuusi-slides-strong-color", settings.strongColor);
  setOrRemove(host, "--kuusi-slides-accent", settings.accentColor);
  host.style.setProperty("--kuusi-slides-header-h", `${settings.headerHeight}px`);
  host.style.setProperty(
    "--kuusi-slides-header-fs",
    `${settings.headerFontSize}px`,
  );
  host.style.setProperty(
    "--kuusi-slides-footer-fs",
    `${settings.footerFontSize}px`,
  );
  setOrRemove(
    host,
    "--kuusi-slides-header-ff",
    settings.headerFont ? mindMapFontFamilyCss(settings.headerFont) : "",
  );
  setOrRemove(
    host,
    "--kuusi-slides-footer-ff",
    settings.footerFont ? mindMapFontFamilyCss(settings.footerFont) : "",
  );
  setOrRemove(host, "--kuusi-slides-header-bg", settings.headerColor);
  setOrRemove(host, "--kuusi-slides-header-fg", settings.headerTextColor);
  host.style.setProperty(
    "--kuusi-slides-header-opacity",
    String(settings.headerOpacity / 100),
  );
  host.style.setProperty(
    "--kuusi-slides-footer-rule",
    `${settings.footerRuleWidth}px`,
  );
  setOrRemove(host, "--kuusi-slides-footer-fg", settings.footerColor);
  host.style.setProperty(
    "--kuusi-slides-progress-h",
    `${settings.progressHeight}px`,
  );
  setOrRemove(host, "--kuusi-slides-progress-bg", settings.progressColor);
  host.style.setProperty(
    "--kuusi-slides-progress-opacity",
    String(settings.progressOpacity / 100),
  );
  host.style.setProperty(
    "--kuusi-slides-progress-shadow",
    settings.progressShadow
      ? "0 0 8px var(--kuusi-slides-progress-bg, var(--kuusi-slides-accent, #2f5d3a))"
      : "none",
  );
  setOrRemove(host, "--kuusi-slides-footer-bg", settings.footerBackground);
  host.style.setProperty(
    "--kuusi-slides-footer-opacity",
    String(settings.footerOpacity / 100),
  );
  setOrRemove(host, "--kuusi-slides-code-border-color", settings.codeFrameColor);
  host.style.setProperty(
    "--kuusi-slides-image-border-width",
    `${settings.imageBorderWidth}px`,
  );
  host.style.setProperty(
    "--kuusi-slides-image-border-style",
    settings.imageBorderStyle,
  );
  host.style.setProperty(
    "--kuusi-slides-image-radius",
    `${settings.imageRadius}px`,
  );
  host.style.setProperty(
    "--kuusi-slides-image-scale",
    String(settings.imageScale / 100),
  );
  setOrRemove(
    host,
    "--kuusi-slides-image-border-color",
    settings.imageBorderColor,
  );
  host.style.setProperty("--kuusi-slides-note-fs", `${settings.noteFontSize}px`);
  setOrRemove(
    host,
    "--kuusi-slides-note-ff",
    settings.noteFont ? mindMapFontFamilyCss(settings.noteFont) : "",
  );
  setOrRemove(host, "--kuusi-slides-note-fg", settings.noteColor);
  setOrRemove(host, "--kuusi-slides-note-bg", settings.noteBackground);
  host.style.setProperty(
    "--kuusi-slides-note-border-width",
    settings.noteBorderStyle === "none"
      ? "0px"
      : `${settings.noteBorderWidth}px`,
  );
  host.style.setProperty(
    "--kuusi-slides-note-border-style",
    settings.noteBorderStyle,
  );
  setOrRemove(
    host,
    "--kuusi-slides-note-border-color",
    settings.noteBorderColor,
  );
  host.style.setProperty(
    "--kuusi-slides-note-shadow",
    settings.noteShadow ? "0 4px 18px rgb(0 0 0 / 28%)" : "none",
  );
  host.style.setProperty(
    "--kuusi-slides-note-opacity",
    String(settings.noteOpacity / 100),
  );
  host.style.setProperty(
    "--kuusi-slides-note-radius",
    `${settings.noteRadius}px`,
  );

  HEADING_LEVELS.forEach((level) => {
    const id = headingId(level);
    const style = settings.headers[id];
    host.style.setProperty(
      `--kuusi-slides-${id}-font-size`,
      SLIDES_HEADING_SIZE_EM[
        typeof style.fontSize === "number"
          ? nearestHeadingStep(style.fontSize)
          : style.fontSize
      ],
    );
    setOrRemove(
      host,
      `--kuusi-slides-${id}-font-family`,
      style.font === DEFAULT_TEXT_FONT ? "" : mindMapFontFamilyCss(style.font),
    );
    setOrRemove(host, `--kuusi-slides-${id}-color`, style.color);
    host.style.setProperty(`--kuusi-slides-${id}-align`, style.align);
  });
};

/** Only split mode rebuilds the outline slide list from source. */
export const slidesSettingsNeedSourceRebuild = (
  previous: SlidesSettings,
  next: SlidesSettings,
): boolean => previous.splitMode !== next.splitMode;

/**
 * Typography / padding / chrome height changes need overflow re-pagination
 * even when the source outline is unchanged.
 */
export const slidesSettingsNeedOverflowReflow = (
  previous: SlidesSettings,
  next: SlidesSettings,
): boolean => {
  if (slidesSettingsNeedSourceRebuild(previous, next)) {
    return false;
  }

  return (
    previous.padding !== next.padding ||
    previous.paddingX !== next.paddingX ||
    previous.paddingY !== next.paddingY ||
    previous.titlePaddingTop !== next.titlePaddingTop ||
    previous.titlePaddingRight !== next.titlePaddingRight ||
    previous.titlePaddingBottom !== next.titlePaddingBottom ||
    previous.titlePaddingLeft !== next.titlePaddingLeft ||
    previous.titleAlign !== next.titleAlign ||
    previous.titleBodyAlign !== next.titleBodyAlign ||
    previous.contentAlign !== next.contentAlign ||
    previous.font !== next.font ||
    previous.fontSize !== next.fontSize ||
    previous.lineHeight !== next.lineHeight ||
    previous.letterSpacing !== next.letterSpacing ||
    previous.paragraphSpacing !== next.paragraphSpacing ||
    previous.paragraphIndent !== next.paragraphIndent ||
    previous.paragraphAlign !== next.paragraphAlign ||
    previous.headers !== next.headers ||
    previous.showHeader !== next.showHeader ||
    previous.headerStart !== next.headerStart ||
    previous.headerSource !== next.headerSource ||
    previous.headerCustomText !== next.headerCustomText ||
    previous.headerHeight !== next.headerHeight ||
    previous.headerFont !== next.headerFont ||
    previous.headerFontSize !== next.headerFontSize ||
    previous.footerFont !== next.footerFont ||
    previous.footerText !== next.footerText ||
    previous.footerLeftText !== next.footerLeftText ||
    previous.footerCenterText !== next.footerCenterText ||
    previous.footerRightText !== next.footerRightText ||
    previous.footerFontSize !== next.footerFontSize ||
    previous.progressHeight !== next.progressHeight ||
    previous.progressColor !== next.progressColor ||
    previous.progressOpacity !== next.progressOpacity ||
    previous.progressShadow !== next.progressShadow ||
    previous.headerColor !== next.headerColor ||
    previous.headerTextColor !== next.headerTextColor ||
    previous.headerOpacity !== next.headerOpacity ||
    previous.footerRuleWidth !== next.footerRuleWidth ||
    previous.footerColor !== next.footerColor ||
    previous.footerBackground !== next.footerBackground ||
    previous.footerOpacity !== next.footerOpacity ||
    previous.showFooter !== next.showFooter ||
    previous.footerStart !== next.footerStart ||
    previous.showProgress !== next.showProgress ||
    previous.showPageNumber !== next.showPageNumber ||
    previous.pageNumberStyle !== next.pageNumberStyle ||
    previous.pageNumberAlign !== next.pageNumberAlign ||
    previous.pageNumberStart !== next.pageNumberStart ||
    previous.codeStyle !== next.codeStyle ||
    previous.codeTheme !== next.codeTheme ||
    previous.codeFont !== next.codeFont ||
    previous.codeFontSize !== next.codeFontSize ||
    previous.codeFrame !== next.codeFrame ||
    previous.codeFrameRadius !== next.codeFrameRadius ||
    previous.codeFrameBorder !== next.codeFrameBorder ||
    previous.codeFrameWidth !== next.codeFrameWidth ||
    previous.tableWidth !== next.tableWidth ||
    previous.tableFontPercent !== next.tableFontPercent ||
    previous.imageWidth !== next.imageWidth ||
    previous.imageAlign !== next.imageAlign ||
    previous.imageWrap !== next.imageWrap ||
    previous.imageBorderStyle !== next.imageBorderStyle ||
    previous.imageBorderWidth !== next.imageBorderWidth ||
    previous.imageRadius !== next.imageRadius ||
    previous.imageScale !== next.imageScale ||
    previous.ratio !== next.ratio ||
    previous.theme !== next.theme
  );
};

const SLIDES_SETTING_KEYS: Array<keyof SlidesSettings> = [
  "theme",
  "ratio",
  "splitMode",
  "padding",
  "paddingX",
  "paddingY",
  "titlePaddingTop",
  "titlePaddingRight",
  "titlePaddingBottom",
  "titlePaddingLeft",
  "titleAlign",
  "titleBodyAlign",
  "contentAlign",
  "font",
  "fontSize",
  "lineHeight",
  "letterSpacing",
  "textColor",
  "strongColor",
  "paragraphSpacing",
  "paragraphIndent",
  "paragraphAlign",
  "linkStyle",
  "headers",
  "accentColor",
  "showNavButtons",
  "showPageNumber",
  "pageNumberStyle",
  "pageNumberAlign",
  "pageNumberStart",
  "showHeader",
  "headerStart",
  "headerSource",
  "headerCustomText",
  "headerHeight",
  "headerFont",
  "headerFontSize",
  "footerFont",
  "footerText",
  "footerLeftText",
  "footerCenterText",
  "footerRightText",
  "footerFontSize",
  "progressHeight",
  "progressColor",
  "progressOpacity",
  "progressShadow",
  "headerColor",
  "headerTextColor",
  "headerOpacity",
  "footerRuleWidth",
  "footerColor",
  "footerBackground",
  "footerOpacity",
  "showFooter",
  "footerStart",
  "showProgress",
  "stageShadow",
  "stageRadius",
  "codeStyle",
  "codeTheme",
  "codeFont",
  "codeFontSize",
  "codeFrame",
  "codeFrameColor",
  "codeFrameRadius",
  "codeFrameBorder",
  "codeFrameWidth",
  "tableStyle",
  "tableBorderWidth",
  "tableTransparency",
  "tableHeaderRowBold",
  "tableHeaderColumnBold",
  "tableHeaderRowAlign",
  "tableHeaderColumnAlign",
  "tableColumnWidth",
  "tableWidth",
  "tableFontPercent",
  "listStyle",
  "blockquoteWeight",
  "hrWeight",
  "hrThickness",
  "hrColor",
  "hrStyle",
  "codeBackground",
  "blockquoteBackground",
  "blockquoteColor",
  "blockquoteBarColor",
  "imageWidth",
  "imageAlign",
  "imageWrap",
  "imageBorderStyle",
  "imageBorderWidth",
  "imageBorderColor",
  "imageRadius",
  "imageScale",
  "showTextCount",
  "showPageCount",
  "showFileSize",
  "noteFont",
  "noteFontSize",
  "noteColor",
  "noteBackground",
  "noteBorderStyle",
  "noteBorderWidth",
  "noteBorderColor",
  "noteShadow",
  "noteOpacity",
  "noteRadius",
];

export class SlidesSettingsManager {
  private _settings: SlidesSettings = { ...DEFAULT_SLIDES_SETTINGS };

  private _plugin: ISettingRegistry.ISettings | null = null;

  /** Hover preview overlay: shown to listeners but never persisted. */
  private _preview: SlidesSettings | null = null;

  private _writing = 0;

  private _listeners = new Set<(settings: SlidesSettings) => void>();

  readonly changed = {
    connect: (fn: (settings: SlidesSettings) => void) => {
      this._listeners.add(fn);
      return {
        disconnect: () => {
          this._listeners.delete(fn);
        },
      };
    },
  };

  constructor(private _registry: ISettingRegistry) {}

  get settings(): SlidesSettings {
    return this._preview ?? this._settings;
  }

  async ready(): Promise<void> {
    try {
      const plugin = await this._registry.load(SLIDES_SETTINGS_PLUGIN_ID);
      this._plugin = plugin;
      this._settings = normalizeSlidesSettings(plugin.composite);
      plugin.changed.connect(() => {
        if (this._writing > 0) {
          return;
        }

        this._preview = null;
        this._settings = normalizeSlidesSettings(plugin.composite);
        this._emit();
      });
      this._emit();
    } catch (error) {
      console.warn(
        "jupyterlab-kuusi: Slides settings unavailable, using defaults",
        error,
      );
      this._plugin = null;
      this._settings = { ...DEFAULT_SLIDES_SETTINGS };
      this._emit();
    }
  }

  async applyTheme(theme: SlidesTheme): Promise<void> {
    await this.update({
      theme,
      ...slidesThemeChrome(theme),
    });
  }

  async update(partial: Partial<SlidesSettings>): Promise<void> {
    this._preview = null;
    const previous = this._settings;
    const next = normalizeSlidesSettings({ ...this._settings, ...partial });
    this._settings = next;
    this._emit();

    if (!this._plugin) {
      return;
    }

    const writes = SLIDES_SETTING_KEYS.filter(
      (key) => JSON.stringify(next[key]) !== JSON.stringify(previous[key]),
    ).map((key) =>
      this._plugin!.set(key, next[key] as unknown as JSONValue),
    );

    if (writes.length === 0) {
      return;
    }

    this._writing += 1;
    try {
      await Promise.all(writes);
    } catch (error) {
      console.warn("jupyterlab-kuusi: Failed to persist Slides settings", error);
    } finally {
      this._writing -= 1;
    }
  }

  /**
   * Show `partial` on top of the saved settings without writing it. Pass null
   * (or call update) to drop the overlay.
   */
  setPreview(partial: Partial<SlidesSettings> | null): void {
    this._preview = partial ? normalizeSlidesSettings({ ...this._settings, ...partial }) : null;
    this._emit();
  }

  private _emit(): void {
    this._listeners.forEach((fn) => fn(this.settings));
  }
}
