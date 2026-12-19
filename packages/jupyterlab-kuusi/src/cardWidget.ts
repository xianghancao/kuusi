import {
  ABCWidgetFactory,
  DocumentRegistry,
  DocumentWidget,
} from "@jupyterlab/docregistry";
import {
  MimeModel,
  removeMath,
  replaceMath,
  renderHTML,
  type IRenderMime,
  type IRenderMimeRegistry,
} from "@jupyterlab/rendermime";
import type { Contents } from "@jupyterlab/services";
import type { INotebookModel } from "@jupyterlab/notebook";
import type { Message } from "@lumino/messaging";
import { Widget } from "@lumino/widgets";

import { splitMarkdownIntoCards, type CardOrder, type CardUnit } from "./cardModel";
import {
  effectiveCardsPerRow,
  pageRowStart,
  rowCounterLabel,
} from "./cardRow";
import {
  loadCardStats,
  recordCardOutcome,
  summarizeCardStats,
  type DocumentCardStats,
} from "./cardStats";
import { ensureKuusiCardChrome } from "./cardCapsule";
import {
  applyCardAppearance,
  applyCardChrome,
  CardSettingsManager,
  type CardSettings,
} from "./cardSettings";
import { createKuusiTranslator } from "./kuusiI18n";
import { cardIcon } from "./kuusiIcon";
import { applyKuusiTabIcon } from "./kuusiTabIcon";
import {
  type DocumentContextResolver,
  refreshMarkdownImageSources,
  wrapDocumentUrlResolver,
} from "./markdownResourceUrls";
import { createNotebookMarkdownContext } from "./notebookMarkdownContext";

type TextModel = DocumentRegistry.ICodeModel;

/** One card of the row layout: its element, faces and answer buttons. */
type RowSlot = {
  card: CardUnit;
  el: HTMLElement;
  front: HTMLElement;
  back: HTMLElement;
  backContent: HTMLElement;
  statsEl: HTMLElement;
  right: HTMLButtonElement;
  wrong: HTMLButtonElement;
  flipped: boolean;
  answered: boolean;
};

/**
 * Weakest-first: net mistakes (wrong - right) descending, tie-broken by
 * least-recently-seen first — so a card never answered yet (no stat at all)
 * sorts as if `lastSeen` were 0, ahead of anything seen. Shared by the full
 * deck sort below and by `_resortPriorityTail`, which re-ranks only the
 * cards still ahead after each answer.
 */
const sortIndicesByPriority = (
  indices: number[],
  cards: CardUnit[],
  stats: DocumentCardStats,
): number[] =>
  indices
    .map((i) => {
      const stat = stats[cards[i].id];
      return {
        i,
        net: (stat?.wrong ?? 0) - (stat?.right ?? 0),
        lastSeen: stat?.lastSeen ?? 0,
      };
    })
    .sort((a, b) => b.net - a.net || a.lastSeen - b.lastSeen)
    .map((entry) => entry.i);

/**
 * "sequential" is document order. "shuffle" is a Fisher-Yates random order.
 * "priority" is `sortIndicesByPriority` over the whole deck. Recomputed on
 * reopen / reorder / pass-wrap (not after every single answer — that's
 * `_resortPriorityTail`'s job, which only touches cards not yet reached this
 * pass), the same cadence "shuffle" already used, so cards already shown
 * don't reshuffle under you mid-pass.
 */
const computeCardOrder = (
  cards: CardUnit[],
  stats: DocumentCardStats,
  order: CardOrder,
): number[] => {
  const identity = Array.from({ length: cards.length }, (_, i) => i);

  if (order === "shuffle") {
    for (let i = identity.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [identity[i], identity[j]] = [identity[j], identity[i]];
    }
    return identity;
  }

  if (order === "priority") {
    return sortIndicesByPriority(identity, cards, stats);
  }

  return identity;
};

export class CardViewer extends Widget {
  private readonly _deck: HTMLElement;

  private readonly _stage: HTMLElement;

  /** Rotates as a whole for the "flip3d" effect; a plain passthrough wrapper
   * for "reveal"/"fade" (see cards.css, keyed off `data-kuusi-card-flip-effect`
   * on the `CardViewer` root). */
  private readonly _flipInner: HTMLElement;

