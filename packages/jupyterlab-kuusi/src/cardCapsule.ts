import type { Widget } from "@lumino/widgets";

import {
  createCardAppearanceToolbar,
  createCardThemeToolbar,
  createCardTypographyModel,
} from "./cardMenus";
import type { CardSettingsManager } from "./cardSettings";
import { closeKuusiDropdownMenus } from "./formatToolbar";
import { createKuusiTranslator } from "./kuusiI18n";
import { cardIcon } from "./kuusiIcon";
import { mountCssZoomRenderChrome } from "./renderViewChrome";
import { createTypographyCapsuleItems } from "./typographyCapsule";
import { createViewCapsuleLogo } from "./viewBrand";
import { mountViewCapsuleHeader, type ViewCapsuleHeader } from "./viewCapsule";

type CardChromeBinding = {
  capsule: ViewCapsuleHeader;
  disposeRenderChrome: () => void;
};

const chromeBindings = new WeakMap<Widget, CardChromeBinding>();

/** Mount the capsule header + zoom/fullscreen chrome once per widget. */
export const ensureKuusiCardChrome = (
  widget: Widget,
  manager: CardSettingsManager,
): void => {
  if (chromeBindings.has(widget) || widget.isDisposed) {
    return;
  }

  const t = createKuusiTranslator();
  const typography = createCardTypographyModel(manager);

  const capsule = mountViewCapsuleHeader({
    host: widget.node,
    headerClass: "jp-KuusiCard-header",
    ariaLabel: t.cardControls(),
    t,
    menuRoot: widget.node,
    items: [
      {
        id: "brand",
        group: "brand",
        order: 10,
        create: () =>
          createViewCapsuleLogo(cardIcon, t.cardControls(), {
            root: widget.node,
            t,
          }),
      },
      {
        id: "theme",
        group: "appearance",
        order: 10,
        create: () => createCardThemeToolbar(widget.node, manager, t),
      },
      {
        id: "desk",
        group: "appearance",
        order: 20,
        create: () => createCardAppearanceToolbar(widget.node, manager, t, "desk"),
      },
      {
        id: "card",
        group: "appearance",
        order: 25,
        create: () => createCardAppearanceToolbar(widget.node, manager, t, "card"),
      },
      ...createTypographyCapsuleItems(widget.node, typography, t),
    ],
  });

  const renderChrome = mountCssZoomRenderChrome(widget, widget.node, t, {
    onCloseMenus: () => closeKuusiDropdownMenus(widget.node),
  });
  renderChrome.syncZoomTarget();

  chromeBindings.set(widget, {
    capsule,
    disposeRenderChrome: renderChrome.dispose,
  });

  widget.disposed.connect(() => {
    const binding = chromeBindings.get(widget);
    if (!binding) {
      return;
    }
    binding.capsule.dispose();
    binding.disposeRenderChrome();
    chromeBindings.delete(widget);
    window.setTimeout(() => widget.node.replaceChildren(), 0);
  });
};
