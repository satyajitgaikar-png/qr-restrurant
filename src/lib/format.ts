export function formatCurrency(amount: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(amount || 0));
  } catch {
    return `$${Number(amount || 0).toFixed(2)}`;
  }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function formatRelativeMinutes(isoDate: string): string {
  const normalized = isoDate.includes("T") ? isoDate : `${isoDate.replace(" ", "T")}Z`;
  const diffMs = Date.now() - new Date(normalized).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function formatDateTime(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const normalized = isoDate.includes("T") ? isoDate : `${isoDate.replace(" ", "T")}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const ORDER_STATUS_META: Record<
  string,
  { label: string; badgeClass: string; stepIndex: number }
> = {
  pending: {
    label: "Pending",
    badgeClass: "bg-amber-400/15 text-amber-200 border-amber-300/30",
    stepIndex: 0,
  },
  accepted: {
    label: "Accepted",
    badgeClass: "bg-sky-400/15 text-sky-200 border-sky-300/30",
    stepIndex: 1,
  },
  preparing: {
    label: "Preparing",
    badgeClass: "bg-indigo-400/20 text-indigo-200 border-indigo-300/35",
    stepIndex: 2,
  },
  ready: {
    label: "Ready to Serve",
    badgeClass: "bg-emerald-400/20 text-emerald-200 border-emerald-300/35",
    stepIndex: 3,
  },
  completed: {
    label: "Completed",
    badgeClass: "bg-slate-400/15 text-slate-200 border-slate-300/25",
    stepIndex: 4,
  },
  cancelled: {
    label: "Cancelled",
    badgeClass: "bg-rose-400/15 text-rose-200 border-rose-300/30",
    stepIndex: -1,
  },
};
