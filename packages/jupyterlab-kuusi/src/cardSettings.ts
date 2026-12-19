import type { ISettingRegistry } from "@jupyterlab/settingregistry";
import type { JSONValue } from "@lumino/coreutils";

import {
  isCardDualColumnAxis,
  isCardFlipEffect,
  isCardHeadingLevel,
  isCardOrder,
  isCardShadowWeight,
  type CardDualColumnAxis,
  type CardFlipEffect,
  type CardHeadingLevel,
  type CardOrder,
  type CardShadowWeight,
} from "./cardModel";
import {
  DEFAULT_ARTICLE_SETTINGS,
  applyArticleAppearance,
  type ArticleBackground,
  type ArticleSettings,
} from "./articleSettings";
import {
  HR_THICKNESS_RANGE,
  isRuleLineStyle,
  type RuleLineStyle,
} from "./elementChromeSettings";
import { isCodeFont, isCodeTheme } from "./codeThemes";
import {
  TABLE_BORDER_RANGE,
  TABLE_TRANSPARENCY_RANGE,
  TABLE_WIDTH_RANGE,
  isTableAlign,
  isTableColumnWidth,
  isTableStyle,
} from "./tableSettings";
import {
  normalizeBodyFontSizePx,
  normalizeCodeFontSize,
  isFontValue,
  migrateFont,
} from "./fontToolbar";
import {
  CODE_BORDER_RANGE,
  CODE_RADIUS_RANGE,
  CODE_WIDTH_RANGE,
  IMAGE_BORDER_RANGE,
  IMAGE_RADIUS_RANGE,
  IMAGE_SCALE_RANGE,
  LETTER_SPACING_RANGE,
  PARAGRAPH_INDENT_RANGE,
  PARAGRAPH_SPACING_RANGE,
  isImageAlign,
  isImageBorderStyle,
  isImageWidth,
  isImageWrap,
  migrateLetterSpacingToPt,
  migrateParagraphMeasureToPt,
  normalizeInRange,
  isListStyle,
  isRuleWeight,
  type HeadingStyles,
  type ImageAlign,
  type ImageBorderStyle,
  type ImageWidth,
  type ImageWrap,
  type LinkStyle,
  type ParagraphAlign,
  type TypographyValues,
} from "./typographySettings";

export const CARD_SETTINGS_PLUGIN_ID = "jupyterlab-kuusi:card";

import { isCardsPerRow, type CardsPerRow } from "./cardRow";
import { cardThemePreset, isCardTheme, type CardTheme } from "./cardThemes";

export type CardTextAlign = "left" | "center" | "right";
export type CardBackAlign = "auto" | CardTextAlign;

const isCardTextAlign = (value: unknown): value is CardTextAlign =>
  value === "left" || value === "center" || value === "right";

const isParagraphAlign = (value: unknown): value is ParagraphAlign =>
  value === "left" || value === "justify";

const isLinkStyle = (value: unknown): value is LinkStyle =>
  value === "default" || value === "underline" || value === "accent";

const isCodeStyle = (value: unknown): value is TypographyValues["codeStyle"] =>
  value === "plain" || value === "muted" || value === "contrast";

const CARD_BACKGROUNDS: ArticleBackground[] = [
  "theme",
  "paper",
  "newspaper",
  "eye-care",
  "ink",
  "sepia",
  "mist",
];

const isCardBackground = (value: unknown): value is ArticleBackground =>
  typeof value === "string" && (CARD_BACKGROUNDS as string[]).includes(value);

/**
 * Card settings own the deck-specific controls (front heading level, deck
 * order) plus the full shared typography model — the same Text / Paragraph
 * / Elements fields Article, Book, Slides and Mind Map share — so the
 * deck's definition side (the back of each card) can go through the shared
 * capsule menus and "apply to other views" like the rest of Kuusi. There is
 * no Card "theme"/page-layout: the flashcard shell (stage, actions, nav) is
 * Card-specific chrome, not an Article paper.
 */
