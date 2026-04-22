import type { ConversationBlock, ConversationTurn } from "./types";

interface RenderConversationOptions {
  title: string;
  sourceUrl: string;
  exportedAt: Date;
  turns: ConversationTurn[];
}

export function renderConversationMarkdown({
  title,
  sourceUrl,
  exportedAt,
  turns
}: RenderConversationOptions): string {
  const sections: string[] = [
    renderFrontmatter({
      title,
      sourceUrl,
      exportedAt,
      turnCount: turns.length
    })
  ];

  for (const turn of turns) {
    const tagName = getRoleTagName(turn.role);
    sections.push("", `<${tagName}>`);
    sections.push(renderTurnBlocks(turn.blocks));
    sections.push(`</${tagName}>`);
  }

  return `${sections.join("\n").trim()}\n`;
}

function renderFrontmatter({
  title,
  sourceUrl,
  exportedAt,
  turnCount
}: {
  title: string;
  sourceUrl: string;
  exportedAt: Date;
  turnCount: number;
}): string {
  return [
    "---",
    `title: ${quoteYaml(title)}`,
    `source: ${quoteYaml(sourceUrl)}`,
    `exported_at: ${quoteYaml(exportedAt.toISOString())}`,
    `turns: ${turnCount}`,
    "---"
  ].join("\n");
}

function renderTurnBlocks(blocks: ConversationBlock[]): string {
  const rendered = blocks
    .map((block) => renderBlock(block))
    .filter((block): block is string => block.length > 0);

  return rendered.join("\n\n") || "_No extractable content_";
}

function renderBlock(block: ConversationBlock): string {
  switch (block.kind) {
    case "text":
      return escapeStructuralTags(block.text.trim());
    case "code":
      return `\`\`\`${block.language ?? ""}\n${block.text.replace(/\n+$/, "")}\n\`\`\``;
    case "list":
      return block.items
        .map((item, index) => {
          const prefix = block.ordered ? `${index + 1}.` : "-";
          const normalized = escapeStructuralTags(item.replace(/\n/g, "\n   ").trim());
          return `${prefix} ${normalized}`;
        })
        .join("\n");
    case "quote":
      return escapeStructuralTags(block.text)
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
    case "heading":
      return `${"#".repeat(Math.max(1, Math.min(block.level, 6)))} ${escapeStructuralTags(block.text)}`;
    case "omitted_asset":
      return block.label;
  }
}

function getRoleTagName(role: ConversationTurn["role"]): string {
  switch (role) {
    case "user":
      return "user";
    case "assistant":
      return "chatgpt";
    case "system":
      return "system";
    default:
      return "unknown";
  }
}

function escapeStructuralTags(value: string): string {
  return value
    .replace(/<\/?chatgpt>/g, (match) => match.replace(/</g, "&lt;").replace(/>/g, "&gt;"))
    .replace(/<\/?user>/g, (match) => match.replace(/</g, "&lt;").replace(/>/g, "&gt;"))
    .replace(/<\/?system>/g, (match) => match.replace(/</g, "&lt;").replace(/>/g, "&gt;"))
    .replace(/<\/?unknown>/g, (match) => match.replace(/</g, "&lt;").replace(/>/g, "&gt;"));
}

function quoteYaml(value: string): string {
  return JSON.stringify(value);
}
