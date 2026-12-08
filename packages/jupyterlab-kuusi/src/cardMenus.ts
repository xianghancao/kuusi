import { CAPSULE_MENU_SECONDARY, createCapsuleDropdown } from "./capsuleDropdown";
import type { KuusiTranslator } from "./kuusiI18n";
import { renderPanelWidgets } from "./panelWidgets";
import type {
  CardHeadingLevel,
  CardOrder,
  CardFlipEffect,
  CardShadowWeight,
} from "./cardModel";
import {
  DEFAULT_CARD_SETTINGS,
  type CardSettings,
  type CardSettingsManager,
} from "./cardSettings";
import type { TypographyModel } from "./typographyMenus";
import { appendMenuFooterAction, createKeyedReset } from "./menuFooter";
import { mountSecondaryMenu } from "./secondaryMenu";
import {
  APPEARANCE_COLOR_SWATCHES,
  BACKGROUND_COLOR_SWATCHES,
} from "./colorPicker";
import type { ArticleBackground } from "./articleSettings";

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

/** Deck capsule: which heading level is a card's front, plus deck order. */
export const createCardDeckToolbar = (
  root: HTMLElement,
  manager: CardSettingsManager,
  t: KuusiTranslator,
): HTMLElement =>
  createCapsuleDropdown(root, {
    connectSync: (listener) => manager.changed.connect(listener),
    toolbarClass: "jp-KuusiCard-deck-toolbar",
    dropdownClass: "jp-KuusiCardDeckDropdown",
    triggerClass: "jp-KuusiCardDeckDropdown-trigger",
    ariaLabel: t.cardDeck(),
    triggerLabel: t.cardDeck(),
    menuClassName: CAPSULE_MENU_SECONDARY,
    fillMenu: (menu) => {
      const settings: CardSettings = manager.settings;
      renderPanelWidgets(menu, [
        {
          kind: "choice",
          sectionLabel: t.cardFrontHeadingLevel(),
          value: String(settings.frontHeadingLevel),
          options: [
            { value: "2", label: t.cardHeadingH2(), title: t.cardHeadingH2Title() },
            { value: "3", label: t.cardHeadingH3(), title: t.cardHeadingH3Title() },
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
    },
  });

type CardAppearanceSection = "background" | "shape" | "display";

let lastCardAppearanceSection: CardAppearanceSection = "background";

const CARD_APPEARANCE_KEYS = [
  "background",
  "backgroundColor",
  "cardBorderColor",
  "cardBorderWidth",
  "cardRadius",
  "cardShadow",
  "cardWidth",
  "showStats",
  "showFlipHint",
  "flipEffect",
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

/** Appearance capsule: desk background, the card's own border/shadow/
 * radius/width, which bits of UI show, and the flip effect. Separate from
 * the shared Text/Paragraph/Elements typography capsule, which only governs
 * the back face's content. */
export const createCardAppearanceToolbar = (
  root: HTMLElement,
  manager: CardSettingsManager,
  t: KuusiTranslator,
): HTMLElement => {
  const reset = createKeyedReset<CardSettings>({
    keys: CARD_APPEARANCE_KEYS,
    getSettings: () => manager.settings,
    baseline: () => ({ ...DEFAULT_CARD_SETTINGS }),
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
    toolbarClass: "jp-KuusiCard-appearance-toolbar",
    dropdownClass: "jp-KuusiCardAppearanceDropdown",
    triggerClass: "jp-KuusiCardAppearanceDropdown-trigger",
    ariaLabel: t.cardAppearance(),
    triggerLabel: t.cardAppearance(),
    menuClassName: CAPSULE_MENU_SECONDARY,
    fillMenu: (menu, rebuild) => {
      const settings = manager.settings;
      mountSecondaryMenu<CardAppearanceSection>(menu, {
        ariaLabel: t.cardAppearance(),
        sections: [
          { id: "background", label: t.background() },
          { id: "shape", label: t.cardShapeSection() },
          { id: "display", label: t.cardDisplaySection() },
        ],
        getActive: () => lastCardAppearanceSection,
        setActive: (id) => {
          lastCardAppearanceSection = id;
        },
        fillSection: (id, panel) => {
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
                kind: "slider",
                label: t.cardWidth(),
                value: settings.cardWidth,
                min: 400,
                max: 900,
                step: 10,
                onChange: (value) => {
                  void manager.update({ cardWidth: value });
                },
              },
            ]);
            return;
          }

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
            {
              kind: "toggle",
              label: t.cardShowFlipHint(),
              title: t.cardShowFlipHintTitle(),
              value: settings.showFlipHint,
              onChange: (value) => {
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
                {
                  value: "flip3d",
                  label: t.cardFlipEffectFlip3d(),
                  title: t.cardFlipEffectFlip3dTitle(),
                },
              ],
              onChange: (value) => {
                void manager.update({ flipEffect: value as CardFlipEffect });
              },
            },
          ]);
        },
      });
    },
  });
};
