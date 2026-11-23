// A coloured pill with the status word in it. The word always shows, so colour is never the only signal.
const TONE: Record<string, string> = {
  RESPONDED: "good", SATISFIED: "good", CREATED: "good",
  SENT: "info", VIEWED: "info",
  PENDING: "warn",
  UNSATISFIED: "bad", FAILED: "bad",
  EXPIRED: "neutral", CANCELLED: "neutral",
};

export default function Badge({ value }: { value: string }) {
  const text = value.charAt(0) + value.slice(1).toLowerCase();
  return <span className={`badge ${TONE[value] ?? "neutral"}`}>{text}</span>;
}
