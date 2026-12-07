import type { Inputs as RegimeInputs } from "@/components/widgets/regime-composer/model";
import type { Inputs as LeverageInputs } from "@/components/widgets/leverage-stress/model";
import type { Inputs as CryptoInputs } from "@/components/widgets/crypto-sizer/model";

export const MAX_TUTOR_QUESTION = 2_000;
export const MAX_TUTOR_HISTORY_TURNS = 2;
export const MAX_TUTOR_HISTORY_TEXT = 800;
export const MAX_TUTOR_BODY_BYTES = 32_000;
export const TUTOR_SIMULATOR_SOURCE_ID = "causeway-simulator";
export const TUTOR_H9_STRESS_SOURCE = {
  id: "causeway-h9-stress-model",
  label: "H9 portfolio stress model",
  url: "/nodes/H9?l=2",
} as const satisfies TutorSource;

export type TutorWidgetContext =
  | { kind: "regime"; inputs: RegimeInputs; earlier?: RegimeInputs }
  | { kind: "leverage"; inputs: Pick<LeverageInputs, "kind" | "rateType" | "rateStressBp" | "assetStressPct" | "incomeStressPct"> }
  | { kind: "crypto"; inputs: Omit<CryptoInputs, "portfolio"> };

export const TUTOR_WIDGETS = {
  regime: { nodeId: "H1", label: "regime composer settings", question: "What can I conclude from these hypothetical readings?" },
  leverage: { nodeId: "H7", label: "asset type, rate type and shocks on a sample loan", question: "What would these shocks change for the sample loan?" },
  crypto: { nodeId: "H9", label: "allocation, returns, volatility and loss percentages", question: "What do these assumptions imply for the portfolio’s loss and variance?" },
} as const;

export interface TutorTurn {
  question: string;
  answer: string;
}

export interface TutorSource {
  id: string;
  label: string;
  url: string;
}

export type TutorStatus = "grounded" | "uncertain" | "unsupported";

export interface TutorReply {
  text: string;
  status: TutorStatus;
  sources: TutorSource[];
}