export type CardSettings = TypographyValues & {
  frontHeadingLevel: CardHeadingLevel;
  order: CardOrder;
  /** Which theme the card colors started from (see cardThemes.ts). */
  theme: CardTheme;
  /** Pane color behind the deck (Book's "Desk" equivalent). */
  background: ArticleBackground;
  /** Empty string follows `background`'s preset. */
  backgroundColor: string;
  /** The card's face color; empty follows JupyterLab's layout color. */
  cardColor: string;
  /** The front's text color; empty inherits. */
  frontColor: string;
  /** Empty string follows the theme border color. */
  cardBorderColor: string;
  cardBorderWidth: number;
  cardRadius: number;
  cardShadow: CardShadowWeight;
  /** Deck max-width in px. */
  cardWidth: number;
  /** Space above/below the card's text, in px. */
  cardPaddingY: number;
  /** Space left/right of the card's text, in px. */
  cardPaddingX: number;
  /** Cards shown side by side: 1 = the single card, 3–5 = a row. */
  cardsPerRow: CardsPerRow;
  /** Horizontal alignment of the front's text. */
  frontAlign: CardTextAlign;
  /** Horizontal alignment of the back's text; "auto" keeps the Paragraph /
   * heading alignment settings. */
  backAlign: CardBackAlign;
  showStats: boolean;
  /** Off shows the back straight away — no front, no flip gesture, every
   * card readable at a glance (a review pass rather than a quiz). */
  flipEnabled: boolean;
  showFlipHint: boolean;
  flipEffect: CardFlipEffect;
  /** Split the card into a static left (title) / right (back) layout
   * instead of one flipping box. Independent of `flipEffect` — any effect
   * can run inside the right pane — except picking `flipEffect: "dualColumn"`
   * always implies this is on, and turning this off always falls back
   * `flipEffect` to "reveal" if it was "dualColumn" (cardMenus.ts keeps the
   * two in sync; normalizeCardSettings only enforces the first direction,
   * since stored settings should never contradict themselves on reload). */
  dualColumnEnabled: boolean;
  /** Empty string follows the theme border color. */
  dualColumnDividerColor: string;
  dualColumnDividerWidth: number;
  dualColumnDividerStyle: RuleLineStyle;
  dualColumnAxis: CardDualColumnAxis;
};

