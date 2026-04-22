import type { ConversationBlock, ConversationRole, ConversationTurn } from "../shared/types";

const TURN_SELECTOR = [
  "[data-message-author-role]",
  "main article[data-testid^='conversation-turn-']",
  "main article"
].join(", ");

const BLOCK_SELECTOR = new Set([
  "P",
  "PRE",
  "UL",
  "OL",
  "BLOCKQUOTE",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "TABLE",
  "IMG",
  "PICTURE",
  "FIGURE"
]);

const INLINE_IGNORED_SELECTOR = [
  "button",
  "textarea",
  "input",
  "select",
  "nav",
  "form",
  "footer",
  "aside",
  "script",
  "style",
  "noscript",
  "svg",
  "path"
].join(", ");

interface ScrollSnapshot {
  element: Element | null;
  top: number;
}

export function getConversationTitle(doc: Document): string {
  const heading = doc.querySelector("main h1");
  const rawTitle = heading?.textContent?.trim() || doc.title.trim();
  return rawTitle.replace(/\s*-\s*ChatGPT$/i, "").trim() || "Conversation";
}

export function collectConversationTurns(
  doc: Document,
  warnings: string[] = []
): ConversationTurn[] {
  const turnElements = getTurnElements(doc);
  if (!turnElements.length) {
    return [];
  }

  const turns: ConversationTurn[] = [];

  for (const [index, turnElement] of turnElements.entries()) {
    const role = detectRole(turnElement);
    const contentRoot = pickContentRoot(turnElement);
    const blocks = extractBlocks(contentRoot);

    if (!blocks.length) {
      continue;
    }

    if (role === "unknown") {
      warnings.push(`Turn ${index + 1} did not expose an explicit author role.`);
    }

    turns.push({ role, index: turns.length, blocks });
  }

  return turns;
}

export async function autoLoadConversation(doc: Document, warnings: string[]): Promise<void> {
  const scrollElement = findScrollableConversationElement(doc);

  if (!scrollElement) {
    warnings.push("Could not identify a dedicated scroll container; used the page scroll position.");
  }

  const scroller = scrollElement ?? doc.scrollingElement;
  if (!scroller) {
    warnings.push("No scroll container was available for auto-loading older turns.");
    return;
  }

  let stablePasses = 0;
  let previousSignature = "";
  let iterations = 0;

  while (stablePasses < 3 && iterations < 18) {
    const signatureBefore = getAutoLoadSignature(doc, scroller);
    setScrollTop(scroller, 0);
    await wait(350);

    const signatureAfter = getAutoLoadSignature(doc, scroller);
    if (signatureAfter === signatureBefore && signatureAfter === previousSignature) {
      stablePasses += 1;
    } else {
      stablePasses = 0;
    }

    previousSignature = signatureAfter;
    iterations += 1;
  }

  if (iterations >= 18) {
    warnings.push("Stopped auto-loading after the safety limit; the earliest turns may still be truncated.");
  }
}

export function captureScrollSnapshot(doc: Document): ScrollSnapshot {
  const element = findScrollableConversationElement(doc);
  if (!element) {
    return { element: null, top: doc.scrollingElement?.scrollTop ?? window.scrollY };
  }

  return { element, top: element.scrollTop };
}

export function restoreScrollSnapshot(snapshot: ScrollSnapshot): void {
  if (snapshot.element) {
    snapshot.element.scrollTop = snapshot.top;
    return;
  }

  window.scrollTo({ top: snapshot.top });
}

function getTurnElements(root: ParentNode): HTMLElement[] {
  const seen = new Set<HTMLElement>();
  const candidates = Array.from(root.querySelectorAll<HTMLElement>(TURN_SELECTOR))
    .filter((element) => !element.closest("aside, nav"))
    .filter((element) => {
      const text = element.textContent?.trim() ?? "";
      return text.length > 0 || Boolean(element.querySelector("img, pre, code, ul, ol"));
    });

  for (const candidate of candidates) {
    const nestedParent = candidate.parentElement?.closest(TURN_SELECTOR);
    if (nestedParent) {
      continue;
    }
    seen.add(candidate);
  }

  return Array.from(seen);
}

