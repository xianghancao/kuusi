import { CAPSULE_MENU_SECONDARY, createCapsuleDropdown } from "./capsuleDropdown";
import type { KuusiTranslator } from "./kuusiI18n";
import { renderPanelWidgets } from "./panelWidgets";
import type { CardHeadingLevel, CardOrder } from "./cardModel";
import { type CardSettings, type CardSettingsManager } from "./cardSettings";
import type { TypographyModel } from "./typographyMenus";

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