export const DEFAULT_CARD_SETTINGS: CardSettings = {
  frontHeadingLevel: 2,
  order: "sequential",
  theme: "classic",
  background: "theme",
  backgroundColor: "",
  cardColor: "",
  frontColor: "",
  cardBorderColor: "",
  cardBorderWidth: 1,
  cardRadius: 12,
  cardShadow: "normal",
  cardWidth: 640,
  cardPaddingY: 28,
  cardPaddingX: 32,
  cardsPerRow: 1,
  frontAlign: "center",
  backAlign: "auto",
  showStats: true,
  flipEnabled: true,
  showFlipHint: true,
  flipEffect: "reveal",
  dualColumnEnabled: false,
  dualColumnDividerColor: "",
  dualColumnDividerWidth: 1,
  dualColumnDividerStyle: "dashed",
  dualColumnAxis: "vertical",
  font: DEFAULT_ARTICLE_SETTINGS.font,
  fontSize: DEFAULT_ARTICLE_SETTINGS.fontSize,
  color: DEFAULT_ARTICLE_SETTINGS.color,
  strongColor: DEFAULT_ARTICLE_SETTINGS.strongColor,
  letterSpacing: DEFAULT_ARTICLE_SETTINGS.letterSpacing,
  lineHeight: DEFAULT_ARTICLE_SETTINGS.lineHeight,
  paragraphSpacing: DEFAULT_ARTICLE_SETTINGS.paragraphSpacing,
  paragraphIndent: DEFAULT_ARTICLE_SETTINGS.paragraphIndent,
  paragraphAlign: DEFAULT_ARTICLE_SETTINGS.paragraphAlign,
  linkStyle: DEFAULT_ARTICLE_SETTINGS.linkStyle,
  headers: { ...DEFAULT_ARTICLE_SETTINGS.headers },
  codeStyle: DEFAULT_ARTICLE_SETTINGS.codeStyle,
  codeTheme: DEFAULT_ARTICLE_SETTINGS.codeTheme,
  codeFont: DEFAULT_ARTICLE_SETTINGS.codeFont,
  codeFontSize: DEFAULT_ARTICLE_SETTINGS.codeFontSize,
  codeFrame: DEFAULT_ARTICLE_SETTINGS.codeFrame,
  codeFrameColor: DEFAULT_ARTICLE_SETTINGS.codeFrameColor,
  codeFrameRadius: DEFAULT_ARTICLE_SETTINGS.codeFrameRadius,
  codeFrameBorder: DEFAULT_ARTICLE_SETTINGS.codeFrameBorder,
  codeFrameWidth: DEFAULT_ARTICLE_SETTINGS.codeFrameWidth,
  tableStyle: DEFAULT_ARTICLE_SETTINGS.tableStyle,
  tableBorderWidth: DEFAULT_ARTICLE_SETTINGS.tableBorderWidth,
  tableTransparency: DEFAULT_ARTICLE_SETTINGS.tableTransparency,
  tableHeaderRowBold: DEFAULT_ARTICLE_SETTINGS.tableHeaderRowBold,
  tableHeaderColumnBold: DEFAULT_ARTICLE_SETTINGS.tableHeaderColumnBold,
  tableHeaderRowAlign: DEFAULT_ARTICLE_SETTINGS.tableHeaderRowAlign,
  tableHeaderColumnAlign: DEFAULT_ARTICLE_SETTINGS.tableHeaderColumnAlign,
  tableColumnWidth: DEFAULT_ARTICLE_SETTINGS.tableColumnWidth,
  tableWidth: DEFAULT_ARTICLE_SETTINGS.tableWidth,
  listStyle: DEFAULT_ARTICLE_SETTINGS.listStyle,
  blockquoteWeight: DEFAULT_ARTICLE_SETTINGS.blockquoteWeight,
  hrWeight: DEFAULT_ARTICLE_SETTINGS.hrWeight,
  hrThickness: DEFAULT_ARTICLE_SETTINGS.hrThickness,
  hrColor: DEFAULT_ARTICLE_SETTINGS.hrColor,
  hrStyle: DEFAULT_ARTICLE_SETTINGS.hrStyle,
  codeBackground: DEFAULT_ARTICLE_SETTINGS.codeBackground,
  blockquoteBackground: DEFAULT_ARTICLE_SETTINGS.blockquoteBackground,
  blockquoteColor: DEFAULT_ARTICLE_SETTINGS.blockquoteColor,
  blockquoteBarColor: DEFAULT_ARTICLE_SETTINGS.blockquoteBarColor,
  imageWidth: DEFAULT_ARTICLE_SETTINGS.imageWidth,
  imageAlign: DEFAULT_ARTICLE_SETTINGS.imageAlign,
  imageWrap: DEFAULT_ARTICLE_SETTINGS.imageWrap,
  imageBorderStyle: DEFAULT_ARTICLE_SETTINGS.imageBorderStyle,
  imageBorderWidth: DEFAULT_ARTICLE_SETTINGS.imageBorderWidth,
  imageBorderColor: DEFAULT_ARTICLE_SETTINGS.imageBorderColor,
  imageRadius: DEFAULT_ARTICLE_SETTINGS.imageRadius,
  imageScale: DEFAULT_ARTICLE_SETTINGS.imageScale,
};

const normalizeHeaders = (value: unknown): HeadingStyles => {
  const base = DEFAULT_CARD_SETTINGS.headers;
  if (!value || typeof value !== "object") {
    return { ...base };
  }
  return { ...base, ...(value as HeadingStyles) };
};