function detectRole(turnElement: HTMLElement): ConversationRole {
  const explicitRole = turnElement.getAttribute("data-message-author-role");
  if (explicitRole === "user" || explicitRole === "assistant" || explicitRole === "system") {
    return explicitRole;
  }

  const roleHint = [
    turnElement.getAttribute("data-testid"),
    turnElement.getAttribute("aria-label"),
    turnElement.className
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (roleHint.includes("assistant") || roleHint.includes("chatgpt")) {
    return "assistant";
  }

  if (roleHint.includes("user")) {
    return "user";
  }

  return "unknown";
}

function pickContentRoot(turnElement: HTMLElement): HTMLElement {
  const richTextRoot = turnElement.querySelector<HTMLElement>(
    "[class*='markdown'], [class*='prose'], [data-message-content]"
  );

  if (richTextRoot) {
    return richTextRoot;
  }

  return turnElement;
}

function extractBlocks(root: HTMLElement): ConversationBlock[] {
  const blocks: ConversationBlock[] = [];

  for (const child of Array.from(root.childNodes)) {
    blocks.push(...extractBlocksFromNode(child));
  }

  return mergeAdjacentTextBlocks(blocks);
}

function extractBlocksFromNode(node: Node): ConversationBlock[] {
  if (node.nodeType === 3) {
    const text = normalizeInlineWhitespace(node.textContent ?? "");
    return text ? [{ kind: "text", text }] : [];
  }

  const element = asHtmlElement(node);
  if (!element) {
    return [];
  }

  if (element.matches(INLINE_IGNORED_SELECTOR)) {
    return [];
  }

  if (element.tagName === "PRE") {
    const codeElement = element.querySelector("code");
    const languageClass = codeElement?.className.match(/language-([a-z0-9_-]+)/i)?.[1];
    const text = (codeElement?.textContent ?? element.textContent ?? "").replace(/\n+$/, "");
    return text ? [{ kind: "code", text, language: languageClass?.toLowerCase() }] : [];
  }

  if (element.tagName === "UL" || element.tagName === "OL") {
    const items = Array.from(element.children)
      .filter((child): child is HTMLElement => isHtmlElement(child) && child.tagName === "LI")
      .map((item) => normalizeInlineWhitespace(renderInline(item)))
      .filter(Boolean);

    return items.length
      ? [{ kind: "list", ordered: element.tagName === "OL", items }]
      : [];
  }

  if (element.tagName === "BLOCKQUOTE") {
    const text = normalizeInlineWhitespace(renderInline(element));
    return text ? [{ kind: "quote", text }] : [];
  }

  if (/^H[1-6]$/.test(element.tagName)) {
    const text = normalizeInlineWhitespace(renderInline(element));
    const level = Number(element.tagName.slice(1));
    return text ? [{ kind: "heading", level, text }] : [];
  }

  if (element.tagName === "TABLE") {
    const rows = Array.from(element.querySelectorAll("tr"))
      .map((row) =>
        Array.from(row.querySelectorAll("th, td"))
          .map((cell) => normalizeInlineWhitespace(renderInline(cell)))
          .filter(Boolean)
          .join(" | ")
      )
      .filter(Boolean);

    return rows.length ? [{ kind: "text", text: rows.join("\n") }] : [];
  }

  if (
    element.tagName === "IMG" ||
    element.tagName === "PICTURE" ||
    (element.tagName === "FIGURE" && Boolean(element.querySelector("img")))
  ) {
    return [{ kind: "omitted_asset", assetType: "image", label: "[Image omitted]" }];
  }

  if (isAnchorElement(element) && looksLikeAttachment(element)) {
    return [{ kind: "omitted_asset", assetType: "attachment", label: "[Attachment omitted]" }];
  }

  if (element.tagName === "P") {
    const text = normalizeInlineWhitespace(renderInline(element));
    return text ? [{ kind: "text", text }] : [];
  }

  if (BLOCK_SELECTOR.has(element.tagName)) {
    const text = normalizeInlineWhitespace(renderInline(element));
    return text ? [{ kind: "text", text }] : [];
  }

  const descendantBlocks: ConversationBlock[] = [];
  for (const child of Array.from(element.childNodes)) {
    descendantBlocks.push(...extractBlocksFromNode(child));
  }

  if (descendantBlocks.length) {
    return descendantBlocks;
  }

  const fallbackText = normalizeInlineWhitespace(renderInline(element));
  return fallbackText ? [{ kind: "text", text: fallbackText }] : [];
}

function renderInline(node: Node): string {
  if (node.nodeType === 3) {
    return node.textContent ?? "";
  }

  const element = asHtmlElement(node);
  if (!element) {
    return "";
  }

  if (element.matches(INLINE_IGNORED_SELECTOR)) {
    return "";
  }

  if (element.tagName === "BR") {
    return "\n";
  }

  if (element.tagName === "CODE" && element.parentElement?.tagName !== "PRE") {
    return `\`${normalizeInlineWhitespace(element.textContent ?? "")}\``;
  }

  if (element.tagName === "A") {
    const label = normalizeInlineWhitespace(Array.from(element.childNodes).map(renderInline).join(""));
    const href = element.getAttribute("href");
    if (href && label) {
      return `[${label}](${href})`;
    }
    return label;
  }

  const value = Array.from(element.childNodes).map(renderInline).join("");

  if (element.tagName === "STRONG" || element.tagName === "B") {
    return `**${normalizeInlineWhitespace(value)}**`;
  }

  if (element.tagName === "EM" || element.tagName === "I") {
    return `*${normalizeInlineWhitespace(value)}*`;
  }

  return value;
}

function mergeAdjacentTextBlocks(blocks: ConversationBlock[]): ConversationBlock[] {
  const merged: ConversationBlock[] = [];

  for (const block of blocks) {
    if (block.kind !== "text") {
      merged.push(block);
      continue;
    }

    const lastBlock = merged.at(-1);
    if (lastBlock?.kind === "text") {
      lastBlock.text = `${lastBlock.text}\n\n${block.text}`;
      continue;
    }

    merged.push(block);
  }

  return merged;
}

function normalizeInlineWhitespace(value: string): string {
  return value
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function findScrollableConversationElement(doc: Document): HTMLElement | null {
  const firstTurn = getTurnElements(doc).at(0);
  let current = firstTurn?.parentElement ?? null;

  while (current) {
    const styles = window.getComputedStyle(current);
    const canScroll = /(auto|scroll|overlay)/.test(styles.overflowY);
    if (canScroll && current.scrollHeight > current.clientHeight + 40) {
      return current;
    }
    current = current.parentElement;
  }

  return null;
}

function getAutoLoadSignature(doc: Document, scroller: Element): string {
  const turns = collectConversationTurns(doc);
  const firstTurnText = turns.at(0)?.blocks
    .map((block) => ("text" in block ? block.text : ""))
    .join(" ")
    .slice(0, 80);
  return `${turns.length}|${firstTurnText}|${Math.round(scroller.scrollHeight)}`;
}

function setScrollTop(scroller: Element, value: number): void {
  if (scroller instanceof HTMLElement) {
    scroller.scrollTop = value;
    return;
  }

  window.scrollTo({ top: value });
}

function looksLikeAttachment(node: HTMLAnchorElement): boolean {
  const href = node.getAttribute("href")?.toLowerCase() ?? "";
  const label = normalizeInlineWhitespace(node.textContent ?? "").toLowerCase();
  return (
    href.startsWith("blob:") ||
    href.includes("/files/") ||
    /\.(pdf|csv|txt|json|zip|docx?|xlsx?)$/i.test(href) ||
    /attachment|download|file/.test(label)
  );
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function asHtmlElement(node: Node): HTMLElement | null {
  return isHtmlElement(node) ? node : null;
}

function isHtmlElement(node: Node): node is HTMLElement {
  const defaultView = node.ownerDocument?.defaultView;
  return Boolean(defaultView && node instanceof defaultView.HTMLElement);
}

function isAnchorElement(node: HTMLElement): node is HTMLAnchorElement {
  const defaultView = node.ownerDocument?.defaultView;
  return Boolean(defaultView && node instanceof defaultView.HTMLAnchorElement);
}
