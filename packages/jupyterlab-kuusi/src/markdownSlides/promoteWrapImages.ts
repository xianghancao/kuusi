/**
 * CSS `float` only wraps *following* siblings. Slide authors usually put the
 * figure after the bullets, so "Right + wrap" looks like a no-op. When wrap is
 * on, move trailing image-only blocks to just after the first heading (or to
 * the start) so the body can sit beside the float.
 */

const isImageOnlyBlock = (el: Element): boolean => {
  if (el.tagName === "FIGURE") {
    return true;
  }
  if (el.tagName !== "P") {
    return false;
  }

  let hasImg = false;
  for (const kid of Array.from(el.childNodes)) {
    if (kid.nodeType === Node.TEXT_NODE) {
      if ((kid.textContent ?? "").trim()) {
        return false;
      }
      continue;
    }
    if (kid.nodeType !== Node.ELEMENT_NODE) {
      continue;
    }
    const child = kid as Element;
    if (child.tagName === "BR") {
      continue;
    }
    if (child.tagName === "IMG") {
      hasImg = true;
      continue;
    }
    if (
      child.tagName === "A" &&
      child.childElementCount === 1 &&
      child.firstElementChild?.tagName === "IMG"
    ) {
      hasImg = true;
      continue;
    }
    return false;
  }
  return hasImg;
};

const isHeading = (el: Element): boolean => /^H[1-6]$/.test(el.tagName);

/**
 * Reorder `root`'s children so trailing image-only blocks precede the body
 * copy. Idempotent when images are already at the top.
 */
export const promoteTrailingImagesForWrap = (root: HTMLElement): void => {
  const children = Array.from(root.children);
  if (children.length < 2) {
    return;
  }

  const trailing: Element[] = [];
  let sawBody = false;

  for (const child of children) {
    if (isImageOnlyBlock(child)) {
      if (sawBody) {
        trailing.push(child);
      }
      continue;
    }
    if (isHeading(child)) {
      continue;
    }
    sawBody = true;
  }

  if (trailing.length === 0) {
    return;
  }

  let insertBefore: ChildNode | null = root.firstChild;
  for (const child of Array.from(root.children)) {
    if (isHeading(child)) {
      insertBefore = child.nextSibling;
      break;
    }
  }

  for (const block of trailing) {
    root.insertBefore(block, insertBefore);
  }
};