export const normalizeCardSettings = (raw: unknown): CardSettings => {
  const source =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const defaults = DEFAULT_CARD_SETTINGS;
  const flipEffect = isCardFlipEffect(source.flipEffect)
    ? source.flipEffect
    : defaults.flipEffect;

  return {
    frontHeadingLevel: isCardHeadingLevel(source.frontHeadingLevel)
      ? source.frontHeadingLevel
      : defaults.frontHeadingLevel,
    order: isCardOrder(source.order)
      ? source.order
      : typeof source.shuffle === "boolean"
        ? source.shuffle
          ? "shuffle"
          : "sequential"
        : defaults.order,
    background: isCardBackground(source.background)
      ? source.background
      : defaults.background,
    backgroundColor:
      typeof source.backgroundColor === "string"
        ? source.backgroundColor
        : defaults.backgroundColor,
    theme: isCardTheme(source.theme) ? source.theme : defaults.theme,
    cardColor:
      typeof source.cardColor === "string" ? source.cardColor : defaults.cardColor,
    frontColor:
      typeof source.frontColor === "string"
        ? source.frontColor
        : defaults.frontColor,
    cardBorderColor:
      typeof source.cardBorderColor === "string"
        ? source.cardBorderColor
        : defaults.cardBorderColor,
    cardBorderWidth: normalizeInRange(
      source.cardBorderWidth,
      { min: 0, max: 4, step: 0.5 },
      defaults.cardBorderWidth,
    ),
    cardRadius: normalizeInRange(
      source.cardRadius,
      { min: 0, max: 32, step: 1 },
      defaults.cardRadius,
    ),
    cardShadow: isCardShadowWeight(source.cardShadow)
      ? source.cardShadow
      : defaults.cardShadow,
    cardWidth: normalizeInRange(
      source.cardWidth,
      { min: 480, max: 840, step: 10 },
      defaults.cardWidth,
    ),
    cardPaddingY: normalizeInRange(
      source.cardPaddingY,
      { min: 12, max: 48, step: 2 },
      defaults.cardPaddingY,
    ),
    cardPaddingX: normalizeInRange(
      source.cardPaddingX,
      { min: 12, max: 48, step: 2 },
      defaults.cardPaddingX,
    ),
    cardsPerRow: isCardsPerRow(source.cardsPerRow)
      ? source.cardsPerRow
      : defaults.cardsPerRow,
    frontAlign: isCardTextAlign(source.frontAlign)
      ? source.frontAlign
      : defaults.frontAlign,
    backAlign:
      source.backAlign === "auto" || isCardTextAlign(source.backAlign)
        ? (source.backAlign as CardBackAlign)
        : defaults.backAlign,
    showStats:
      typeof source.showStats === "boolean"
        ? source.showStats
        : defaults.showStats,
    flipEnabled:
      typeof source.flipEnabled === "boolean"
        ? source.flipEnabled
        : defaults.flipEnabled,
    showFlipHint:
      typeof source.showFlipHint === "boolean"
        ? source.showFlipHint
        : defaults.showFlipHint,
    flipEffect,
    // "dualColumn" only makes sense with the split layout on — enforced
    // here so a hand-edited settings file can't store the contradiction;
    // the reverse (turning the layout off while this effect is selected)
    // is cardMenus.ts's job, same moment the user acts on it.
    dualColumnEnabled:
      flipEffect === "dualColumn"
        ? true
        : typeof source.dualColumnEnabled === "boolean"
          ? source.dualColumnEnabled
          : defaults.dualColumnEnabled,
    dualColumnDividerColor:
      typeof source.dualColumnDividerColor === "string"
        ? source.dualColumnDividerColor
        : defaults.dualColumnDividerColor,
    dualColumnDividerWidth: normalizeInRange(
      source.dualColumnDividerWidth,
      { min: 0, max: 4, step: 0.5 },
      defaults.dualColumnDividerWidth,
    ),
    dualColumnDividerStyle: isRuleLineStyle(source.dualColumnDividerStyle)
      ? source.dualColumnDividerStyle
      : defaults.dualColumnDividerStyle,
    dualColumnAxis: isCardDualColumnAxis(source.dualColumnAxis)
      ? source.dualColumnAxis
      : defaults.dualColumnAxis,
    font: isFontValue(source.font) ? migrateFont(source.font) : defaults.font,
    fontSize: normalizeBodyFontSizePx(source.fontSize, defaults.fontSize),
    color: typeof source.color === "string" ? source.color : defaults.color,
    strongColor:
      typeof source.strongColor === "string"
        ? source.strongColor
        : defaults.strongColor,
    letterSpacing: normalizeInRange(
      typeof source.letterSpacing === "number"
        ? migrateLetterSpacingToPt(source.letterSpacing)
        : source.letterSpacing,
      LETTER_SPACING_RANGE,
      defaults.letterSpacing,
    ),
    lineHeight: normalizeInRange(
      source.lineHeight,
      { min: 0.9, max: 2.4, step: 0.05 },
      defaults.lineHeight,
    ),
    paragraphSpacing: normalizeInRange(
      typeof source.paragraphSpacing === "number"
        ? migrateParagraphMeasureToPt(source.paragraphSpacing)
        : source.paragraphSpacing,
      PARAGRAPH_SPACING_RANGE,
      defaults.paragraphSpacing,
    ),
    paragraphIndent: normalizeInRange(
      typeof source.paragraphIndent === "number"
        ? migrateParagraphMeasureToPt(source.paragraphIndent)
        : source.paragraphIndent,
      PARAGRAPH_INDENT_RANGE,
      defaults.paragraphIndent,
    ),
    paragraphAlign: isParagraphAlign(source.paragraphAlign)
      ? source.paragraphAlign
      : defaults.paragraphAlign,
    linkStyle: isLinkStyle(source.linkStyle)
      ? source.linkStyle
      : defaults.linkStyle,
    headers: normalizeHeaders(source.headers),
    codeStyle: isCodeStyle(source.codeStyle)
      ? source.codeStyle
      : defaults.codeStyle,
    codeTheme: isCodeTheme(source.codeTheme)
      ? source.codeTheme
      : defaults.codeTheme,
    codeFont: isCodeFont(source.codeFont) ? source.codeFont : defaults.codeFont,
    codeFontSize:
      normalizeCodeFontSize(source.codeFontSize) ?? defaults.codeFontSize,
    codeFrame:
      typeof source.codeFrame === "boolean"
        ? source.codeFrame
        : defaults.codeFrame,
    codeFrameColor:
      typeof source.codeFrameColor === "string"
        ? source.codeFrameColor
        : defaults.codeFrameColor,
    codeFrameRadius: normalizeInRange(
      source.codeFrameRadius,
      CODE_RADIUS_RANGE,
      defaults.codeFrameRadius,
    ),
    codeFrameBorder: normalizeInRange(
      source.codeFrameBorder,
      CODE_BORDER_RANGE,
      defaults.codeFrameBorder,
    ),
    codeFrameWidth: normalizeInRange(
      source.codeFrameWidth,
      CODE_WIDTH_RANGE,
      defaults.codeFrameWidth,
    ),
    tableStyle: isTableStyle(source.tableStyle)
      ? source.tableStyle
      : defaults.tableStyle,
    tableBorderWidth: normalizeInRange(
      source.tableBorderWidth,
      TABLE_BORDER_RANGE,
      defaults.tableBorderWidth,
    ),
    tableTransparency: normalizeInRange(
      source.tableTransparency,
      TABLE_TRANSPARENCY_RANGE,
      defaults.tableTransparency,
    ),
    tableHeaderRowBold:
      typeof source.tableHeaderRowBold === "boolean"
        ? source.tableHeaderRowBold
        : defaults.tableHeaderRowBold,
    tableHeaderColumnBold:
      typeof source.tableHeaderColumnBold === "boolean"
        ? source.tableHeaderColumnBold
        : defaults.tableHeaderColumnBold,
    tableHeaderRowAlign: isTableAlign(source.tableHeaderRowAlign)
      ? source.tableHeaderRowAlign
      : defaults.tableHeaderRowAlign,
    tableHeaderColumnAlign: isTableAlign(source.tableHeaderColumnAlign)
      ? source.tableHeaderColumnAlign
      : defaults.tableHeaderColumnAlign,
    tableColumnWidth: isTableColumnWidth(source.tableColumnWidth)
      ? source.tableColumnWidth
      : defaults.tableColumnWidth,
    tableWidth: normalizeInRange(
      source.tableWidth,
      TABLE_WIDTH_RANGE,
      defaults.tableWidth,
    ),
    listStyle: isListStyle(source.listStyle)
      ? source.listStyle
      : defaults.listStyle,
    blockquoteWeight: isRuleWeight(source.blockquoteWeight)
      ? source.blockquoteWeight
      : defaults.blockquoteWeight,
    hrWeight: isRuleWeight(source.hrWeight)
      ? source.hrWeight
      : defaults.hrWeight,
    hrThickness: normalizeInRange(
      source.hrThickness,
      HR_THICKNESS_RANGE,
      defaults.hrThickness,
    ),
    hrColor:
      typeof source.hrColor === "string" ? source.hrColor : defaults.hrColor,
    hrStyle: isRuleLineStyle(source.hrStyle)
      ? source.hrStyle
      : defaults.hrStyle,
    codeBackground:
      typeof source.codeBackground === "string"
        ? source.codeBackground
        : defaults.codeBackground,
    blockquoteBackground:
      typeof source.blockquoteBackground === "string"
        ? source.blockquoteBackground
        : defaults.blockquoteBackground,
    blockquoteColor:
      typeof source.blockquoteColor === "string"
        ? source.blockquoteColor
        : defaults.blockquoteColor,
    blockquoteBarColor:
      typeof source.blockquoteBarColor === "string"
        ? source.blockquoteBarColor
        : defaults.blockquoteBarColor,
    imageWidth: isImageWidth(source.imageWidth)
      ? source.imageWidth
      : defaults.imageWidth,
    imageAlign: isImageAlign(source.imageAlign)
      ? source.imageAlign
      : defaults.imageAlign,
    imageWrap: isImageWrap(source.imageWrap)
      ? source.imageWrap
      : defaults.imageWrap,
    imageBorderStyle: isImageBorderStyle(source.imageBorderStyle)
      ? source.imageBorderStyle
      : defaults.imageBorderStyle,
    imageBorderWidth: normalizeInRange(
      source.imageBorderWidth,
      IMAGE_BORDER_RANGE,
      defaults.imageBorderWidth,
    ),
    imageBorderColor:
      typeof source.imageBorderColor === "string"
        ? source.imageBorderColor
        : defaults.imageBorderColor,
    imageRadius: normalizeInRange(
      source.imageRadius,
      IMAGE_RADIUS_RANGE,
      defaults.imageRadius,
    ),
    imageScale: normalizeInRange(
      source.imageScale,
      IMAGE_SCALE_RANGE,
      defaults.imageScale,
    ),
  };
};

