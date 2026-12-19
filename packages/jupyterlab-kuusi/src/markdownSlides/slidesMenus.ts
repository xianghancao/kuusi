import { createThemeCapsule } from "../themeCapsule";
import { appendMenuFooterAction, createKeyedReset } from "../menuFooter";
import { createKuusiTranslator, type KuusiTranslator } from "../kuusiI18n";
import {
  CAPSULE_MENU_SECONDARY,
  createCapsuleDropdown,
} from "../capsuleDropdown";
import { presetMatches } from "../themeRestore";
import { APPEARANCE_COLOR_SWATCHES } from "../colorPicker";
import { renderPanelWidgets } from "../panelWidgets";
import { mountSecondaryMenu } from "../secondaryMenu";
import { buildStatusPanelWidgets } from "../statusDisplay";
import type { TypographyModel } from "../typographyMenus";
import {
  DEFAULT_SLIDES_SETTINGS,
  SLIDES_LINE_HEIGHT_RANGE,
  SLIDES_HEADER_HEIGHT_RANGE,
  SLIDES_CHROME_FONT_SIZE_RANGE,
  SLIDES_FOOTER_RULE_RANGE,
  SLIDES_CHROME_OPACITY_RANGE,
  SLIDES_PROGRESS_HEIGHT_RANGE,
  SLIDES_PADDING_RANGE,
  matchingSlidesPaddingPreset,
  slidesPaddingAxes,
  slidesThemeChrome,
  type SlidesSettings,
  type SlidesContentAlign,
  type SlidesTitleAlign,
  type SlidesHeaderSource,
  type SlidesPadding,
  type SlidesPageNumberStyle,
  type SlidesRatio,
  type SlidesSettingsManager,
  type SlidesTheme,
  type PageNumberStart,
} from "./slidesSettings";
import type { MarkdownSlideSplitMode } from "./splitMarkdownSlides";
import type { MindMapFont } from "../fontToolbar";
import { buildFontWidgets, getTextAlignOptions } from "../typographyMenus";
import {
  IMAGE_BORDER_RANGE,
  IMAGE_RADIUS_RANGE,
  type ImageBorderStyle,
  type TextAlign,
} from "../typographySettings";

type PageSection =
  | "ratio"
  | "split"
  | "align"
  | "padding"
  | "title"
  | "look"
  | "header"
  | "headerStyle"
  | "footer"
  | "footerStyle"
  | "pageNumber"
  | "progress";

type DeskSection = "status" | "controls" | "notes";

let lastPageSection: PageSection = "ratio";

let lastDeskSection: DeskSection = "status";

/** Slides settings as seen by the shared Text / Paragraph / Headings / Code menus. */
export const createSlidesTypographyModel = (
  manager: SlidesSettingsManager,
): TypographyModel => ({
  scope: "slides",
  view: "slides",
  get: () => {
    const settings = manager.settings;
    return { ...settings, color: settings.textColor };
  },
  update: (partial) => {
    const { color, ...rest } = partial;
    void manager.update(
      color === undefined ? rest : { ...rest, textColor: color },
    );
  },
  preview: (partial) => {
    if (!partial) {
      manager.setPreview(null);
      return;
    }
    const { color, ...rest } = partial;
    manager.setPreview(
      color === undefined ? rest : { ...rest, textColor: color },
    );
  },
  extras: {
    table: () => {
      const t = createKuusiTranslator();
      const { tableFontPercent } = manager.settings;
      return [
        {
          kind: "slider" as const,
          label: t.tableFontSize(),
          value: tableFontPercent,
          min: 60,
          max: 100,
          step: 5,
          formatValue: (value: number) => `${value}%`,
          onChange: (value: number) => {
            void manager.update({ tableFontPercent: Math.round(value) });
          },
        },
      ];
    },
  },
  lineHeightRange: SLIDES_LINE_HEIGHT_RANGE,
});

const getThemes = (
  t: KuusiTranslator,
): Array<{ value: SlidesTheme; label: string; title: string }> => [
  {
    value: "classic",
    label: t.slidesThemeClassic(),
    title: t.slidesThemeClassicTitle(),
  },
  {
    value: "night",
    label: t.slidesThemeNight(),
    title: t.slidesThemeNightTitle(),
  },
  {
    value: "forest",
    label: t.slidesThemeForest(),
    title: t.slidesThemeForestTitle(),
  },
  {
    value: "ocean",
    label: t.slidesThemeOcean(),
    title: t.slidesThemeOceanTitle(),
  },
  {
    value: "slate",
    label: t.slidesThemeSlate(),
    title: t.slidesThemeSlateTitle(),
  },
  {
    value: "paper",
    label: t.slidesThemePaper(),
    title: t.slidesThemePaperTitle(),
  },
  {
    value: "metropolis",
    label: t.slidesThemeMetropolis(),
    title: t.slidesThemeMetropolisTitle(),
  },
  {
    value: "madrid",
    label: t.slidesThemeMadrid(),
    title: t.slidesThemeMadridTitle(),
  },
  {
    value: "berlin",
    label: t.slidesThemeBerlin(),
    title: t.slidesThemeBerlinTitle(),
  },
  {
    value: "copenhagen",
    label: t.slidesThemeCopenhagen(),
    title: t.slidesThemeCopenhagenTitle(),
  },
  {
    value: "singapore",
    label: t.slidesThemeSingapore(),
    title: t.slidesThemeSingaporeTitle(),
  },
];

