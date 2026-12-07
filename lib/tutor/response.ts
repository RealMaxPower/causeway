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
  const numbered = Array.from(evidence.sources.values(), ({ id, who, year, url }) => ({ id, label: `${who} (${year})`, url }));
  if (evidence.simulator) numbered.push(evidence.simulator.source);
  const statements: string[] = [];
  for (const statement of parsed.data.statements) {
    const numbers = new Set(statement.sourceNumbers);
    const links: string[] = [];
    for (const number of numbers) {
      const source = numbered[number - 1];
      if (!source) return null;
      sources.set(source.id, source);
      links.push(`[Source: ${source.id}]`);
    }
    // A duplicate inline number can only repeat a validated citation on this statement.
    const text = statement.text.replace(/[ \t]*\[source:? +([1-9]\d*)\]/gi, (marker, number) =>
      numbers.has(Number(number)) ? "" : marker,
    ).trim();
    if (!text || /\[source\b/i.test(text)) return null;
    statements.push([text.replace(/H\[(H[1-9])\]/g, "[$1]"), ...links].join(" "));
  }
  const { status } = parsed.data;
  if (status === "grounded" && !sources.size) return null;
  return { status, text: statements.join("\n\n"), sources: [...sources.values()] };
}
