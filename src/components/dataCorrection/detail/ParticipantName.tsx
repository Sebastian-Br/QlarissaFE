import { UserX } from "lucide-react";
import { participantName } from "@/lib/dataCorrectionList";
import type { CorrectionParticipant } from "@/models/DataCorrection";

/** A participant's name; deleted accounts show muted and italic. */
export function ParticipantName({ participant }: { participant: CorrectionParticipant | null }) {
  if (!participant || participant.isDeleted) {
    return (
      <span className="inline-flex items-center gap-1 italic text-slate-500">
        <UserX size={13} aria-hidden="true" />
        {participantName(participant)}
      </span>
    );
  }
  return <span className={`font-medium ${participant.isCurrentUser ? "text-sky-200" : "text-slate-100"}`}>{participantName(participant)}</span>;
}