const getRatios = (
  t: KuusiTranslator,
): Array<{ value: SlidesRatio; label: string; title: string }> => [
  {
    value: "16:9",
    label: t.slidesRatioWidescreen(),
    title: t.slidesRatioWidescreenTitle(),
  },
  {
    value: "4:3",
    label: t.slidesRatioClassic(),
    title: t.slidesRatioClassicTitle(),
  },
  {
    value: "1:1",
    label: t.slidesRatioSquare(),
    title: t.slidesRatioSquareTitle(),
  },
];

const getSplitModes = (
  t: KuusiTranslator,
): Array<{ value: MarkdownSlideSplitMode; label: string; title: string }> => [
  {
    value: "auto",
    label: t.slidesSplitAuto(),
    title: t.slidesSplitAutoTitle(),
  },
  {
    value: "rules",
    label: t.slidesSplitRules(),
    title: t.slidesSplitRulesTitle(),
  },
  {
    value: "headings",
    label: t.slidesSplitHeadings(),
    title: t.slidesSplitHeadingsTitle(),
  },
];

const getPaddings = (
  t: KuusiTranslator,
): Array<{ value: SlidesPadding; label: string; title: string }> => [
  {
    value: "compact",
    label: t.paddingCompact(),
    title: t.slidesPaddingCompactTitle(),
  },
  {
    value: "normal",
    label: t.slidesPaddingNormal(),
    title: t.slidesPaddingNormalTitle(),
  },
  {
    value: "loose",
    label: t.paddingLoose(),
    title: t.slidesPaddingLooseTitle(),
  },
];

const getAligns = (
  t: KuusiTranslator,
): Array<{ value: SlidesContentAlign; label: string; title: string }> => [
  {
    value: "top",
    label: t.slidesAlignTop(),
    title: t.slidesAlignTopTitle(),
  },
  {
    value: "center",
    label: t.alignCenter(),
    title: t.slidesAlignCenterTitle(),
  },
  {
    value: "bottom",
    label: t.slidesAlignBottom(),
    title: t.slidesAlignBottomTitle(),
  },
];

const createThemeThumbnail = (theme: SlidesTheme): HTMLElement => {
  const preview = document.createElement("span");
  preview.className = `jp-KuusiSlidesTheme-preview jp-KuusiSlidesTheme-preview--${theme}`;
  preview.setAttribute("aria-hidden", "true");
  const title = document.createElement("span");
  title.className = "jp-KuusiSlidesTheme-previewTitle";
  title.textContent = "Aa";
  preview.appendChild(title);
  return preview;
};


/** Theme presets, with the accent color below the list. */
export const createSlidesThemeToolbar = (
  root: HTMLElement,
  manager: SlidesSettingsManager,
  t: KuusiTranslator,
): HTMLElement =>
  createThemeCapsule({
    root,
    t,
    toolbarClass: "jp-KuusiSlides-theme-toolbar",
    dropdownClass: "jp-KuusiSlidesThemeDropdown",
    triggerClass: "jp-KuusiSlidesThemeDropdown-trigger",
    ariaLabel: t.slidesTheme(),
    themes: () => getThemes(t),
    current: () => manager.settings.theme,
    thumbnail: (value) => createThemeThumbnail(value as SlidesTheme),
    apply: (value) => manager.applyTheme(value as SlidesTheme),
    preview: (value) =>
      manager.setPreview(
        value === null
          ? null
          : {
              theme: value as SlidesTheme,
              ...slidesThemeChrome(value as SlidesTheme),
            },
      ),
    isCustomized: () =>
      !presetMatches(
        manager.settings,
        slidesThemeChrome(manager.settings.theme),
      ),
    connect: (listener) => manager.changed.connect(listener),
    appendExtra: (menu) => {
      const accent = document.createElement("div");
      accent.className = "jp-KuusiSlidesThemeDropdown-accent";
      renderPanelWidgets(accent, [
        {
          kind: "color",
          sectionLabel: t.slidesAccentColor(),
          value: manager.settings.accentColor,
          swatches: APPEARANCE_COLOR_SWATCHES,
          includeDefaultSwatch: true,
          // No rebuild: keeps the native color picker open.
          onChange: (color) => {
            void manager.update({ accentColor: color });
          },
        },
      ]);
      menu.appendChild(accent);
    },
  });

