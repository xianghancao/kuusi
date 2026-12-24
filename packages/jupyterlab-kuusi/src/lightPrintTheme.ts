/**
 * The light twin of a JupyterLab theme's stylesheet address, whatever dark
 * theme is loaded. Null when the address is not a theme's.
 */
export const lightThemeUrl = (href: string): string | null => {
  const match = /^(.*\/themes\/)(?:@[^/]+\/)?[^/]+\/index\.css(\?.*)?$/.exec(href);
  return match
    ? `${match[1]}@jupyterlab/theme-light-extension/index.css`
    : null;
};

/**
 * Styles that turn a page following a dark JupyterLab theme light, so that a
 * PDF is not printed on black. Null when JupyterLab is light, or when the
 * light theme cannot be loaded.
 */
export const lightThemeCss = async (): Promise<string | null> => {
  if (document.body.dataset.jpThemeLight !== "false") {
    return null;
  }

  for (const link of Array.from(
    document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
  )) {
    const url = lightThemeUrl(link.href);

    if (url) {
      try {
        const response = await fetch(url);
        return response.ok ? await response.text() : null;
      } catch {
        return null;
      }
    }
  }

  return null;
};