  private readonly _front: HTMLElement;

  private readonly _back: HTMLElement;

  private readonly _backContent: HTMLElement;

  /** Per-card right/wrong tally, shown only once flipped (not on the front —
   * seeing "you've missed this 3 times" before recalling would bias the
   * attempt) and only with the "Show stats" setting on, same as the deck's
   * aggregate line. */
  private readonly _cardStatsEl: HTMLElement;

  private readonly _flipHint: HTMLElement;

  private readonly _actions: HTMLElement;

  private readonly _rightBtn: HTMLButtonElement;

  private readonly _wrongBtn: HTMLButtonElement;

  private readonly _nav: HTMLElement;

  private readonly _prevBtn: HTMLButtonElement;

  private readonly _nextBtn: HTMLButtonElement;

  private readonly _counter: HTMLElement;

  /** Jump straight to a card by its heading — "start from" a given section
   * instead of always the first card. Lists `_cards` in document order
   * regardless of the deck's current navigation order (shuffle/priority),
   * so a heading's position in the list doesn't shift under the user. */
  private readonly _jumpSelect: HTMLSelectElement;

  private readonly _statsEl: HTMLElement;

  private readonly _rendermime: IRenderMimeRegistry;

  private readonly _resolver: DocumentContextResolver;

  private readonly _path: string;

  private _cards: CardUnit[] = [];

  private _order: number[] = [];

  private _index = 0;

  private _flipped = false;

  private _stats: DocumentCardStats = {};

  private _renderToken = 0;

  /** Row layout (Cards per row > 1): the cards on screen, and the row's size
   * as the pane's width allows it. */
  private readonly _row: HTMLElement;

  private readonly _flipAllBtn: HTMLButtonElement;

  private _rowSlots: RowSlot[] = [];

  private _rowPer = 1;

  private _rowObserver: ResizeObserver | null = null;