/** Desk: status readout, presentation controls, and speaker notes chrome. */
const SLIDES_DESK_KEYS = [
  "showTextCount",
  "showPageCount",
  "showFileSize",
  "showNavButtons",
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
] as const satisfies ReadonlyArray<keyof SlidesSettings>;

const getNoteBorderStyleOptions = (
  t: KuusiTranslator,
): Array<{ value: ImageBorderStyle; label: string; title: string }> => [
  {
    value: "none",
    label: t.imageBorderNone(),
    title: t.imageBorderNoneTitle(),
  },
  {
    value: "solid",
    label: t.imageBorderSolid(),
    title: t.imageBorderSolidTitle(),
  },
  {
    value: "dashed",
    label: t.imageBorderDashed(),
    title: t.imageBorderDashedTitle(),
  },
  {
    value: "dotted",
    label: t.imageBorderDotted(),
    title: t.imageBorderDottedTitle(),
  },
  {
    value: "double",
    label: t.imageBorderDouble(),
    title: t.imageBorderDoubleTitle(),
  },
];

/** Page: stage layout + look + header / footer / progress. */
const SLIDES_PAGE_KEYS = [
  "ratio",
  "splitMode",
  "contentAlign",
  "padding",
  "paddingX",
  "paddingY",
  "titlePaddingTop",
  "titlePaddingRight",
  "titlePaddingBottom",
  "titlePaddingLeft",
  "titleAlign",
  "titleBodyAlign",
  "stageShadow",
  "stageRadius",
  "showHeader",
  "headerStart",
  "headerSource",
  "headerCustomText",
  "headerHeight",
  "headerFont",
  "headerFontSize",
  "headerColor",
  "headerTextColor",
  "headerOpacity",
  "showFooter",
  "footerStart",
  "footerText",
  "footerLeftText",
  "footerCenterText",
  "footerRightText",
  "showPageNumber",
  "pageNumberStyle",
  "pageNumberAlign",
  "pageNumberStart",
  "footerRuleWidth",
  "footerColor",
  "footerBackground",
  "footerOpacity",
  "footerFont",
  "footerFontSize",
  "showProgress",
  "progressHeight",
  "progressColor",
  "progressOpacity",
  "progressShadow",
] as const satisfies ReadonlyArray<keyof SlidesSettings>;

