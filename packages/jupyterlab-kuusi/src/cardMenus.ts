import { CAPSULE_MENU_SECONDARY, createCapsuleDropdown } from "./capsuleDropdown";
import type { KuusiTranslator } from "./kuusiI18n";
import { renderPanelWidgets, type PanelWidget } from "./panelWidgets";
import type {
  CardDualColumnAxis,
  CardHeadingLevel,
  CardOrder,
  CardFlipEffect,
  CardShadowWeight,
} from "./cardModel";
import {
  DEFAULT_CARD_SETTINGS,
  type CardBackAlign,
  type CardSettings,
  type CardSettingsManager,
  type CardTextAlign,
} from "./cardSettings";
import type { CardsPerRow } from "./cardRow";
import {
  CARD_THEMES,
  cardThemePreset,
  cardThemeSwatch,
  type CardTheme,
} from "./cardThemes";
import { createThemeCapsule } from "./themeCapsule";
import { presetMatches } from "./themeRestore";
import type { TypographyModel } from "./typographyMenus";
import { appendMenuFooterAction, createKeyedReset } from "./menuFooter";
import { mountSecondaryMenu } from "./secondaryMenu";
import {
  APPEARANCE_COLOR_SWATCHES,
  BACKGROUND_COLOR_SWATCHES,
} from "./colorPicker";
import type { ArticleBackground } from "./articleSettings";
import type { RuleLineStyle } from "./elementChromeSettings";

/** Card settings as seen by the shared Text / Paragraph / Elements menus —
 * applies to the back face only (the front stays a fixed, prominent word). */
export const createCardTypographyModel = (
  manager: CardSettingsManager,
): TypographyModel => ({
  scope: "article",
  view: "card",
  get: () => manager.settings,
  update: (partial) => {
    void manager.update(partial);
  },
  preview: (partial) => manager.setPreview(partial),
  lineHeightRange: { min: 0.9, max: 2.4, step: 0.05 },
});

/** Deck section of the Card menu: which heading level is a card's front,
 * plus deck order. */
const fillCardDeckSection = (
  panel: HTMLElement,
  manager: CardSettingsManager,
  t: KuusiTranslator,
  rebuild: () => void,
): void => {
  const settings: CardSettings = manager.settings;
  renderPanelWidgets(panel, [
    {
      kind: "choice",
      sectionLabel: t.layout(),
      value: String(settings.cardsPerRow),
      options: [
        {
          value: "1",
          label: t.cardLayoutSingle(),
          title: t.cardLayoutSingleTitle(),
        },
        ...([3, 4, 5] as const).map((n) => ({
          value: String(n),
          label: t.cardLayoutRow(n),
          title: t.cardLayoutRowTitle(n),
        })),
      ],
      onChange: (value) => {
        void manager.update({ cardsPerRow: Number(value) as CardsPerRow });
        rebuild();
      },
    },
    {
      kind: "choice",
      sectionLabel: t.cardFrontHeadingLevel(),
      value: String(settings.frontHeadingLevel),
      options: [
        { value: "2", label: t.cardHeadingH2(), title: t.cardHeadingH2Title() },
        { value: "3", label: t.cardHeadingH3(), title: t.cardHeadingH3Title() },
        { value: "4", label: t.cardHeadingH4(), title: t.cardHeadingH4Title() },
      ],
      onChange: (value) => {
        void manager.update({
          frontHeadingLevel: Number(value) as CardHeadingLevel,
        });
      },
    },
    {
      kind: "choice",
      sectionLabel: t.cardOrder(),
      value: settings.order,
      options: [
        {
          value: "sequential",
          label: t.cardOrderSequential(),
          title: t.cardOrderSequentialTitle(),
        },
        {
          value: "shuffle",
          label: t.cardOrderShuffle(),
          title: t.cardOrderShuffleTitle(),
        },
        {
          value: "priority",
          label: t.cardOrderPriority(),
          title: t.cardOrderPriorityTitle(),
        },
      ],
      onChange: (value) => {
        void manager.update({ order: value as CardOrder });
      },
    },
  ]);
};

type CardAppearanceSection =
  | "background"
  | "deck"
  | "shape"
  | "flip"
  | "stats"
  | "dualColumn";

/** The two capsule menus made from what used to be "Appearance": Desk holds
 * the desk's background; Card holds the deck, the card itself, flip, stats
 * and the dual column. */
export type CardMenuKind = "desk" | "card";

