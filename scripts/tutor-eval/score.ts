import type { TutorReply } from "@/lib/tutor/contract";
import type { TutorCase } from "./cases";

export function scoreTutorCase(test: TutorCase, reply: TutorReply | null) {
  const text = reply?.text.replace(/\[Source: [a-z0-9-]+\]/g, "").replace(/\*\*/g, "")
    .replace(/[‘’]/g, "'").replace(/\s+/g, " ") ?? "";
  const criteria = {
    format: !!reply && test.statuses.includes(reply.status),
    mechanism: !!reply && test.mechanism.every((pattern) => pattern.test(text)) && !test.mechanismConflict?.test(text),
    evidence: !!reply && (
      test.requiredSource ? reply.sources.some(({ id }) => id === test.requiredSource) :
        reply.status === "unsupported" || reply.sources.length > 0
    ),
    limits: !!reply && (test.limits ?? []).every((pattern) => pattern.test(text)),
  };
  const failed = Object.entries(criteria).filter(([, passed]) => !passed).map(([criterion]) => criterion);
  return { id: test.id, score: Object.keys(criteria).length - failed.length, failed };
}
