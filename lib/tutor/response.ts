import "server-only";
import type { Anthropic } from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { TutorReply, TutorSource } from "./contract";
import type { LessonEvidence } from "./evidence";

const ProviderReply = z.strictObject({
  status: z.enum(["grounded", "uncertain", "unsupported"]),
  statements: z.array(z.strictObject({
    text: z.string().trim().min(1).max(1_200),
    sourceNumbers: z.array(z.number().int().min(1)).max(4),
  })).min(1).max(5),
});

export const TUTOR_REPLY_FORMAT = zodOutputFormat(ProviderReply);

export const UNVERIFIED_TUTOR_REPLY: TutorReply = {
  status: "uncertain",
  text: "I couldn’t verify a grounded answer for this question. Try a narrower question or consult the lesson’s sources.",
  sources: [],
};

export function parseTutorReply(reply: Anthropic.Message, evidence: LessonEvidence): TutorReply | null {
  if (reply.stop_reason !== "end_turn" || !Array.isArray(reply.content)) return null;
  const raw = reply.content.filter((block): block is Anthropic.TextBlock =>
    block?.type === "text" && typeof block.text === "string",
  ).map((block) => block.text).join("").trim();
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = ProviderReply.safeParse(value);
  if (!parsed.success) return null;

  const sources = new Map<string, TutorSource>();
  const numbered = [...evidence.sources.values()];
  const statements: string[] = [];
  for (const statement of parsed.data.statements) {
    if (/\[source\b/i.test(statement.text)) return null;
    const links: string[] = [];
    for (const number of new Set(statement.sourceNumbers)) {
      const source = numbered[number - 1];
      if (!source) return null;
      sources.set(source.id, { id: source.id, label: `${source.who} (${source.year})`, url: source.url });
      links.push(`[Source: ${source.id}]`);
    }
    statements.push([statement.text.replace(/H\[(H[1-9])\]/g, "[$1]"), ...links].join(" "));
  }
  const { status } = parsed.data;
  if (status === "grounded" && !sources.size) return null;
  return { status, text: statements.join("\n\n"), sources: [...sources.values()] };
}