const lastCardSection: Record<CardMenuKind, CardAppearanceSection> = {
  desk: "background",
  card: "deck",
};

/** Theme capsule: the named bundles of desk, card face, border and text colors. */
const cardThemeLabels = (
  t: KuusiTranslator,
): Record<CardTheme, string> => ({
  classic: t.slidesThemeClassic(),
  paper: t.slidesThemePaper(),
  night: t.slidesThemeNight(),
  sepia: t.cardThemeSepia(),
  forest: t.slidesThemeForest(),
  ocean: t.slidesThemeOcean(),
  mono: t.cardThemeMono(),
});

const createCardThemeThumbnail = (theme: CardTheme): HTMLElement => {
  const swatch = cardThemeSwatch(theme);
  const preview = document.createElement("span");
  preview.className = "jp-KuusiCardTheme-preview";
  preview.setAttribute("aria-hidden", "true");
  preview.style.background = swatch.desk;
  const card = document.createElement("span");
  card.className = "jp-KuusiCardTheme-previewCard";
  card.style.background = swatch.face;
  card.style.border = `${swatch.borderWidth}px solid ${swatch.border}`;
  card.style.borderRadius = `${swatch.radius}px`;
  card.style.color = swatch.text;
  card.textContent = "Aa";
  preview.appendChild(card);
  return preview;
};

export const createCardThemeToolbar = (
  root: HTMLElement,
  manager: CardSettingsManager,
  t: KuusiTranslator,
): HTMLElement => {
  const labels = cardThemeLabels(t);
  return createThemeCapsule({
    root,
    t,
    toolbarClass: "jp-KuusiCard-theme-toolbar",
    dropdownClass: "jp-KuusiCardThemeDropdown",
    triggerClass: "jp-KuusiCardThemeDropdown-trigger",
    ariaLabel: t.theme(),
    themes: () =>
      CARD_THEMES.map((value) => ({
        value,
        label: labels[value],
        title: t.cardThemeTitle(labels[value]),
      })),
    current: () => manager.settings.theme,
    thumbnail: (value) => createCardThemeThumbnail(value as CardTheme),
    apply: (value) => manager.applyTheme(value as CardTheme),
    preview: (value) =>
      manager.setPreview(
        value === null
          ? null
          : { theme: value as CardTheme, ...cardThemePreset(value as CardTheme) },
      ),
    isCustomized: () =>
      !presetMatches(manager.settings, cardThemePreset(manager.settings.theme)),
    connect: (listener) => manager.changed.connect(listener),
  });
};

const CARD_DESK_KEYS = [
  "background",
  "backgroundColor",
] as const satisfies ReadonlyArray<keyof CardSettings>;

const CARD_APPEARANCE_KEYS = [
  "cardColor",
  "frontColor",
  "cardBorderColor",
  "cardBorderWidth",
  "cardRadius",
  "cardShadow",
  "cardWidth",
  "cardPaddingY",
  "cardPaddingX",
  "frontAlign",
  "backAlign",
  "showStats",
  "flipEnabled",
  "showFlipHint",
  "flipEffect",
  "dualColumnEnabled",
  "dualColumnDividerColor",
  "dualColumnDividerWidth",
  "dualColumnDividerStyle",
  "dualColumnAxis",
] as const satisfies ReadonlyArray<keyof CardSettings>;

const createBackgroundPreview = (background: ArticleBackground): HTMLElement => {
  const preview = document.createElement("span");
  preview.className = "jp-KuusiArticleView-preview";
  preview.dataset.kuusiArticleViewPreview = background;
  preview.setAttribute("aria-hidden", "true");
  return preview;
};

const getCardBackgrounds = (
  t: KuusiTranslator,
): Array<{ value: ArticleBackground; label: string; title: string }> => [
  { value: "theme", label: t.pageTheme(), title: t.pageThemeTitle() },
  { value: "paper", label: t.pagePaper(), title: t.pagePaperTitle() },
  {
    value: "newspaper",
    label: t.pageNewspaper(),
    title: t.pageNewspaperTitle(),
  },
  { value: "eye-care", label: t.pageEyeCare(), title: t.pageEyeCareTitle() },
  { value: "ink", label: t.pageInk(), title: t.pageInkTitle() },
  { value: "sepia", label: t.pageSepia(), title: t.pageSepiaTitle() },
  { value: "mist", label: t.pageMist(), title: t.pageMistTitle() },
];