  constructor(
    context: DocumentRegistry.IContext<TextModel>,
    rendermime: IRenderMimeRegistry,
    contents: Contents.IManager,
    private _settings: CardSettingsManager,
  ) {
    super();
    this.addClass("jp-KuusiCardViewer");
    this.node.tabIndex = 0;

    this._path = context.path;
    this._resolver = wrapDocumentUrlResolver(
      context.urlResolver as DocumentContextResolver,
      contents,
    );
    this._rendermime = rendermime.clone({ resolver: this._resolver });
    this._stats = loadCardStats(window.localStorage, this._path);

    const t = createKuusiTranslator();

    this._deck = document.createElement("div");
    this._deck.className = "jp-KuusiCard-deck";

    this._stage = document.createElement("div");
    this._stage.className =
      "jp-KuusiCard-stage jp-RenderedHTMLCommon jp-RenderedMarkdown";
    this._stage.setAttribute("role", "button");
    this._stage.setAttribute("tabindex", "0");
    this._stage.setAttribute("aria-label", t.cardFlip());

    this._front = document.createElement("div");
    this._front.className = "jp-KuusiCard-front";

    this._back = document.createElement("div");
    this._back.className = "jp-KuusiCard-back";

    // A proper descendant of `_back` (not `_back` itself) carries
    // `jp-RenderedMarkdown`, so the shared Elements/Code/Table/Image CSS —
    // written as `.jp-KuusiArticle-paper :is(.jp-RenderedMarkdown, ...) ...`
    // — matches once applyCardAppearance stamps `_back` as the paper.
    this._backContent = document.createElement("div");
    this._backContent.className = "jp-RenderedHTMLCommon jp-RenderedMarkdown";
    this._back.appendChild(this._backContent);

    this._cardStatsEl = document.createElement("div");
    this._cardStatsEl.className = "jp-KuusiCard-cardStats";
    this._back.appendChild(this._cardStatsEl);

    this._flipHint = document.createElement("div");
    this._flipHint.className = "jp-KuusiCard-flipHint";
    this._flipHint.textContent = t.cardFlip();
    this._flipHint.setAttribute("aria-hidden", "true");

    this._flipInner = document.createElement("div");
    this._flipInner.className = "jp-KuusiCard-flipInner";
    this._flipInner.append(this._front, this._back);

    this._stage.append(this._flipInner, this._flipHint);

    this._actions = document.createElement("div");
    this._actions.className = "jp-KuusiCard-actions";

    this._wrongBtn = document.createElement("button");
    this._wrongBtn.type = "button";
    this._wrongBtn.className = "jp-KuusiCard-actionBtn jp-KuusiCard-wrong";
    this._wrongBtn.textContent = t.cardWrong();
    this._wrongBtn.disabled = true;
    this._wrongBtn.addEventListener("click", () => this._answer("wrong"));

    this._rightBtn = document.createElement("button");
    this._rightBtn.type = "button";
    this._rightBtn.className = "jp-KuusiCard-actionBtn jp-KuusiCard-right";
    this._rightBtn.textContent = t.cardRight();
    this._rightBtn.disabled = true;
    this._rightBtn.addEventListener("click", () => this._answer("right"));

    this._actions.append(this._wrongBtn, this._rightBtn);

    this._nav = document.createElement("div");
    this._nav.className = "jp-KuusiCard-nav";

    this._prevBtn = document.createElement("button");
    this._prevBtn.type = "button";
    this._prevBtn.className = "jp-KuusiCard-navBtn";
    this._prevBtn.textContent = "‹";
    this._prevBtn.title = t.cardPrevious();
    this._prevBtn.setAttribute("aria-label", t.cardPrevious());
    this._prevBtn.addEventListener("click", () => this._navigate(-1));

    this._counter = document.createElement("span");
    this._counter.className = "jp-KuusiCard-counter";

    this._nextBtn = document.createElement("button");
    this._nextBtn.type = "button";
    this._nextBtn.className = "jp-KuusiCard-navBtn";
    this._nextBtn.textContent = "›";
    this._nextBtn.title = t.cardNext();
    this._nextBtn.setAttribute("aria-label", t.cardNext());
    this._nextBtn.addEventListener("click", () => this._navigate(1));

    this._jumpSelect = document.createElement("select");
    this._jumpSelect.className = "jp-KuusiCard-jumpSelect";
    this._jumpSelect.title = t.cardJumpTo();
    this._jumpSelect.setAttribute("aria-label", t.cardJumpTo());
    this._jumpSelect.addEventListener("change", () => {
      this._jumpToCardId(this._jumpSelect.value);
    });

    this._nav.append(this._prevBtn, this._counter, this._nextBtn, this._jumpSelect);

    this._statsEl = document.createElement("div");
    this._statsEl.className = "jp-KuusiCard-stats";

    this._row = document.createElement("div");
    this._row.className = "jp-KuusiCard-row";

    this._flipAllBtn = document.createElement("button");
    this._flipAllBtn.type = "button";
    this._flipAllBtn.className = "jp-KuusiCard-navBtn jp-KuusiCard-flipAll";
    this._flipAllBtn.textContent = t.cardFlipAll();
    this._flipAllBtn.title = t.cardFlipAllTitle();
    this._flipAllBtn.addEventListener("click", () => this._flipAll());
    this._nav.insertBefore(this._flipAllBtn, this._jumpSelect);

    this._deck.append(this._stage, this._actions, this._row);
    this.node.append(this._deck, this._nav, this._statsEl);

    applyCardAppearance(this._back, this._settings.settings);
    applyCardChrome(this.node, this._settings.settings);
    let lastPerRow = this._settings.settings.cardsPerRow;
    const typographyConn = this._settings.changed.connect((settings) => {
      applyCardAppearance(this._back, settings);
      applyCardChrome(this.node, settings);
      // flipEnabled changes which face shows without a navigate/render in
      // between (toggled live from the settings menu) — reflect it now.
      this._syncFlipState();
      this._rowSlots.forEach((slot) => applyCardAppearance(slot.back, settings));
      this._rowSlots.forEach((_, i) => this._syncRowFlip(i));

      if (settings.cardsPerRow !== lastPerRow) {
        lastPerRow = settings.cardsPerRow;
        this._rowPer = this._measureRowPer();
        void this._renderCurrent();
      }
    });
    this.disposed.connect(() => typographyConn.disconnect());

    // The row shows fewer cards when the pane is too narrow for them.
    if (typeof ResizeObserver !== "undefined") {
      this._rowObserver = new ResizeObserver(() => {
        const per = this._measureRowPer();
        if (per !== this._rowPer && this._settings.settings.cardsPerRow > 1) {
          this._rowPer = per;
          void this._renderCurrent();
        }
      });
      this._rowObserver.observe(this.node);
      this.disposed.connect(() => this._rowObserver?.disconnect());
    }
    this._rowPer = this._measureRowPer();

    this._stage.addEventListener("click", () => this._toggleFlip());
    this._stage.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        this._toggleFlip();
      }
    });
    this.node.addEventListener("keydown", (event) => {
      // A focused card of the row flips by itself (Enter / Space).
      if (
        (event.key === "Enter" || event.key === " ") &&
        event.target instanceof HTMLElement &&
        event.target.classList.contains("jp-KuusiCardRow-card")
      ) {
        event.preventDefault();
        const i = this._rowSlots.findIndex((slot) => slot.el === event.target);
        if (i >= 0) {
          this._toggleRowFlip(i);
        }
        return;
      }
      if (event.key === "ArrowRight") {
        this._navigate(1);
      } else if (event.key === "ArrowLeft") {
        this._navigate(-1);
      } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        // Enter/Space flip, Left/Right page through the deck — Up/Down have
        // no role here, so block the browser's default scroll instead of
        // letting it nudge the pane while reviewing cards.
        event.preventDefault();
      }
    });

    this._renderStats();
  }

  get cardCount(): number {
    return this._cards.length;
  }

  /** Re-split the whole deck from fresh source (open, content change, or a
   * settings change that affects splitting). Resets position to the first card. */
  refreshFromSource(source: string): void {
    const level = this._settings.settings.frontHeadingLevel;
    this._cards = splitMarkdownIntoCards(source, level);
    this._order = computeCardOrder(
      this._cards,
      this._stats,
      this._settings.settings.order,
    );
    this._index = 0;
    this._flipped = false;
    this._rebuildJumpOptions();
    void this._renderCurrent();
  }

  /** Settings changed in a way that only affects presentation, not the split
   * (currently: deck order). Re-orders without re-parsing. */
  reorder(): void {
    this._order = computeCardOrder(
      this._cards,
      this._stats,
      this._settings.settings.order,
    );
    this._index = 0;
    this._flipped = false;
    void this._renderCurrent();
  }

  private _currentCard(): CardUnit | null {
    if (this._cards.length === 0) {
      return null;
    }
    const slot = this._order[this._index] ?? 0;
    return this._cards[slot] ?? null;
  }

  /** The front heading list, document order, for the "start from" select —
   * rebuilt only when the deck itself changes (not on every navigate/reorder,
   * since the set of cards and their labels don't change then). */
  private _rebuildJumpOptions(): void {
    this._jumpSelect.replaceChildren();
    this._jumpSelect.disabled = this._cards.length === 0;
    this._cards.forEach((card, i) => {
      const option = document.createElement("option");
      option.value = card.id;
      option.textContent = `${i + 1}. ${card.front || "—"}`;
      this._jumpSelect.appendChild(option);
    });
    this._syncJumpSelectValue();
  }

  private _syncJumpSelectValue(): void {
    const card = this._currentCard();
    if (card) {
      this._jumpSelect.value = card.id;
    }
  }

  /** Heading level that starts a card (what the Outline treats as a card). */
  get frontHeadingLevel(): number {
    return this._settings.settings.frontHeadingLevel;
  }

  /** Document-order index of the card on screen, or null with no cards. */
  get currentCardIndex(): number | null {
    return this._cards.length === 0 ? null : (this._order[this._index] ?? 0);
  }

  /** Show the card at this document-order index, whatever the deck's current
   * navigation order (shuffle/priority) puts it at. */
  showCardAt(cardIndex: number): void {
    const orderIndex = this._order.indexOf(cardIndex);

    if (orderIndex === -1) {
      return;
    }

    this._index = orderIndex;
    this._flipped = false;
    void this._renderCurrent();
  }

  /** Jump the deck to the card with this id — "start from" a chosen section
   * regardless of the current navigation order (shuffle/priority): finds
   * where that card currently sits in `_order`, not just its document index. */
  private _jumpToCardId(id: string): void {
    const cardIndex = this._cards.findIndex((card) => card.id === id);
    if (cardIndex === -1) {
      return;
    }
    const orderIndex = this._order.indexOf(cardIndex);
    if (orderIndex === -1) {
      return;
    }
    this._index = orderIndex;
    this._flipped = false;
    void this._renderCurrent();
  }

  private _toggleFlip(): void {
    if (!this._currentCard() || !this._settings.settings.flipEnabled) {
      return;
    }
    this._flipped = !this._flipped;
    this._syncFlipState();
  }

  /** With flip off there is no flip gesture to track — the back is always
   * showing, so treat the card as flipped regardless of `_flipped` itself
   * (which then just stays at its last, meaningless value). Shared by
   * `_syncFlipState` (what the stage/buttons show) and `_answer` (whether an
   * answer is actually allowed yet) so the two can never disagree. */
  private _isEffectivelyFlipped(): boolean {
    return this._flipped || !this._settings.settings.flipEnabled;
  }

  private _syncFlipState(): void {
    const flipped = this._isEffectivelyFlipped();
    this._stage.classList.toggle("is-flipped", flipped);
    this._rightBtn.disabled = !flipped;
    this._wrongBtn.disabled = !flipped;
    // Disabled-until-flipped is easy to mistake for broken — say why.
    const disabledTitle = flipped ? "" : createKuusiTranslator().cardAnswerDisabledTitle();
    this._rightBtn.title = disabledTitle;
    this._wrongBtn.title = disabledTitle;

    // With flip off, clicking/activating the stage is already a no-op (see
    // `_toggleFlip`) — drop the button semantics too, or a screen reader
    // still announces an interactive "Flip" control that does nothing.
    if (this._settings.settings.flipEnabled) {
      this._stage.setAttribute("role", "button");
      this._stage.setAttribute("tabindex", "0");
      this._stage.setAttribute("aria-label", createKuusiTranslator().cardFlip());
    } else {
      this._stage.removeAttribute("role");
      this._stage.removeAttribute("tabindex");
      this._stage.removeAttribute("aria-label");
    }
  }

  private _navigate(delta: number): void {
    if (this._order.length === 0) {
      return;
    }

    if (this._isRowMode()) {
      const page = pageRowStart(
        this._index,
        delta < 0 ? -1 : 1,
        this._rowPer,
        this._order.length,
      );
      this._index = page.start;
      if (page.wrapped && this._settings.settings.order === "priority") {
        this._order = computeCardOrder(this._cards, this._stats, "priority");
      }
      void this._renderCurrent();
      return;
    }

    const raw = this._index + delta;
    const wrapped = raw < 0 || raw >= this._order.length;
    this._index = (raw + this._order.length) % this._order.length;

    // Re-rank for the next pass through the deck — stats recorded during
    // this one may have changed which cards are weakest now.
    if (wrapped && this._settings.settings.order === "priority") {
      this._order = computeCardOrder(this._cards, this._stats, "priority");
    }

    this._flipped = false;
    void this._renderCurrent();
  }

  private _answer(outcome: "right" | "wrong"): void {
    const card = this._currentCard();
    if (!card || !this._isEffectivelyFlipped()) {
      return;
    }
    this._stats = recordCardOutcome(
      window.localStorage,
      this._path,
      card.id,
      outcome,
    );
    this._renderStats();
    this._resortPriorityTail();
    this._navigate(1);
  }

  /**
   * In priority order, re-rank only the cards still ahead this pass by the
   * stats just recorded — the card shown so far (including the one just
   * answered) keeps its place. A card already shown can't also be made to
   * reappear earlier in the same forward pass without either repeating a
   * slot (inflating the "X / N" count past the deck's real size) or bumping
   * a not-yet-seen card out of this pass entirely to make room — both worse
   * than the deck's existing per-pass model. A bad miss still resurfaces
   * sooner than "next time you reopen the view": as soon as the deck wraps
   * back to the start, where `_navigate` already recomputes the whole order
   * fresh — not just on reopen.
   */
  private _resortPriorityTail(): void {
    if (this._settings.settings.order !== "priority") {
      return;
    }
    const tail = sortIndicesByPriority(
      this._order.slice(this._index + 1),
      this._cards,
      this._stats,
    );
    this._order = [...this._order.slice(0, this._index + 1), ...tail];
  }

  private _renderStats(): void {
    const t = createKuusiTranslator();
    const summary = summarizeCardStats(this._stats);
    this._statsEl.textContent =
      summary.total === 0
        ? t.cardStatsEmpty()
        : t.cardStatsLine(
            summary.right,
            summary.wrong,
            summary.accuracy !== null
              ? Math.round(summary.accuracy * 100)
              : 0,
          );
  }

  private async _renderMarkdown(markdown: string): Promise<string> {
    const parser = this._rendermime.markdownParser;
    if (parser) {
      const parts = removeMath(markdown);
      const html = await parser.render(parts.text);
      return replaceMath(html, parts.math);
    }

    const renderer = this._rendermime.createRenderer("text/markdown");
    const mimeModel = new MimeModel({
      data: { "text/markdown": markdown },
      trusted: true,
    });
    try {
      await renderer.renderModel(mimeModel);
      return renderer.node.innerHTML;
    } finally {
      renderer.dispose();
    }
  }

  private async _mountCardHtml(host: HTMLElement, html: string): Promise<void> {
    await renderHTML({
      host,
      source: html,
      trusted: true,
      sanitizer: this._rendermime.sanitizer,
      resolver: this._rendermime.resolver,
      linkHandler: this._rendermime.linkHandler,
      shouldTypeset: true,
      latexTypesetter: this._rendermime.latexTypesetter,
    });
    await refreshMarkdownImageSources(host, this._resolver);
  }

  // --- Row layout: several cards side by side --------------------------- //

  private _isRowMode(): boolean {
    return this._settings.settings.cardsPerRow > 1;
  }

  /** How many cards the pane can show right now (the setting, or fewer when it
   * is too narrow). */
  private _measureRowPer(): number {
    // The viewer has 24px of padding on each side.
    const width = Math.max(0, this.node.clientWidth - 48);
    return effectiveCardsPerRow(this._settings.settings.cardsPerRow, width);
  }

  private _rowSlotFlipped(slot: RowSlot): boolean {
    return slot.flipped || !this._settings.settings.flipEnabled;
  }

  private _syncRowFlip(index: number): void {
    const slot = this._rowSlots[index];
    if (!slot) {
      return;
    }
    const flipped = this._rowSlotFlipped(slot);
    slot.el.classList.toggle("is-flipped", flipped);
    slot.el.setAttribute("aria-expanded", String(flipped));
    const canAnswer = flipped && !slot.answered;
    slot.right.disabled = !canAnswer;
    slot.wrong.disabled = !canAnswer;
    const title = canAnswer ? "" : createKuusiTranslator().cardAnswerDisabledTitle();
    slot.right.title = slot.answered ? "" : title;
    slot.wrong.title = slot.answered ? "" : title;
    this._syncFlipAllButton();
  }

  private _syncFlipAllButton(): void {
    this._flipAllBtn.disabled =
      this._rowSlots.length === 0 || !this._settings.settings.flipEnabled;
  }

  private _toggleRowFlip(index: number): void {
    const slot = this._rowSlots[index];
    if (!slot || !this._settings.settings.flipEnabled) {
      return;
    }
    slot.flipped = !slot.flipped;
    this._syncRowFlip(index);
  }

  /** Show every back on screen; when they all show already, hide them again. */
  private _flipAll(): void {
    if (!this._settings.settings.flipEnabled || this._rowSlots.length === 0) {
      return;
    }
    const allFlipped = this._rowSlots.every((slot) => slot.flipped);
    this._rowSlots.forEach((slot, i) => {
      slot.flipped = !allFlipped;
      this._syncRowFlip(i);
    });
  }

  private _rowAnswer(index: number, outcome: "right" | "wrong"): void {
    const slot = this._rowSlots[index];
    if (!slot || slot.answered || !this._rowSlotFlipped(slot)) {
      return;
    }
    const t = createKuusiTranslator();
    this._stats = recordCardOutcome(
      window.localStorage,
      this._path,
      slot.card.id,
      outcome,
    );
    slot.answered = true;
    slot.el.classList.add(outcome === "right" ? "is-right" : "is-wrong");
    const stat = this._stats[slot.card.id];
    slot.statsEl.textContent = stat
      ? t.cardPerCardStatsLine(stat.right, stat.wrong)
      : "";
    this._renderStats();
    this._syncRowFlip(index);
  }

  /** The cards of the current row: `_rowPer` of them from `_index` on. */
  private async _renderRow(token: number): Promise<void> {
    const t = createKuusiTranslator();
    const settings = this._settings.settings;
    const cards: CardUnit[] = [];
    for (let k = 0; k < this._rowPer; k += 1) {
      const slot = this._order[this._index + k];
      if (slot === undefined) {
        break;
      }
      const card = this._cards[slot];
      if (card) {
        cards.push(card);
      }
    }

    this._row.replaceChildren();
    this._rowSlots = [];
    this._row.style.setProperty("--kuusi-card-row-count", String(this._rowPer));

    if (cards.length === 0) {
      this._row.textContent = t.cardEmpty();
      this._syncFlipAllButton();
      return;
    }

    const built = cards.map((card, i): RowSlot => {
      const cell = document.createElement("div");
      cell.className = "jp-KuusiCardRow-cell";

      // Same classes as the single card's stage and faces, so the card looks
      // and types the same; the row only fixes its height and scrolls inside.
      const el = document.createElement("div");
      el.className =
        "jp-KuusiCard-stage jp-KuusiCardRow-card jp-RenderedHTMLCommon jp-RenderedMarkdown";
      el.setAttribute("role", "button");
      el.setAttribute("tabindex", "0");
      el.setAttribute("aria-label", t.cardFlip());
      el.addEventListener("click", () => this._toggleRowFlip(i));

      const front = document.createElement("div");
      front.className = "jp-KuusiCard-front";
      const back = document.createElement("div");
      back.className = "jp-KuusiCard-back";
      applyCardAppearance(back, settings);
      const backContent = document.createElement("div");
      backContent.className = "jp-RenderedHTMLCommon jp-RenderedMarkdown";
      const statsEl = document.createElement("div");
      statsEl.className = "jp-KuusiCard-cardStats";
      back.append(backContent, statsEl);

      const inner = document.createElement("div");
      inner.className = "jp-KuusiCard-flipInner";
      inner.append(front, back);
      el.appendChild(inner);

      const actions = document.createElement("div");
      actions.className = "jp-KuusiCard-actions";
      const wrong = document.createElement("button");
      wrong.type = "button";
      wrong.className = "jp-KuusiCard-actionBtn jp-KuusiCard-wrong";
      wrong.textContent = t.cardWrong();
      wrong.addEventListener("click", () => this._rowAnswer(i, "wrong"));
      const right = document.createElement("button");
      right.type = "button";
      right.className = "jp-KuusiCard-actionBtn jp-KuusiCard-right";
      right.textContent = t.cardRight();
      right.addEventListener("click", () => this._rowAnswer(i, "right"));
      actions.append(wrong, right);

      cell.append(el, actions);
      this._row.appendChild(cell);
      return {
        card,
        el,
        front,
        back,
        backContent,
        statsEl,
        right,
        wrong,
        flipped: false,
        answered: false,
      };
    });
    this._rowSlots = built;
    built.forEach((_, i) => this._syncRowFlip(i));

    await Promise.all(
      built.map(async (slot) => {
        const [frontHtml, backHtml] = await Promise.all([
          this._renderMarkdown(slot.card.front || " "),
          this._renderMarkdown(slot.card.body || t.cardEmptyBack()),
        ]);
        if (token !== this._renderToken || this.isDisposed) {
          return;
        }
        await Promise.all([
          this._mountCardHtml(slot.front, frontHtml),
          this._mountCardHtml(slot.backContent, backHtml),
        ]);
        const stat = this._stats[slot.card.id];
        slot.statsEl.textContent = stat
          ? t.cardPerCardStatsLine(stat.right, stat.wrong)
          : "";
      }),
    );
  }

  private async _renderCurrent(): Promise<void> {
    const token = (this._renderToken += 1);
    const card = this._currentCard();
    const t = createKuusiTranslator();

    const rowMode = this._isRowMode();
    this._counter.textContent =
      this._cards.length > 0
        ? rowMode
          ? rowCounterLabel(this._index, this._rowPer, this._cards.length)
          : `${this._index + 1} / ${this._cards.length}`
        : "—";
    this._prevBtn.disabled = this._cards.length <= 1;
    this._nextBtn.disabled = this._cards.length <= 1;
    this._syncJumpSelectValue();

    if (rowMode) {
      await this._renderRow(token);
      return;
    }

    if (!card) {
      this._front.textContent = t.cardEmpty();
      this._backContent.replaceChildren();
      this._cardStatsEl.textContent = "";
      this._syncFlipState();
      return;
    }

    const frontHtml = await this._renderMarkdown(card.front || " ");
    const backHtml = await this._renderMarkdown(card.body || t.cardEmptyBack());

    if (token !== this._renderToken || this.isDisposed) {
      return;
    }

    this._front.replaceChildren();
    this._backContent.replaceChildren();
    await Promise.all([
      this._mountCardHtml(this._front, frontHtml),
      this._mountCardHtml(this._backContent, backHtml),
    ]);

    if (token !== this._renderToken || this.isDisposed) {
      return;
    }

    const stat = this._stats[card.id];
    this._cardStatsEl.textContent = stat
      ? t.cardPerCardStatsLine(stat.right, stat.wrong)
      : "";

    this._flipped = false;
    this._syncFlipState();
  }
}

