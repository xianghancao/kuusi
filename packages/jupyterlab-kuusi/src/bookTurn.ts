/**
 * Apple Books–inspired page turn for Book view: two-sided leaf + gesture helpers.
 */

export const BOOK_TURN_LAYER_CLASS = "jp-KuusiBook-turnLayer";

/** Same timing as the Cards flip. */
export const BOOK_TURN_MS = 480;
export const BOOK_TURN_EASING = "cubic-bezier(0.2, 0.6, 0.3, 1)";
/** Fraction of stage width that counts as an edge tap. */
export const BOOK_EDGE_TAP_RATIO = 0.22;
/** Drag distance (ratio of width) to commit a turn. */
export const BOOK_TURN_COMMIT_RATIO = 0.18;
/** px/ms — flick past this commits even with a short drag. */
export const BOOK_TURN_FLICK_VX = 0.55;

export const prefersReducedBookMotion = (): boolean =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

const waitTransitionEnd = (
  el: HTMLElement,
  fallbackMs: number,
): Promise<void> =>
  new Promise((resolve) => {
    let done = false;
    const finish = (): void => {
      if (done) {
        return;
      }
      done = true;
      el.removeEventListener("transitionend", onEnd);
      resolve();
    };
    const onEnd = (event: TransitionEvent): void => {
      if (event.target === el) {
        finish();
      }
    };
    el.addEventListener("transitionend", onEnd);
    window.setTimeout(finish, fallbackMs + 80);
  });

export type BookTurnDirection = 1 | -1;

export type BookTurnOptions = {
  /** The scrolling opening window; the turn is drawn inside it. */
  stage: HTMLElement;
  /** The paginated document, whose pages the two faces copy. */
  rendered: HTMLElement;
  from: number;
  to: number;
  pageHeight: number;
  columns: number;
};

export type BookTurn = {
  /** Follow a drag: 0 = not turned yet, 1 = fully turned. */
  setProgress: (progress: number) => void;
  /** Swing to the end (`commit`) or back, then remove the copies. */
  finish: (commit: boolean) => Promise<void>;
};

const div = (className: string): HTMLDivElement => {
  const el = document.createElement("div");
  el.className = className;
  return el;
};

/**
 * A two-sided page turn hinged on the spine, like the Cards "flip3d" effect:
 * the front of the turning leaf is the page being left, its back is the page
 * that arrives. Both are copies of the paginated document, shifted so that
 * only one page shows. The stage is scrolled to the target underneath.
 */
export const createBookTurn = ({
  stage,
  rendered,
  from,
  to,
  pageHeight,
  columns,
}: BookTurnOptions): BookTurn => {
  const direction: BookTurnDirection = to > from ? 1 : -1;
  const style = getComputedStyle(rendered);
  const width = rendered.offsetWidth;
  const two = columns > 1;
  const spine = two
    ? parseFloat(style.columnGap) -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight)
    : 0;
  const pageWidth = two ? (width - spine) / 2 : width;
  const rightX = two ? pageWidth + spine : 0;

  /** One page of one opening; `side` 0 = left, 1 = right. */
  const page = (className: string, opening: number, side: 0 | 1) => {
    const face = div(className);
    const shift = div("jp-KuusiBook-turnShift");
    shift.style.width = `${width}px`;
    shift.style.left = `${-side * rightX}px`;
    shift.style.top = `${-opening * pageHeight}px`;
    shift.appendChild(rendered.cloneNode(true));
    face.appendChild(shift);
    return face;
  };

  const layer = div(BOOK_TURN_LAYER_CLASS);
  layer.setAttribute("aria-hidden", "true");
  layer.style.top = `${to * pageHeight}px`;
  layer.style.height = `${pageHeight}px`;
  layer.style.width = `${width}px`;

  // With one page per opening, turning back brings the earlier page in from
  // the left over the current one — the forward turn played in reverse.
  const reverse = !two && direction < 0;
  const leftLeaf = two && direction < 0;

  if (two) {
    const still = page(
      "jp-KuusiBook-turnStill",
      from,
      direction > 0 ? 0 : 1,
    );
    still.style.left = `${direction > 0 ? 0 : rightX}px`;
    still.style.width = `${pageWidth}px`;
    layer.appendChild(still);
  } else if (reverse) {
    const still = page("jp-KuusiBook-turnStill", from, 0);
    still.style.width = `${pageWidth}px`;
    layer.appendChild(still);
  }

  const leaf = div("jp-KuusiBook-turnLeaf");
  leaf.style.left = `${two && direction > 0 ? rightX : 0}px`;
  leaf.style.width = `${pageWidth}px`;
  leaf.style.transformOrigin = leftLeaf
    ? `${pageWidth + spine / 2}px center`
    : `${two ? -spine / 2 : 0}px center`;

  const frontFace = "jp-KuusiBook-turnFace";
  const backFace = "jp-KuusiBook-turnFace jp-KuusiBook-turnFace-back";
  if (two) {
    leaf.append(
      page(frontFace, from, direction > 0 ? 1 : 0),
      page(backFace, to, direction > 0 ? 0 : 1),
    );
  } else {
    leaf.append(page(frontFace, reverse ? to : from, 0), div(backFace));
  }
  layer.appendChild(leaf);

  const angle = (progress: number): string => {
    if (reverse) {
      return `rotateY(${-180 * (1 - progress)}deg)`;
    }
    return `rotateY(${(leftLeaf ? 180 : -180) * progress}deg)`;
  };

  leaf.style.transform = angle(0);
  stage.appendChild(layer);
  stage.scrollTop = to * pageHeight;

  let current = 0;
  return {
    setProgress: (progress) => {
      current = progress;
      leaf.style.transform = angle(progress);
    },
    finish: async (commit) => {
      const target = commit ? 1 : 0;
      if (!prefersReducedBookMotion() && current !== target) {
        // Flush the start angle, or the transition has nothing to run from.
        void leaf.offsetWidth;
        leaf.style.transition = `transform ${BOOK_TURN_MS}ms ${BOOK_TURN_EASING}`;
        leaf.style.transform = angle(target);
        await waitTransitionEnd(leaf, BOOK_TURN_MS);
      }
      if (!commit) {
        stage.scrollTop = from * pageHeight;
      }
      layer.remove();
    },
  };
};

/** Map horizontal drag to 0…1 turn progress (direction-aware). */
export const dragTurnProgress = (
  deltaX: number,
  width: number,
  direction: BookTurnDirection,
): number => {
  const raw = direction > 0 ? -deltaX / width : deltaX / width;
  return Math.min(1, Math.max(0, raw));
};

export const shouldCommitTurn = (
  progress: number,
  velocityX: number,
  direction: BookTurnDirection,
): boolean => {
  const flick =
    direction > 0
      ? velocityX <= -BOOK_TURN_FLICK_VX
      : velocityX >= BOOK_TURN_FLICK_VX;
  return progress >= BOOK_TURN_COMMIT_RATIO || flick;
};
