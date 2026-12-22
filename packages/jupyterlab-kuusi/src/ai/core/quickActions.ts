// Kuusi AI core — AC-1: no `@jupyterlab/*` / `@lumino/*`.
//
// The fixed tasks in the drawer's Actions section: each is a preset prompt that
// is put into the input box, for the user to adjust and send. They work with any
// agent, unlike Skills (reported by the agent) and Apps (connections).

export interface QuickAction {
  label: string;
  description: string;
  prompt: string;
}

export const QUICK_ACTIONS: readonly QuickAction[] = [
  {
    label: "Summarize chat",
    description: "Conclusions, rejected ideas and next steps",
    prompt:
      "Summarize our conversation so far: the conclusions, the ideas we rejected and why, and what is left to do. Keep it to about one page. Answer in the language we have been using, here in the chat.",
  },
  {
    label: "Polish text",
    description: "Improve wording without changing the meaning",
    prompt:
      "Polish the text below (or the file I mention with @). Keep its meaning, voice and language, and do not add new claims. Show the revised text here in the chat, then list the main changes briefly. Do not edit any file.",
  },
  {
    label: "Make slides",
    description: "A Markdown deck to open in Slides view",
    prompt:
      "Turn our conversation (or the file I mention with @) into a slide deck, and save it as a new Markdown file without changing existing files. Format: front matter with a title, then one slide per `#`, `##` or `###` heading, with a few short bullet points each. Write in the language we have been using, and tell me the file name.",
  },
  {
    label: "Make mind map",
    description: "A heading outline to open in Mind Map view",
    prompt:
      "Turn our conversation (or the file I mention with @) into a mind map, and save it as a new Markdown file without changing existing files. Format: one `#` heading for the topic, then `##` to `####` headings for the branches, each a short phrase. Use headings rather than bullet lists for the branches. Write in the language we have been using, and tell me the file name.",
  },
];