export class CardDocumentWidget extends DocumentWidget<CardViewer, TextModel> {
  private _contentStale = true;

  constructor(
    options: DocumentWidget.IOptions<CardViewer, TextModel>,
    private _settings: CardSettingsManager,
  ) {
    super(options);
    this.addClass("jp-KuusiCardDocument");
    applyKuusiTabIcon(this.title, cardIcon, "Kuusi Cards");

    ensureKuusiCardChrome(this, this._settings);

    const refresh = (force = false): void => {
      if (this.isDisposed) {
        return;
      }
      if (!force && !this.isVisible) {
        this._contentStale = true;
        return;
      }
      this._contentStale = false;
      this.content.refreshFromSource(this.context.model.toString());
    };

    let lastSettings: CardSettings = this._settings.settings;

    const onSettings = (): void => {
      const next = this._settings.settings;
      const previous = lastSettings;
      lastSettings = next;

      if (previous.frontHeadingLevel !== next.frontHeadingLevel) {
        refresh(this.isVisible);
        return;
      }
      if (previous.order !== next.order) {
        this.content.reorder();
      }
    };

    void this.context.ready.then(() => {
      refresh(true);
    });

    this.context.model.contentChanged.connect(() => refresh(false));
    const settingsConn = this._settings.changed.connect(onSettings);

    this.disposed.connect(() => {
      settingsConn.disconnect();
    });
  }