/** Desk capsule: status + nav / notes controls around the stage. */
export const createSlidesDeskToolbar = (
  root: HTMLElement,
  manager: SlidesSettingsManager,
  t: KuusiTranslator,
): HTMLElement => {
  const deskReset = createKeyedReset<SlidesSettings>({
    keys: SLIDES_DESK_KEYS,
    getSettings: () => manager.settings,
    baseline: () => ({ ...DEFAULT_SLIDES_SETTINGS }),
    update: (partial) => manager.update(partial),
  });

  return createCapsuleDropdown(root, {
    isCustomized: deskReset.isCustomized,
    connectSync: (listener) => manager.changed.connect(listener),
    footer: (menu, rebuild) => {
      appendMenuFooterAction(menu, {
        label: t.resetPageSettings(),
        title: t.resetPageSettingsTitle(),
        disabled: !deskReset.isCustomized(),
        onClick: () => {
          deskReset.reset();
          rebuild();
        },
      });
    },
    toolbarClass: "jp-KuusiSlides-desk-toolbar",
    dropdownClass: "jp-KuusiSlidesDeskDropdown",
    triggerClass: "jp-KuusiSlidesDeskDropdown-trigger",
    ariaLabel: t.deskTitle(),
    triggerLabel: t.desk(),
    menuClassName: CAPSULE_MENU_SECONDARY,
    fillMenu: (menu, rebuild) => {
      mountSecondaryMenu<DeskSection>(menu, {
        ariaLabel: t.deskTitle(),
        sections: [
          { id: "status", label: t.backgroundStatusSection() },
          { id: "controls", label: t.deskControls() },
          { id: "notes", label: t.articleNote() },
        ],
        getActive: () => lastDeskSection,
        setActive: (id) => {
          lastDeskSection = id;
        },
        fillSection: (id, panel) => {
          if (id === "status") {
            renderPanelWidgets(
              panel,
              buildStatusPanelWidgets(
                t,
                {
                  getShowTextCount: () => manager.settings.showTextCount,
                  onShowTextCountChange: (show) => {
                    void manager.update({ showTextCount: show });
                  },
                  getShowPageCount: () => manager.settings.showPageCount,
                  onShowPageCountChange: (show) => {
                    void manager.update({ showPageCount: show });
                  },
                  getShowFileSize: () => manager.settings.showFileSize,
                  onShowFileSizeChange: (show) => {
                    void manager.update({ showFileSize: show });
                  },
                },
                rebuild,
              ),
            );
            return;
          }

          const settings = manager.settings;

          if (id === "controls") {
            renderPanelWidgets(panel, [
              {
                kind: "toggle",
                label: t.slidesNavButtons(),
                title: t.slidesNavButtonsTitle(),
                value: settings.showNavButtons,
                onChange: (showNavButtons: boolean) => {
                  void manager.update({ showNavButtons });
                  rebuild();
                },
              },
            ]);
            return;
          }

          // notes — speaker-notes strip typography and chrome
          renderPanelWidgets(panel, [
            ...buildFontWidgets(
              (settings.noteFont || settings.font) as MindMapFont,
              (noteFont) => {
                void manager.update({ noteFont });
                rebuild();
              },
              t,
            ),
            {
              kind: "slider",
              label: t.fontSizeSection(),
              value: settings.noteFontSize,
              min: SLIDES_CHROME_FONT_SIZE_RANGE.min,
              max: SLIDES_CHROME_FONT_SIZE_RANGE.max,
              step: SLIDES_CHROME_FONT_SIZE_RANGE.step,
              formatValue: (value: number) => `${value}px`,
              onChange: (noteFontSize: number) => {
                void manager.update({ noteFontSize });
              },
            },
            {
              kind: "color",
              sectionLabel: t.noteColor(),
              value: settings.noteColor,
              swatches: APPEARANCE_COLOR_SWATCHES,
              includeDefaultSwatch: true,
              onChange: (noteColor) => void manager.update({ noteColor }),
            },
            {
              kind: "color",
              sectionLabel: t.noteBackground(),
              value: settings.noteBackground,
              swatches: APPEARANCE_COLOR_SWATCHES,
              includeDefaultSwatch: true,
              onChange: (noteBackground) =>
                void manager.update({ noteBackground }),
            },
            {
              kind: "choice",
              sectionLabel: t.imageBorder(),
              value: settings.noteBorderStyle,
              options: getNoteBorderStyleOptions(t),
              onChange: (value) => {
                void manager.update({
                  noteBorderStyle: value as ImageBorderStyle,
                });
                rebuild();
              },
            },
            {
              kind: "slider",
              label: t.borderWidth(),
              value: settings.noteBorderWidth,
              min: IMAGE_BORDER_RANGE.min,
              max: IMAGE_BORDER_RANGE.max,
              step: IMAGE_BORDER_RANGE.step,
              formatValue: (value: number) => `${value}px`,
              onChange: (noteBorderWidth: number) => {
                void manager.update({ noteBorderWidth });
              },
            },
            {
              kind: "color",
              sectionLabel: t.imageBorderColor(),
              value: settings.noteBorderColor,
              swatches: APPEARANCE_COLOR_SWATCHES,
              includeDefaultSwatch: true,
              onChange: (noteBorderColor) =>
                void manager.update({ noteBorderColor }),
            },
            {
              kind: "toggle",
              label: t.slidesShadow(),
              title: t.slidesNoteShadowTitle(),
              value: settings.noteShadow,
              onChange: (noteShadow: boolean) => {
                void manager.update({ noteShadow });
                rebuild();
              },
            },
            {
              kind: "slider",
              label: t.slidesChromeOpacity(),
              value: settings.noteOpacity,
              min: SLIDES_CHROME_OPACITY_RANGE.min,
              max: SLIDES_CHROME_OPACITY_RANGE.max,
              step: SLIDES_CHROME_OPACITY_RANGE.step,
              formatValue: (value: number) => `${value}%`,
              onChange: (noteOpacity: number) => {
                void manager.update({ noteOpacity });
              },
            },
            {
              kind: "slider",
              label: t.corner(),
              value: settings.noteRadius,
              min: IMAGE_RADIUS_RANGE.min,
              max: IMAGE_RADIUS_RANGE.max,
              step: IMAGE_RADIUS_RANGE.step,
              formatValue: (value: number) => `${value}px`,
              onChange: (noteRadius: number) => {
                void manager.update({ noteRadius });
              },
            },
          ]);
        },
      });
    },
  });
};

