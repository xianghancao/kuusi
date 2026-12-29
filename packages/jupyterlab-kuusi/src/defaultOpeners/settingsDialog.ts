import type { JupyterFrontEnd } from "@jupyterlab/application";
import type { DefaultOpenersManager } from "./defaultOpenersManager";
import { createKuusiTranslator } from "../kuusiI18n";
import { showKuusiSettingsDialog } from "../kuusiSettingsDialog";

export const showDefaultOpenersSettings = async (
  manager: DefaultOpenersManager,
  app: JupyterFrontEnd,
  section?: string,
): Promise<void> => {
  const t = createKuusiTranslator();
  await showKuusiSettingsDialog(manager, t, app, section);
};