  protected onAfterShow(msg: Message): void {
    super.onAfterShow(msg);
    if (this._contentStale && !this.isDisposed) {
      this._contentStale = false;
      this.content.refreshFromSource(this.context.model.toString());
    }
  }
}

export class MarkdownCardWidgetFactory extends ABCWidgetFactory<
  CardDocumentWidget,
  TextModel
> {
  constructor(
    options: DocumentRegistry.IWidgetFactoryOptions<CardDocumentWidget>,
    private _rendermime: IRenderMimeRegistry,
    private _contents: Contents.IManager,
    private _settings: CardSettingsManager,
  ) {
    super(options);
  }

  protected createNewWidget(
    context: DocumentRegistry.IContext<TextModel>,
  ): CardDocumentWidget {
    const content = new CardViewer(
      context,
      this._rendermime,
      this._contents,
      this._settings,
    );
    return new CardDocumentWidget({ content, context }, this._settings);
  }
}

/** Same Card viewer for `.ipynb`: the notebook is flattened to markdown. */
export class NotebookCardWidgetFactory extends MarkdownCardWidgetFactory {
  protected createNewWidget(
    context: DocumentRegistry.IContext<TextModel>,
  ): CardDocumentWidget {
    return super.createNewWidget(
      createNotebookMarkdownContext(
        context as unknown as DocumentRegistry.IContext<INotebookModel>,
      ) as DocumentRegistry.IContext<TextModel>,
    );
  }
}

export type { IRenderMime };
