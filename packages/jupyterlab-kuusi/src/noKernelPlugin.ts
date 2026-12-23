import type { JupyterFrontEndPlugin } from "@jupyterlab/application";
import { PageConfig } from "@jupyterlab/coreutils";
import { INotebookTracker } from "@jupyterlab/notebook";

/**
 * For a site that has no kernels at all, such as the JupyterLite demo: open
 * notebooks without the "Select Kernel" dialog, whose only choice there is
 * "No Kernel". Off unless the page config sets `kuusiNoKernel` to `"true"`.
 */
const noKernelPlugin: JupyterFrontEndPlugin<void> = {
  id: "jupyterlab-kuusi:no-kernel",
  autoStart: true,
  requires: [INotebookTracker],
  activate: (_app, tracker: INotebookTracker) => {
    if (PageConfig.getOption("kuusiNoKernel") !== "true") {
      return;
    }

    // Runs when the widget is created, before its session is initialised.
    tracker.widgetAdded.connect((_tracker, panel) => {
      const { sessionContext } = panel.context;
      sessionContext.kernelPreference = {
        ...sessionContext.kernelPreference,
        shouldStart: false,
        autoStartDefault: false,
      };
    });
  },
};

export default noKernelPlugin;