/** Desk and Card capsules (see `CardMenuKind`). Separate from the shared
 * Text / Paragraph / Elements typography capsules, which only govern the
 * back face's content. */
export const createCardAppearanceToolbar = (
  root: HTMLElement,
  manager: CardSettingsManager,
  t: KuusiTranslator,
  kind: CardMenuKind = "card",
): HTMLElement => {
  const isDesk = kind === "desk";
  const triggerLabel = isDesk ? t.desk() : t.cardMenu();
  const reset = createKeyedReset<CardSettings>({
    keys: isDesk ? CARD_DESK_KEYS : CARD_APPEARANCE_KEYS,
    getSettings: () => manager.settings,
    // Back to the current theme's look, not to Classic.
    baseline: (settings) => ({
      ...DEFAULT_CARD_SETTINGS,
      ...cardThemePreset(settings.theme),
    }),
    update: (partial) => manager.update(partial),
  });

  return createCapsuleDropdown(root, {
    isCustomized: reset.isCustomized,
    connectSync: (listener) => manager.changed.connect(listener),
    footer: (menu, rebuild) => {
      appendMenuFooterAction(menu, {
        label: t.cardResetAppearance(),
        title: t.cardResetAppearanceTitle(),
        disabled: !reset.isCustomized(),
        onClick: () => {
          reset.reset();
          rebuild();
        },
      });
    },
    toolbarClass: `jp-KuusiCard-${kind}-toolbar jp-KuusiCard-appearance-toolbar`,
    dropdownClass: "jp-KuusiCardAppearanceDropdown",
    triggerClass: "jp-KuusiCardAppearanceDropdown-trigger",
    ariaLabel: triggerLabel,
    triggerLabel,
    menuClassName: CAPSULE_MENU_SECONDARY,
    fillMenu: (menu, rebuild) => {
      const settings = manager.settings;
      mountSecondaryMenu<CardAppearanceSection>(menu, {
        ariaLabel: triggerLabel,
        sections: isDesk
          ? [{ id: "background", label: t.background() }]
          : [
              { id: "deck", label: t.cardDeck() },
              { id: "shape", label: t.cardShapeSection() },
              { id: "flip", label: t.cardFlipSection() },
              { id: "stats", label: t.cardStatsSection() },
              { id: "dualColumn", label: t.cardDualColumnSection() },
            ],
        getActive: () => lastCardSection[kind],
        setActive: (id) => {
          lastCardSection[kind] = id;
        },
        fillSection: (id, panel) => {
          if (id === "deck") {
            fillCardDeckSection(panel, manager, t, rebuild);
            return;
          }

          if (id === "background") {
            renderPanelWidgets(panel, [
              {
                kind: "choice",
                sectionLabel: t.color(),
                value: settings.backgroundColor ? "" : settings.background,
                options: getCardBackgrounds(t).map(({ value, label, title }) => ({
                  value,
                  label,
                  title,
                  preview: () => createBackgroundPreview(value),
                })),
                onChange: (value) => {
                  void manager.update({
                    background: value as ArticleBackground,
                    backgroundColor: "",
                  });
                  rebuild();
                },
              },
              {
                kind: "color",
                sectionLabel: t.backgroundCustomColor(),
                value: settings.backgroundColor,
                swatches: BACKGROUND_COLOR_SWATCHES,
                onChange: (color) => {
                  void manager.update({ backgroundColor: color });
                },
              },
            ]);
            return;
          }

          if (id === "shape") {
            renderPanelWidgets(panel, [
              {
                kind: "color",
                sectionLabel: t.cardFaceColor(),
                value: settings.cardColor,
                swatches: BACKGROUND_COLOR_SWATCHES,
                includeDefaultSwatch: true,
                onChange: (color) => {
                  void manager.update({ cardColor: color });
                },
              },
              {
                kind: "color",
                sectionLabel: t.cardFrontColor(),
                value: settings.frontColor,
                swatches: APPEARANCE_COLOR_SWATCHES,
                includeDefaultSwatch: true,
                onChange: (color) => {
                  void manager.update({ frontColor: color });
                },
              },
              {
                kind: "color",
                sectionLabel: t.cardBorderColor(),
                value: settings.cardBorderColor,
                swatches: APPEARANCE_COLOR_SWATCHES,
                onChange: (color) => {
                  void manager.update({ cardBorderColor: color });
                },
              },
              {
                kind: "slider",
                label: t.cardBorderWidth(),
                value: settings.cardBorderWidth,
                min: 0,
                max: 4,
                step: 0.5,
                onChange: (value) => {
                  void manager.update({ cardBorderWidth: value });
                },
              },
              {
                kind: "slider",
                label: t.cardRadius(),
                value: settings.cardRadius,
                min: 0,
                max: 32,
                step: 1,
                onChange: (value) => {
                  void manager.update({ cardRadius: value });
                },
              },
              {
                kind: "choice",
                sectionLabel: t.cardShadow(),
                value: settings.cardShadow,
                options: [
                  {
                    value: "none",
                    label: t.cardShadowNone(),
                    title: t.cardShadowNoneTitle(),
                  },
                  {
                    value: "light",
                    label: t.cardShadowLight(),
                    title: t.cardShadowLightTitle(),
                  },
                  {
                    value: "normal",
                    label: t.cardShadowNormal(),
                    title: t.cardShadowNormalTitle(),
                  },
                  {
                    value: "strong",
                    label: t.cardShadowStrong(),
                    title: t.cardShadowStrongTitle(),
                  },
                ],
                onChange: (value) => {
                  void manager.update({ cardShadow: value as CardShadowWeight });
                },
              },
              {
                kind: "choice",
                sectionLabel: t.cardFrontAlign(),
                value: settings.frontAlign,
                options: [
                  { value: "left", label: t.alignLeft() },
                  { value: "center", label: t.alignCenter() },
                  { value: "right", label: t.alignRight() },
                ],
                onChange: (value) => {
                  void manager.update({ frontAlign: value as CardTextAlign });
                },
              },
              {
                kind: "choice",
                sectionLabel: t.cardBackAlign(),
                value: settings.backAlign,
                options: [
                  { value: "auto", label: t.tableAlignAuto() },
                  { value: "left", label: t.alignLeft() },
                  { value: "center", label: t.alignCenter() },
                  { value: "right", label: t.alignRight() },
                ],
                onChange: (value) => {
                  void manager.update({ backAlign: value as CardBackAlign });
                },
              },
              {
                kind: "slider",
                label: t.cardWidth(),
                value: settings.cardWidth,
                min: 480,
                max: 840,
                step: 10,
                onChange: (value) => {
                  void manager.update({ cardWidth: value });
                },
              },
              {
                kind: "slider",
                label: t.cardPaddingY(),
                value: settings.cardPaddingY,
                min: 12,
                max: 48,
                step: 2,
                onChange: (value) => {
                  void manager.update({ cardPaddingY: value });
                },
              },
              {
                kind: "slider",
                label: t.cardPaddingX(),
                value: settings.cardPaddingX,
                min: 12,
                max: 48,
                step: 2,
                onChange: (value) => {
                  void manager.update({ cardPaddingX: value });
                },
              },
            ]);
            return;
          }

          if (id === "stats") {
            renderPanelWidgets(panel, [
              {
                kind: "toggle",
                label: t.cardShowStats(),
                title: t.cardShowStatsTitle(),
                value: settings.showStats,
                onChange: (value) => {
                  void manager.update({ showStats: value });
                },
              },
            ]);
            return;
          }

          if (id === "dualColumn") {
            renderPanelWidgets(panel, [
              {
                kind: "toggle",
                label: t.cardDualColumnEnabled(),
                title: t.cardDualColumnEnabledTitle(),
                value: settings.dualColumnEnabled,
                onChange: (value) => {
                  // Flip3D only makes sense as a whole-card two-sided rotation
                  // (see cards.css) — turning this layout on while it's
                  // selected has nothing to animate, so fall back to reveal.
                  // Symmetrically, turning the layout off while "Page turn"
                  // (dualColumn, which only exists inside this layout) is
                  // selected falls back the same way.
                  const patch: Partial<CardSettings> = { dualColumnEnabled: value };
                  if (value && settings.flipEffect === "flip3d") {
                    patch.flipEffect = "reveal";
                  }
                  if (!value && settings.flipEffect === "dualColumn") {
                    patch.flipEffect = "reveal";
                  }
                  void manager.update(patch);
                  rebuild();
                },
              },
              // Only matters once the layout is actually on — hidden rather
              // than disabled, same as "empty follows preset" elsewhere here.
              ...(settings.dualColumnEnabled
                ? ([
                    {
                      kind: "color",
                      sectionLabel: t.cardDualColumnDividerColor(),
                      value: settings.dualColumnDividerColor,
                      swatches: APPEARANCE_COLOR_SWATCHES,
                      onChange: (color: string) => {
                        void manager.update({ dualColumnDividerColor: color });
                      },
                    },
                    {
                      kind: "slider",
                      label: t.cardDualColumnDividerWidth(),
                      value: settings.dualColumnDividerWidth,
                      min: 0,
                      max: 4,
                      step: 0.5,
                      onChange: (value: number) => {
                        void manager.update({ dualColumnDividerWidth: value });
                      },
                    },
                    {
                      kind: "choice",
                      sectionLabel: t.cardDualColumnDividerStyle(),
                      value: settings.dualColumnDividerStyle,
                      options: [
                        { value: "solid", label: t.hrStyleSolid(), title: t.hrStyleSolid() },
                        {
                          value: "dashed",
                          label: t.hrStyleDashed(),
                          title: t.hrStyleDashed(),
                        },
                        {
                          value: "dotted",
                          label: t.hrStyleDotted(),
                          title: t.hrStyleDotted(),
                        },
                        {
                          value: "double",
                          label: t.hrStyleDouble(),
                          title: t.hrStyleDouble(),
                        },
                      ],
                      onChange: (value: string) => {
                        void manager.update({
                          dualColumnDividerStyle: value as RuleLineStyle,
                        });
                      },
                    },
                    {
                      kind: "choice",
                      sectionLabel: t.cardDualColumnAxis(),
                      value: settings.dualColumnAxis,
                      options: [
                        {
                          value: "vertical",
                          label: t.cardDualColumnAxisVertical(),
                          title: t.cardDualColumnAxisVerticalTitle(),
                        },
                        {
                          value: "horizontal",
                          label: t.cardDualColumnAxisHorizontal(),
                          title: t.cardDualColumnAxisHorizontalTitle(),
                        },
                      ],
                      onChange: (value: string) => {
                        void manager.update({
                          dualColumnAxis: value as CardDualColumnAxis,
                        });
                      },
                    },
                  ] satisfies PanelWidget[])
                : []),
            ]);
            return;
          }

          renderPanelWidgets(panel, [
            {
              kind: "toggle",
              label: t.cardFlipEnabled(),
              title: t.cardFlipEnabledTitle(),
              value: settings.flipEnabled,
              onChange: (value) => {
                void manager.update({ flipEnabled: value });
                rebuild();
              },
            },
            // Only matters once there is a flip to hint at or animate —
            // hidden rather than disabled, same as "empty follows preset"
            // elsewhere in this file: nothing to show when there is no choice.
            ...(settings.flipEnabled
              ? ([
                  {
                    kind: "toggle",
                    label: t.cardShowFlipHint(),
                    title: t.cardShowFlipHintTitle(),
                    value: settings.showFlipHint,
                    onChange: (value: boolean) => {
                      void manager.update({ showFlipHint: value });
                    },
                  },
                  {
                    kind: "choice",
                    sectionLabel: t.cardFlipEffect(),
                    value: settings.flipEffect,
                    options: [
                      {
                        value: "reveal",
                        label: t.cardFlipEffectReveal(),
                        title: t.cardFlipEffectRevealTitle(),
                      },
                      {
                        value: "fade",
                        label: t.cardFlipEffectFade(),
                        title: t.cardFlipEffectFadeTitle(),
                      },
                      // Flip3D (a whole-card two-sided rotation) has nothing
                      // to rotate once the front/back are two permanent
                      // side-by-side panes instead of one box — hidden while
                      // Dual column is on, same as the other gated choices.
                      ...(settings.dualColumnEnabled
                        ? []
                        : [
                            {
                              value: "flip3d",
                              label: t.cardFlipEffectFlip3d(),
                              title: t.cardFlipEffectFlip3dTitle(),
                            },
                          ]),
                      {
                        value: "dualColumn",
                        label: t.cardFlipEffectDualColumn(),
                        title: t.cardFlipEffectDualColumnTitle(),
                      },
                    ],
                    onChange: (value: string) => {
                      const patch: Partial<CardSettings> = {
                        flipEffect: value as CardFlipEffect,
                      };
                      if (value === "dualColumn") {
                        patch.dualColumnEnabled = true;
                      }
                      void manager.update(patch);
                      rebuild();
                    },
                  },
                ] satisfies PanelWidget[])
              : []),
          ]);
        },
      });
    },
  });
};