/** Map Card → Article so the back face reuses Article's typography CSS
 * (same technique as Book). There is no Card page/paper: measure "full",
 * scroll layout, zero padding/margins — the flashcard shell supplies its
 * own box. */
export const cardSettingsToArticle = (
  settings: CardSettings,
): ArticleSettings => ({
  ...DEFAULT_ARTICLE_SETTINGS,
  theme: "minimal",
  measure: "full",
  pageLayout: "scroll",
  columnAlign: "center",
  padding: 0,
  background: "theme",
  backgroundPattern: "none",
  viewBackground: "theme",
  viewBackgroundColor: "",
  font: settings.font,
  fontSize: settings.fontSize,
  color: settings.color,
  strongColor: settings.strongColor,
  letterSpacing: settings.letterSpacing,
  lineHeight: settings.lineHeight,
  paragraphSpacing: settings.paragraphSpacing,
  paragraphIndent: settings.paragraphIndent,
  paragraphAlign: settings.paragraphAlign,
  linkStyle: settings.linkStyle,
  headers: settings.headers,
  codeStyle: settings.codeStyle,
  codeTheme: settings.codeTheme,
  codeFont: settings.codeFont,
  codeFontSize: settings.codeFontSize,
  codeFrame: settings.codeFrame,
  codeFrameColor: settings.codeFrameColor,
  codeFrameRadius: settings.codeFrameRadius,
  codeFrameBorder: settings.codeFrameBorder,
  codeFrameWidth: settings.codeFrameWidth,
  tableStyle: settings.tableStyle,
  tableBorderWidth: settings.tableBorderWidth,
  tableTransparency: settings.tableTransparency,
  tableHeaderRowBold: settings.tableHeaderRowBold,
  tableHeaderColumnBold: settings.tableHeaderColumnBold,
  tableHeaderRowAlign: settings.tableHeaderRowAlign,
  tableHeaderColumnAlign: settings.tableHeaderColumnAlign,
  tableColumnWidth: settings.tableColumnWidth,
  tableWidth: settings.tableWidth,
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
  imageWidth: settings.imageWidth as ImageWidth,
  imageAlign: settings.imageAlign as ImageAlign,
  imageWrap: settings.imageWrap as ImageWrap,
  imageBorderStyle: settings.imageBorderStyle as ImageBorderStyle,
  imageBorderWidth: settings.imageBorderWidth,
  imageBorderColor: settings.imageBorderColor,
  imageRadius: settings.imageRadius,
  imageScale: settings.imageScale,
});