export const createSlidesPageToolbar = (
  root: HTMLElement,
  manager: SlidesSettingsManager,
  t: KuusiTranslator,
): HTMLElement => {
  const pageReset = createKeyedReset<SlidesSettings>({
    keys: SLIDES_PAGE_KEYS,
    getSettings: () => manager.settings,
    baseline: (settings) => ({
      ...DEFAULT_SLIDES_SETTINGS,
      ...slidesThemeChrome(settings.theme),
    }),
    update: (partial) => manager.update(partial),
  });

  return createCapsuleDropdown(root, {
    isCustomized: pageReset.isCustomized,
    connectSync: (listener) => manager.changed.connect(listener),
    footer: (menu, rebuild) => {
      appendMenuFooterAction(menu, {
        label: t.resetPageSettings(),
        title: t.resetPageSettingsTitle(),
        disabled: !pageReset.isCustomized(),
        onClick: () => {
          pageReset.reset();
          rebuild();
        },
      });
    },
    toolbarClass: "jp-KuusiSlides-page-toolbar",
    dropdownClass: "jp-KuusiSlidesPageDropdown",
    triggerClass: "jp-KuusiSlidesPageDropdown-trigger",
    ariaLabel: t.pageSetup(),
    triggerLabel: t.slideMenu(),
    menuClassName: `${CAPSULE_MENU_SECONDARY} jp-KuusiSecondaryMenu-host--tall`,
    fillMenu: (menu, rebuild) => {
      const settings = manager.settings;
      mountSecondaryMenu<PageSection>(menu, {
        ariaLabel: t.pageSetup(),
        sections: [
          { id: "ratio", label: t.slidesRatio(), group: t.layout() },
          { id: "split", label: t.slidesSplit(), group: t.layout() },
          { id: "align", label: t.slidesAlign(), group: t.layout() },
          { id: "padding", label: t.padding(), group: t.surface() },
          { id: "title", label: t.slidesTitlePage(), group: t.surface() },
          { id: "look", label: t.slidesLook(), group: t.surface() },
          { id: "header", label: t.pageHeader(), group: t.headerFooter() },
          {
            id: "headerStyle",
            label: t.slidesHeaderStyle(),
            group: t.headerFooter(),
          },
          { id: "footer", label: t.pageFooter(), group: t.headerFooter() },
          {
            id: "footerStyle",
            label: t.slidesFooterStyle(),
            group: t.headerFooter(),
          },
          {
            id: "pageNumber",
            label: t.pageNumbers(),
            group: t.headerFooter(),
          },
          {
            id: "progress",
            label: t.slidesProgress(),
            group: t.headerFooter(),
          },
        ],
        getActive: () => lastPageSection,
        setActive: (id) => {
          lastPageSection = id;
        },
        fillSection: (id, panel) => {
          if (
            id === "look" ||
            id === "header" ||
            id === "headerStyle" ||
            id === "footer" ||
            id === "footerStyle" ||
            id === "pageNumber" ||
            id === "progress"
          ) {
            fillSlideChromeSection(id, panel, manager, t, rebuild);
            return;
          }

          if (id === "ratio") {
            renderPanelWidgets(panel, [
              {
                kind: "choice",
                value: settings.ratio,
                options: getRatios(t),
                onChange: (value) => {
                  void manager.update({ ratio: value as SlidesRatio });
                  rebuild();
                },
              },
            ]);
            return;
          }

          if (id === "split") {
            renderPanelWidgets(panel, [
              {
                kind: "choice",
                value: settings.splitMode,
                options: getSplitModes(t),
                onChange: (value) => {
                  void manager.update({
                    splitMode: value as MarkdownSlideSplitMode,
                  });
                  rebuild();
                },
              },
            ]);
            return;
          }

          if (id === "align") {
            renderPanelWidgets(panel, [
              {
                kind: "choice",
                value: settings.contentAlign,
                options: getAligns(t),
                onChange: (value) => {
                  void manager.update({
                    contentAlign: value as SlidesContentAlign,
                  });
                  rebuild();
                },
              },
            ]);
            return;
          }

          if (id === "title") {
            const titleMargin = (
              label: string,
              value: number,
              key:
                | "titlePaddingTop"
                | "titlePaddingRight"
                | "titlePaddingBottom"
                | "titlePaddingLeft",
            ) => ({
              kind: "slider" as const,
              label,
              value,
              min: SLIDES_PADDING_RANGE.min,
              max: SLIDES_PADDING_RANGE.max,
              step: SLIDES_PADDING_RANGE.step,
              formatValue: (v: number) => `${v}px`,
              onChange: (next: number) => {
                void manager.update({ [key]: next });
              },
            });
            const titleAlignOptions = [
              { value: "auto", label: t.tableAlignAuto() },
              { value: "left", label: t.alignLeft() },
              { value: "center", label: t.alignCenter() },
              { value: "right", label: t.alignRight() },
            ];
            renderPanelWidgets(panel, [
              {
                kind: "choice" as const,
                sectionLabel: t.slidesTitleHeadingAlign(),
                value: settings.titleAlign,
                options: titleAlignOptions,
                onChange: (value: string) => {
                  void manager.update({ titleAlign: value as SlidesTitleAlign });
                  rebuild();
                },
              },
              {
                kind: "choice" as const,
                sectionLabel: t.slidesTitleBodyAlign(),
                value: settings.titleBodyAlign,
                options: titleAlignOptions,
                onChange: (value: string) => {
                  void manager.update({
                    titleBodyAlign: value as SlidesTitleAlign,
                  });
                  rebuild();
                },
              },
              titleMargin(
                t.marginTop(),
                settings.titlePaddingTop,
                "titlePaddingTop",
              ),
              titleMargin(
                t.marginBottom(),
                settings.titlePaddingBottom,
                "titlePaddingBottom",
              ),
              titleMargin(
                t.marginLeft(),
                settings.titlePaddingLeft,
                "titlePaddingLeft",
              ),
              titleMargin(
                t.marginRight(),
                settings.titlePaddingRight,
                "titlePaddingRight",
              ),
            ]);
            return;
          }

          const paddingPreset =
            matchingSlidesPaddingPreset(settings.paddingX, settings.paddingY) ??
            "";

          renderPanelWidgets(panel, [
            {
              kind: "choice",
              value: paddingPreset,
              options: getPaddings(t),
              onChange: (value) => {
                void manager.update(slidesPaddingAxes(value as SlidesPadding));
                rebuild();
              },
            },
            {
              kind: "slider",
              label: t.nodePaddingY(),
              value: settings.paddingY,
              min: SLIDES_PADDING_RANGE.min,
              max: SLIDES_PADDING_RANGE.max,
              step: SLIDES_PADDING_RANGE.step,
              formatValue: (value: number) => `${value}px`,
              onChange: (paddingY: number) => {
                const match = matchingSlidesPaddingPreset(
                  manager.settings.paddingX,
                  paddingY,
                );
                void manager.update(
                  match ? slidesPaddingAxes(match) : { paddingY },
                );
              },
            },
            {
              kind: "slider",
              label: t.nodePaddingX(),
              value: settings.paddingX,
              min: SLIDES_PADDING_RANGE.min,
              max: SLIDES_PADDING_RANGE.max,
              step: SLIDES_PADDING_RANGE.step,
              formatValue: (value: number) => `${value}px`,
              onChange: (paddingX: number) => {
                const match = matchingSlidesPaddingPreset(
                  paddingX,
                  manager.settings.paddingY,
                );
                void manager.update(
                  match ? slidesPaddingAxes(match) : { paddingX },
                );
              },
            },
          ]);
        },
      });
    },
  });
};

