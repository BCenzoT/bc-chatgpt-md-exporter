import { describe, expect, it } from "vitest";

import { buildDownloadFileName, sanitizeTitle } from "../src/shared/filename";
import { renderConversationMarkdown } from "../src/shared/markdown";
import type { ConversationTurn } from "../src/shared/types";

describe("filename helpers", () => {
  it("sanitizes titles into stable slugs", () => {
    expect(sanitizeTitle(" Estratégia de Lançamento - ChatGPT ")).toBe("estrategia-de-lancamento");
  });

  it("builds a timestamped markdown filename", () => {
    const fileName = buildDownloadFileName("Launch Plan", new Date(2026, 3, 22, 18, 45, 12));
    expect(fileName).toBe("chatgpt-launch-plan-20260422-184512.md");
  });
});

describe("markdown rendering", () => {
  it("renders headings, code fences, lists, and omitted assets", () => {
    const turns: ConversationTurn[] = [
      {
        role: "user",
        index: 0,
        blocks: [{ kind: "text", text: "Show me an example." }]
      },
      {
        role: "assistant",
        index: 1,
        blocks: [
          { kind: "heading", level: 2, text: "Example" },
          { kind: "code", language: "ts", text: "const x = 1;" },
          { kind: "list", ordered: false, items: ["Alpha", "Beta"] },
          { kind: "omitted_asset", assetType: "image", label: "[Image omitted]" }
        ]
      }
    ];

    const markdown = renderConversationMarkdown({
      title: "Demo",
      sourceUrl: "https://chatgpt.com/c/example",
      exportedAt: new Date("2026-04-22T18:45:12Z"),
      turns
    });

    expect(markdown).toContain("---\ntitle: \"Demo\"");
    expect(markdown).toContain("source: \"https://chatgpt.com/c/example\"");
    expect(markdown).toContain("exported_at: \"2026-04-22T18:45:12.000Z\"");
    expect(markdown).toContain("turns: 2\n---");
    expect(markdown).not.toContain("\n# Demo\n");
    expect(markdown).toContain("<user>\nShow me an example.\n</user>");
    expect(markdown).toContain("<chatgpt>");
    expect(markdown).toContain("</chatgpt>");
    expect(markdown).toContain("## Example");
    expect(markdown).toContain("```ts\nconst x = 1;\n```");
    expect(markdown).toContain("- Alpha");
    expect(markdown).toContain("[Image omitted]");
  });

  it("escapes structural role tags inside normal text blocks", () => {
    const turns: ConversationTurn[] = [
      {
        role: "assistant",
        index: 0,
        blocks: [{ kind: "text", text: "Literal tags like <user> and </chatgpt> should not break framing." }]
      }
    ];

    const markdown = renderConversationMarkdown({
      title: "Escaping",
      sourceUrl: "https://chatgpt.com/c/example",
      exportedAt: new Date("2026-04-22T18:45:12Z"),
      turns
    });

    expect(markdown).toContain("&lt;user&gt;");
    expect(markdown).toContain("&lt;/chatgpt&gt;");
  });

  it("quotes frontmatter values safely for downstream parsers", () => {
    const markdown = renderConversationMarkdown({
      title: "A: \"quoted\" title",
      sourceUrl: "https://chatgpt.com/c/example?x=1&y=2",
      exportedAt: new Date("2026-04-22T18:45:12Z"),
      turns: []
    });

    expect(markdown).toContain("title: \"A: \\\"quoted\\\" title\"");
    expect(markdown).toContain("source: \"https://chatgpt.com/c/example?x=1&y=2\"");
  });
});