/** Apply Card's typography to the back face only — the front stays the
 * fixed, prominent word/phrase display (Card-specific, not an Article
 * paper). */
export const applyCardAppearance = (
  host: HTMLElement,
  settings: CardSettings,
): void => {
  applyArticleAppearance(host, cardSettingsToArticle(settings));
  host.classList.add("jp-KuusiCard-paper");
};

/** Apply the Card-only chrome (desk pane, stage border/shadow/width, which
 * bits of UI show, the flip effect) to the `CardViewer` root. Unlike
 * `applyCardAppearance`, this is not shared Article typography — see
 * cards.css for the consuming rules, keyed off these same data attrs /
 * `--kuusi-card-*` custom properties. */
export const applyCardChrome = (
  host: HTMLElement,
  settings: CardSettings,
): void => {
  host.dataset.kuusiCardBackground = settings.background;
  if (settings.backgroundColor) {
    host.style.setProperty("--kuusi-card-desk", settings.backgroundColor);
  } else {
    host.style.removeProperty("--kuusi-card-desk");
  }
  if (settings.cardBorderColor) {
    host.style.setProperty("--kuusi-card-border-color", settings.cardBorderColor);
  } else {
    host.style.removeProperty("--kuusi-card-border-color");
  }
  host.style.setProperty(
    "--kuusi-card-border-width",
    `${settings.cardBorderWidth}px`,
  );
  host.style.setProperty("--kuusi-card-radius", `${settings.cardRadius}px`);
  host.dataset.kuusiCardShadow = settings.cardShadow;
  if (settings.cardColor) {
    host.style.setProperty("--kuusi-card-face", settings.cardColor);
  } else {
    host.style.removeProperty("--kuusi-card-face");
  }
  if (settings.frontColor) {
    host.style.setProperty("--kuusi-card-front-color", settings.frontColor);
  } else {
    host.style.removeProperty("--kuusi-card-front-color");
  }
  host.style.setProperty("--kuusi-card-width", `${settings.cardWidth}px`);
  host.style.setProperty("--kuusi-card-padding-y", `${settings.cardPaddingY}px`);
  host.style.setProperty("--kuusi-card-padding-x", `${settings.cardPaddingX}px`);
  host.dataset.kuusiCardRow = String(settings.cardsPerRow);
  host.dataset.kuusiCardFrontAlign = settings.frontAlign;
  host.dataset.kuusiCardBackAlign = settings.backAlign;
  host.dataset.kuusiCardShowStats = settings.showStats ? "1" : "0";
  host.dataset.kuusiCardFlipEnabled = settings.flipEnabled ? "1" : "0";
  host.dataset.kuusiCardShowFlipHint = settings.showFlipHint ? "1" : "0";
  // The row layout flips each card in place, one simple way: the flip effects
  // and Dual column are about the single stage, so they are switched off
  // there rather than fought rule by rule in cards.css.
  const inRow = settings.cardsPerRow > 1;
  host.dataset.kuusiCardFlipEffect = inRow ? "reveal" : settings.flipEffect;
  host.dataset.kuusiCardDualColumn =
    settings.dualColumnEnabled && !inRow ? "1" : "0";
  host.dataset.kuusiCardDualColumnAxis = settings.dualColumnAxis;
  if (settings.dualColumnDividerColor) {
    host.style.setProperty(
      "--kuusi-card-divider-color",
      settings.dualColumnDividerColor,
    );
  } else {
    host.style.removeProperty("--kuusi-card-divider-color");
  }
  host.style.setProperty(
    "--kuusi-card-divider-width",
    `${settings.dualColumnDividerWidth}px`,
  );
  host.style.setProperty("--kuusi-card-divider-style", settings.dualColumnDividerStyle);
};

