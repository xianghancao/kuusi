/** The files an agent works on, for `@` mentions and attachments. */
import * as fs from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";

const IGNORED = new Set([
  ".git",
  "node_modules",
  "__pycache__",
  ".ipynb_checkpoints",
  ".DS_Store",
]);

/** Paths of the files below `root`, POSIX style, sorted; at most `limit`. */
export const listFiles = (root: string, limit = 2000): string[] => {
  const found: string[] = [];

  const visit = (dir: string, prefix: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // No permission: leave it out.
    }

    const directories: fs.Dirent[] = [];
    for (const entry of entries) {
      if (IGNORED.has(entry.name) || found.length >= limit) {
        continue;
      }
      if (entry.isDirectory()) {
        directories.push(entry);
      } else {
        found.push(prefix + entry.name);
      }
    }
    // Files first: with a limit, the ones near the top matter more.
    for (const { name } of directories) {
      if (found.length < limit) {
        visit(path.join(dir, name), `${prefix}${name}/`);
      }
    }
  };

  visit(root, "");
  return found.sort();
};

const MIME_TYPES: Record<string, string> = {
  csv: "text/csv",
  css: "text/css",
  gif: "image/gif",
  htm: "text/html",
  html: "text/html",
  ipynb: "application/x-ipynb+json",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  js: "text/javascript",
  json: "application/json",
  md: "text/markdown",
  pdf: "application/pdf",
  png: "image/png",
  py: "text/x-python",
  svg: "image/svg+xml",
  tex: "application/x-tex",
  tsv: "text/tab-separated-values",
  txt: "text/plain",
  webp: "image/webp",
  xml: "text/xml",
  yaml: "application/yaml",
  yml: "application/yaml",
};

export type FileResource = {
  path: string;
  uri: string;
  name: string;
  mimeType?: string;
};

/**
 * The files named by workspace-relative paths, as links the agent can read.
 * What is missing or lies outside the workspace (a link out of it included) is
 * left out.
 */
export const resolveReferences = (root: string, references: unknown): FileResource[] => {
  if (!Array.isArray(references)) {
    return [];
  }

  const found = new Map<string, FileResource>();
  let realRoot: string;
  try {
    realRoot = fs.realpathSync(root);
  } catch {
    return [];
  }

  for (const reference of references) {
    const relative = String(reference ?? "").trim().replace(/^[\\/]+/, "");
    if (!relative || found.has(relative)) {
      continue;
    }

    try {
      const file = fs.realpathSync(path.join(realRoot, relative));
      const inside = path.relative(realRoot, file);
      if (
        inside.split(path.sep)[0] === ".." ||
        path.isAbsolute(inside) ||
        !fs.statSync(file).isFile()
      ) {
        continue;
      }
      const mimeType = MIME_TYPES[path.extname(file).slice(1).toLowerCase()];
      found.set(relative, {
        path: relative,
        uri: pathToFileURL(file).href,
        name: path.basename(file),
        ...(mimeType ? { mimeType } : {}),
      });
    } catch {
      // Not there.
    }
  }

  return [...found.values()];
};
