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