export class CardSettingsManager {
  private _settings: CardSettings = { ...DEFAULT_CARD_SETTINGS };

  private _plugin: ISettingRegistry.ISettings | null = null;

  /** Hover preview overlay: shown to listeners but never persisted. */
  private _preview: CardSettings | null = null;

  private _writing = 0;

  private _listeners = new Set<(settings: CardSettings) => void>();

  readonly changed = {
    connect: (fn: (settings: CardSettings) => void) => {
      this._listeners.add(fn);
      return {
        disconnect: () => {
          this._listeners.delete(fn);
        },
      };
    },
  };

  constructor(private _registry: ISettingRegistry) {}

  get settings(): CardSettings {
    return this._preview ?? this._settings;
  }

  async ready(): Promise<void> {
    try {
      const plugin = await this._registry.load(CARD_SETTINGS_PLUGIN_ID);
      this._plugin = plugin;
      this._settings = normalizeCardSettings(plugin.composite);
      plugin.changed.connect(() => {
        if (this._writing > 0) {
          return;
        }

        this._preview = null;
        this._settings = normalizeCardSettings(plugin.composite);
        this._emit();
      });
    } catch (error) {
      console.warn(
        "jupyterlab-kuusi: Card settings unavailable, using defaults",
        error,
      );
      this._plugin = null;
      this._settings = { ...DEFAULT_CARD_SETTINGS };
    }
  }