type SlideChromeSection =
  | "header"
  | "headerStyle"
  | "footer"
  | "footerStyle"
  | "pageNumber"
  | "progress"
  | "look";

/** Header, footer, and presentation chrome toggles as separate secondary tabs. */
const fillSlideChromeSection = (
  id: SlideChromeSection,
  panel: HTMLElement,
  manager: SlidesSettingsManager,
  t: KuusiTranslator,
  rebuild: () => void,
): void => {
  const settings = manager.settings;

  const toggle = (
    label: string,
    title: string,
    value: boolean,
    update: (value: boolean) => void,
  ) => ({
    kind: "toggle" as const,
    label,
    title,
    value,
    onChange: (next: boolean) => {
      update(next);
      rebuild();
    },
  });

  const chromeSlider = (
    label: string,
    value: number,
    range: { min: number; max: number; step: number },
    unit: string,
    onChange: (value: number) => void,
  ) => ({
    kind: "slider" as const,
    label,
    value,
    min: range.min,
    max: range.max,
    step: range.step,
    formatValue: (v: number) => `${v}${unit}`,
    onChange,
  });

  if (id === "header") {
    const widgets: Parameters<typeof renderPanelWidgets>[1] = [
      toggle(t.header(), t.slidesHeaderTitle(), settings.showHeader, (v) => {
        void manager.update({ showHeader: v });
      }),
      {
        kind: "choice",
        sectionLabel: t.pageNumberStart(),
        value: settings.headerStart,
        options: [
          {
            value: "first",
            label: t.pageNumberStartFirst(),
            title: t.slidesHeaderStartFirstTitle(),
          },
          {
            value: "second",
            label: t.pageNumberStartSecond(),
            title: t.slidesHeaderStartSecondTitle(),
          },
        ],
        onChange: (value) => {
          void manager.update({
            headerStart: value as PageNumberStart,
          });
          rebuild();
        },
      },
      {
        kind: "choice",
        sectionLabel: t.slidesHeaderSource(),
        value: settings.headerSource,
        options: [
          {
            value: "h1",
            label: t.slidesHeaderH1(),
            title: t.slidesHeaderH1Title(),
          },
          {
            value: "h2",
            label: t.slidesHeaderH2(),
            title: t.slidesHeaderH2Title(),
          },
          {
            value: "h3",
            label: t.slidesHeaderH3(),
            title: t.slidesHeaderH3Title(),
          },
          {
            value: "custom",
            label: t.slidesHeaderCustom(),
            title: t.slidesHeaderCustomTitle(),
          },
        ],
        onChange: (value) => {
          void manager.update({
            headerSource: value as SlidesHeaderSource,
          });
          rebuild();
        },
      },
    ];

    if (settings.headerSource === "custom") {
      widgets.push({
        kind: "text",
        label: t.slidesHeaderCustomText(),
        value: settings.headerCustomText,
        placeholder: t.slidesHeaderCustomPlaceholder(),
        title: t.slidesHeaderCustomTextTitle(),
        onChange: (headerCustomText) => {
          void manager.update({ headerCustomText });
        },
      });
    }

    renderPanelWidgets(panel, widgets);
    return;
  }

  if (id === "headerStyle") {
    renderPanelWidgets(panel, [
    ...buildFontWidgets(
      (settings.headerFont || settings.font) as MindMapFont,
      (headerFont) => {
        void manager.update({ headerFont });
        rebuild();
      },
      t,
    ),
    chromeSlider(
      t.slidesChromeFontSize(),
      settings.headerFontSize,
      SLIDES_CHROME_FONT_SIZE_RANGE,
      "px",
      (headerFontSize) => void manager.update({ headerFontSize }),
    ),
    chromeSlider(
      t.slidesChromeHeight(),
      settings.headerHeight,
      SLIDES_HEADER_HEIGHT_RANGE,
      "px",
      (headerHeight) => void manager.update({ headerHeight }),
    ),
    {
      kind: "color",
      sectionLabel: t.slidesChromeColor(),
      value: settings.headerColor,
      swatches: APPEARANCE_COLOR_SWATCHES,
      includeDefaultSwatch: true,
      onChange: (headerColor) => void manager.update({ headerColor }),
    },
    {
      kind: "color",
      sectionLabel: t.slidesChromeTextColor(),
      value: settings.headerTextColor,
      swatches: APPEARANCE_COLOR_SWATCHES,
      includeDefaultSwatch: true,
      onChange: (headerTextColor) => void manager.update({ headerTextColor }),
    },
    chromeSlider(
      t.slidesChromeOpacity(),
      settings.headerOpacity,
      SLIDES_CHROME_OPACITY_RANGE,
      "%",
      (headerOpacity) => void manager.update({ headerOpacity }),
    ),
    ]);
    return;
  }

  if (id === "footer") {
    const footerSlot = (
      label: string,
      value: string,
      key: "footerLeftText" | "footerCenterText" | "footerRightText",
      placeholder: string,
    ) => ({
      kind: "text" as const,
      label,
      title: t.slidesFooterTextTitle(),
      placeholder,
      maxLength: 200,
      value,
      onChange: (next: string) => {
        void manager.update({ [key]: next });
      },
    });
    renderPanelWidgets(panel, [
      toggle(
        t.slidesFooter(),
        t.slidesFooterTitle(),
        settings.showFooter,
        (v) => {
          void manager.update({ showFooter: v });
        },
      ),
      {
        kind: "choice",
        sectionLabel: t.pageNumberStart(),
        value: settings.footerStart,
        options: [
          {
            value: "first",
            label: t.pageNumberStartFirst(),
            title: t.slidesFooterStartFirstTitle(),
          },
          {
            value: "second",
            label: t.pageNumberStartSecond(),
            title: t.slidesFooterStartSecondTitle(),
          },
        ],
        onChange: (value) => {
          void manager.update({
            footerStart: value as PageNumberStart,
          });
          rebuild();
        },
      },
      footerSlot(
        t.alignLeft(),
        settings.footerLeftText,
        "footerLeftText",
        "{title}",
      ),
      footerSlot(
        t.alignCenter(),
        settings.footerCenterText,
        "footerCenterText",
        "{section}",
      ),
      footerSlot(
        t.alignRight(),
        settings.footerRightText,
        "footerRightText",
        "{date}",
      ),
    ]);
    return;
  }

  if (id === "pageNumber") {
    renderPanelWidgets(panel, [
      toggle(
        t.slidesPageNumber(),
        t.slidesPageNumberTitle(),
        settings.showPageNumber,
        (v) => {
          void manager.update({ showPageNumber: v });
        },
      ),
      {
        kind: "choice",
        sectionLabel: t.pageNumberFormat(),
        value: settings.pageNumberStyle,
        options: [
          {
            value: "page",
            label: t.pageNumberPage(),
            title: t.pageNumberPageTitle(),
          },
          {
            value: "page-of-total",
            label: t.pageNumberPageOfTotal(),
            title: t.pageNumberPageOfTotalTitle(),
          },
          {
            value: "dash",
            label: t.slidesPageNumberDash(),
            title: t.slidesPageNumberDashTitle(),
          },
        ],
        onChange: (value) => {
          void manager.update({
            pageNumberStyle: value as SlidesPageNumberStyle,
          });
          rebuild();
        },
      },
      {
        kind: "choice",
        sectionLabel: t.pageFurnitureAlign(),
        value: settings.pageNumberAlign,
        options: getTextAlignOptions(t),
        onChange: (value) => {
          void manager.update({
            pageNumberAlign: value as TextAlign,
          });
          rebuild();
        },
      },
      {
        kind: "choice",
        sectionLabel: t.pageNumberStart(),
        value: settings.pageNumberStart,
        options: [
          {
            value: "first",
            label: t.pageNumberStartFirst(),
            title: t.pageNumberStartFirstTitle(),
          },
          {
            value: "second",
            label: t.pageNumberStartSecond(),
            title: t.pageNumberStartSecondTitle(),
          },
        ],
        onChange: (value) => {
          void manager.update({
            pageNumberStart: value as PageNumberStart,
          });
          rebuild();
        },
      },
    ]);
    return;
  }

  if (id === "footerStyle") {
    renderPanelWidgets(panel, [
      ...buildFontWidgets(
        (settings.footerFont || settings.font) as MindMapFont,
        (footerFont) => {
          void manager.update({ footerFont });
          rebuild();
        },
        t,
      ),
      {
        kind: "slider",
        label: t.slidesChromeFontSize(),
        value: settings.footerFontSize,
        min: SLIDES_CHROME_FONT_SIZE_RANGE.min,
        max: SLIDES_CHROME_FONT_SIZE_RANGE.max,
        step: SLIDES_CHROME_FONT_SIZE_RANGE.step,
        formatValue: (v: number) => `${v}px`,
        onChange: (footerFontSize: number) => {
          void manager.update({ footerFontSize });
        },
      },
      {
        kind: "slider",
        label: t.slidesFooterRule(),
        value: settings.footerRuleWidth,
        min: SLIDES_FOOTER_RULE_RANGE.min,
        max: SLIDES_FOOTER_RULE_RANGE.max,
        step: SLIDES_FOOTER_RULE_RANGE.step,
        formatValue: (v: number) => `${v}px`,
        onChange: (footerRuleWidth: number) => {
          void manager.update({ footerRuleWidth });
        },
      },
      {
        kind: "color",
        sectionLabel: t.slidesChromeTextColor(),
        value: settings.footerColor,
        swatches: APPEARANCE_COLOR_SWATCHES,
        includeDefaultSwatch: true,
        onChange: (footerColor) => void manager.update({ footerColor }),
      },
      {
        kind: "color",
        sectionLabel: t.slidesChromeBackground(),
        value: settings.footerBackground,
        swatches: APPEARANCE_COLOR_SWATCHES,
        includeDefaultSwatch: true,
        onChange: (footerBackground) => void manager.update({ footerBackground }),
      },
      {
        kind: "slider",
        label: t.slidesChromeOpacity(),
        value: settings.footerOpacity,
        min: SLIDES_CHROME_OPACITY_RANGE.min,
        max: SLIDES_CHROME_OPACITY_RANGE.max,
        step: SLIDES_CHROME_OPACITY_RANGE.step,
        formatValue: (v: number) => `${v}%`,
        onChange: (footerOpacity: number) => {
          void manager.update({ footerOpacity });
        },
      },
    ]);
    return;
  }

  if (id === "progress") {
    renderPanelWidgets(panel, [
      toggle(
        t.slidesProgress(),
        t.slidesProgressTitle(),
        settings.showProgress,
        (v) => {
          void manager.update({ showProgress: v });
        },
      ),
      {
        kind: "slider",
        label: t.slidesChromeHeight(),
        value: settings.progressHeight,
        min: SLIDES_PROGRESS_HEIGHT_RANGE.min,
        max: SLIDES_PROGRESS_HEIGHT_RANGE.max,
        step: SLIDES_PROGRESS_HEIGHT_RANGE.step,
        formatValue: (v: number) => `${v}px`,
        onChange: (progressHeight: number) => {
          void manager.update({ progressHeight });
        },
      },
      {
        kind: "color",
        sectionLabel: t.slidesChromeColor(),
        value: settings.progressColor,
        swatches: APPEARANCE_COLOR_SWATCHES,
        includeDefaultSwatch: true,
        onChange: (progressColor) => void manager.update({ progressColor }),
      },
      {
        kind: "slider",
        label: t.slidesChromeOpacity(),
        value: settings.progressOpacity,
        min: SLIDES_CHROME_OPACITY_RANGE.min,
        max: SLIDES_CHROME_OPACITY_RANGE.max,
        step: SLIDES_CHROME_OPACITY_RANGE.step,
        formatValue: (v: number) => `${v}%`,
        onChange: (progressOpacity: number) => {
          void manager.update({ progressOpacity });
        },
      },
      toggle(
        t.slidesShadow(),
        t.slidesProgressShadowTitle(),
        settings.progressShadow,
        (v) => {
          void manager.update({ progressShadow: v });
        },
      ),
    ]);
    return;
  }

  // look — stage shadow and corner radius (on the paper, not the desk).
  renderPanelWidgets(panel, [
    toggle(
      t.slidesShadow(),
      t.slidesShadowTitle(),
      settings.stageShadow,
      (v) => {
        void manager.update({ stageShadow: v });
      },
    ),
    {
      kind: "slider",
      label: t.slidesStageRadius(),
      value: settings.stageRadius,
      min: 0,
      max: 24,
      step: 1,
      formatValue: (v: number) => `${v}px`,
      onChange: (stageRadius: number) => {
        void manager.update({ stageRadius });
      },
    },
  ]);
};
