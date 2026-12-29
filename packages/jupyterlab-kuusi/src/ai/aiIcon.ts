// Kuusi AI — launcher/command icon (speech bubble, matches Kuusi's 16×16 stroke style).
import { LabIcon } from "@jupyterlab/ui-components";

const AI_CHAT_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none">
  <path
    stroke="var(--kuusi-brand-green, #2f5d3a)"
    stroke-width="1.2"
    stroke-linejoin="round"
    d="M2.2 3.4h11.6v7.1H6.3L3.3 13v-2.5H2.2z"
  />
  <path
    stroke="var(--kuusi-brand-green, #2f5d3a)"
    stroke-width="1.1"
    stroke-linecap="round"
    d="M5 6.3h6M5 8.4h3.6"
  />
</svg>`;

export const aiChatIcon = new LabIcon({
  name: "jupyterlab-kuusi:ai-chat",
  svgstr: AI_CHAT_SVG,
});

// A window divided in two, for "new chat to the right".
const AI_SPLIT_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none">
  <path
    class="jp-icon-stroke3"
    stroke="#616161"
    stroke-width="1.2"
    stroke-linejoin="round"
    d="M2.2 3h11.6v10H2.2zM8 3v10"
  />
</svg>`;

export const aiSplitIcon = new LabIcon({
  name: "jupyterlab-kuusi:ai-split",
  svgstr: AI_SPLIT_SVG,
});

// A question mark drawn like JupyterLab's own toolbar icons, which its help and
// info icons are not: those are thinner and larger.
const AI_GUIDE_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <path
    class="jp-icon3"
    fill="#616161"
    d="M11 18h2v-2h-2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8m0-14c-2.21 0-4 1.79-4 4h2c0-1.1.9-2 2-2s2 .9 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5 0-2.21-1.79-4-4-4"
  />
</svg>`;

export const aiGuideIcon = new LabIcon({
  name: "jupyterlab-kuusi:ai-guide",
  svgstr: AI_GUIDE_SVG,
});