  async update(partial: Partial<CardSettings>): Promise<void> {
    this._preview = null;
    const previous = this._settings;
    const next = normalizeCardSettings({
      ...this._settings,
      ...partial,
      headers: partial.headers ?? this._settings.headers,
    });

    this._settings = next;
    this._emit();

    if (!this._plugin) {
      return;
    }

    const writes: Promise<void>[] = [];
    (Object.keys(next) as Array<keyof CardSettings>).forEach((key) => {
      if (next[key] !== previous[key]) {
        writes.push(this._plugin!.set(key, next[key] as unknown as JSONValue));
      }
    });

    if (writes.length === 0) {
      return;
    }

    this._writing += 1;
    try {
      await Promise.all(writes);
    } finally {
      this._writing -= 1;
    }
  }

  /** Pick a theme: its name and the settings that go with it. */
  async applyTheme(theme: CardTheme): Promise<void> {
    await this.update({ theme, ...cardThemePreset(theme) });
  }

  /**
   * Show `partial` on top of the saved settings without writing it. Pass
   * null (or call update) to drop the overlay.
   */
  setPreview(partial: Partial<CardSettings> | null): void {
    this._preview = partial
      ? normalizeCardSettings({ ...this._settings, ...partial })
      : null;
    this._emit();
  }

  private _emit(): void {
    this._listeners.forEach((fn) => {
      fn(this.settings);
    });
  }
}
