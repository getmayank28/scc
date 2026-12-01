/** "919876543210" → "+91 98765 43210". Other lengths are shown as +digits. */
export function formatPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  return `+${d}`;
}

/** "2m", "3h", "Yesterday", "12 Nov". */
export function shortTime(isoDate: string | null, now = Date.now()): string {
  if (!isoDate) return "";
  const t = new Date(isoDate).getTime();
  const diff = now - t;
  if (diff < 60_000) return "now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`;
  if (diff < 2 * 86_400_000) return "Yesterday";
  return new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function clockTime(isoDate: string): string {
  return new Date(isoDate).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Time left in the 24h window: "14h left", "35m left". */
export function windowLabel(ms: number): string {
  if (ms <= 0) return "Window closed";
  const h = Math.floor(ms / 3_600_000);
  if (h >= 1) return `${h}h left`;
  return `${Math.max(1, Math.floor(ms / 60_000))}m left`;
}

/** "self_employed" → "Self employed". */
export function humanize(value: string | null): string {
  if (!value) return "—";
  const s = value.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// "2_5l" → "₹2.5L", "30k" → "₹30K", "1cr" → "₹1Cr"
const amount = (s: string) =>
  "₹" + s.replace(/^(\d+)_(\d+)/, "$1.$2").replace(/l$/, "L").replace(/k$/, "K").replace(/cr$/, "Cr");

/** users.salaryRange → "₹10L–20L", "Below ₹5L". */
export function salaryLabel(value: string | null): string {
  if (!value) return "—";
  if (value.startsWith("below_")) return `Below ${amount(value.slice("below_".length))}`;
  const [from, to] = value.split("_to_");
  return to ? `${amount(from)}–${amount(to).slice(1)}` : humanize(value);
}

export function inr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

/** Message from an RTK Query error, falling back to a generic line. */
export function errorMessage(err: unknown, fallback = "Something went wrong"): string {
  const data = (err as { data?: { message?: string } } | undefined)?.data;
  return data?.message ?? fallback;
}
