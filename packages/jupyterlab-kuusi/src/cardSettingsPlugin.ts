import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin,
} from "@jupyterlab/application";

import { CARD_SETTINGS_PLUGIN_ID } from "./cardSettings";

/** Schema-only plugin so `jupyterlab-kuusi:card` settings are registered. */
const cardSettingsPlugin: JupyterFrontEndPlugin<void> = {
  id: CARD_SETTINGS_PLUGIN_ID,
  description: "Kuusi Card (flashcard) view settings.",
  autoStart: true,
  activate: (_app: JupyterFrontEnd) => {
    console.info("jupyterlab-kuusi: Card settings activated");
  },
};

export default cardSettingsPlugin;
