// Free trial / subscription rules and validation of what the admin and users submit.
import { getConfig, type Plan } from "./config";
import type { Role } from "./store";

const DAY = 86_400_000;

export type AccessStatus = "admin" | "free" | "trial" | "subscribed" | "locked";
export type Access = { status: AccessStatus; hasAccess: boolean; endsAt: string; daysLeft: number };

/** Parses an ISO timestamp or a plain date typed in the sheet (a plain date lasts to the end of that day). */
export function parseEnd(s: string | undefined | null): number | null {
  const v = (s || "").trim();
  if (!v) return null;
  const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T23:59:59Z` : v);
  return Number.isNaN(t) ? null : t;
}

/** Trial end for an account that has none stored yet: trial starts at signup (or at roll-out for older accounts). */
export function defaultTrialEnd(createdAt: string): string {
  const b = getConfig().billing;
  const start = Math.max(parseEnd(createdAt) ?? 0, parseEnd(b.startedAt) ?? Date.now());
  return new Date(start + b.trialDays * DAY).toISOString();
}

export function evaluate(role: Role, isBuiltInAdmin: boolean, rec: { createdAt: string; trialEndsAt: string; subscriptionEndsAt: string }): Access {
  const b = getConfig().billing;
  const now = Date.now();
  const left = (t: number) => Math.max(0, Math.ceil((t - now) / DAY));
  if (isBuiltInAdmin || role === "admin") return { status: "admin", hasAccess: true, endsAt: "", daysLeft: 0 };
  if (!b.enabled) return { status: "free", hasAccess: true, endsAt: "", daysLeft: 0 };
  const sub = parseEnd(rec.subscriptionEndsAt);
  if (sub && sub > now) return { status: "subscribed", hasAccess: true, endsAt: new Date(sub).toISOString(), daysLeft: left(sub) };
  const trial = parseEnd(rec.trialEndsAt) ?? parseEnd(defaultTrialEnd(rec.createdAt));
  if (trial && trial > now) return { status: "trial", hasAccess: true, endsAt: new Date(trial).toISOString(), daysLeft: left(trial) };
  return { status: "locked", hasAccess: false, endsAt: sub || trial ? new Date(Math.max(sub || 0, trial || 0)).toISOString() : "", daysLeft: 0 };
}

/** New subscription end: extends from the current end if it is still in the future, otherwise from now. */
export function extend(currentEnd: string, days: number): string {
  const cur = parseEnd(currentEnd);
  const base = cur && cur > Date.now() ? cur : Date.now();
  return new Date(base + days * DAY).toISOString();
}

/* ---------------- what is shown to users ---------------- */

export function publicMethods() {
  const b = getConfig().billing;
  const out: { id: "bkash" | "nagad" | "bank"; label: string; fields: { label: string; value: string }[] }[] = [];
  if (b.bkash.number) out.push({ id: "bkash", label: "bKash", fields: [{ label: "bKash number", value: b.bkash.number }] });
  if (b.nagad.number) out.push({ id: "nagad", label: "Nagad", fields: [{ label: "Nagad number", value: b.nagad.number }] });
  const k = b.bank;
  if (k.accountNumber) {
    const fields = [
      k.bankName && { label: "Bank", value: k.bankName },
      k.accountName && { label: "Account name", value: k.accountName },
      { label: "Account number", value: k.accountNumber },
      k.routingNumber && { label: "Routing number", value: k.routingNumber },
      k.branch && { label: "Branch", value: k.branch },
    ].filter(Boolean) as { label: string; value: string }[];
    out.push({ id: "bank", label: "Bank transfer", fields });
  }
  return out;
}

/* ---------------- validation ---------------- */

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const phone = (v: unknown, label: string) => {
  const d = text(v, 30).replace(/[\s()+-]/g, "");
  if (!d) return "";
  if (!/^\d{8,15}$/.test(d)) throw new Error(`${label} must be 8-15 digits.`);
  return d;
};

export function parseBillingSettings(body: any) {
  const cur = getConfig().billing;
  const trialDays = Number(body?.trialDays);
  if (!Number.isInteger(trialDays) || trialDays < 0 || trialDays > 365) throw new Error("Trial days must be a whole number from 0 to 365.");

  const rawPlans = Array.isArray(body?.plans) ? body.plans : [];
  if (rawPlans.length < 1 || rawPlans.length > 6) throw new Error("Add between 1 and 6 plans.");
  const used = new Set<string>();
  const plans: Plan[] = rawPlans.map((p: any, i: number) => {
    const name = text(p?.name, 30);
    const days = Number(p?.days);
    const price = Number(p?.price);
    if (!name) throw new Error(`Plan ${i + 1}: enter a name.`);
    if (!Number.isInteger(days) || days < 1 || days > 3660) throw new Error(`Plan "${name}": days must be a whole number from 1 to 3660.`);
    if (!Number.isFinite(price) || price < 0 || price > 1_000_000) throw new Error(`Plan "${name}": price must be between 0 and 1,000,000.`);
    let id = text(p?.id, 20).replace(/[^a-z0-9_-]/gi, "").toLowerCase() || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `plan${i + 1}`;
    while (used.has(id)) id += "x";
    used.add(id);
    return { id, name, days, price: Math.round(price * 100) / 100 };
  });

  return {
    ...cur,
    enabled: typeof body?.enabled === "boolean" ? body.enabled : cur.enabled,
    trialDays,
    plans,
    bkash: { number: phone(body?.bkash?.number, "bKash number") },
    nagad: { number: phone(body?.nagad?.number, "Nagad number") },
    bank: {
      bankName: text(body?.bank?.bankName, 60),
      accountName: text(body?.bank?.accountName, 60),
      accountNumber: text(body?.bank?.accountNumber, 40),
      routingNumber: text(body?.bank?.routingNumber, 20),
      branch: text(body?.bank?.branch, 60),
    },
    instructions: text(body?.instructions, 600),
  };
}

/** Validates a payment request sent by a user. */
export function parsePaymentRequest(body: any) {
  const b = getConfig().billing;
  const plan = b.plans.find((p) => p.id === body?.planId);
  if (!plan) throw new Error("Please choose a plan.");
  const method = body?.method;
  if (!publicMethods().some((m) => m.id === method)) throw new Error("Please choose one of the payment methods.");
  const trxId = text(body?.trxId, 40);
  if (!/^[A-Za-z0-9\-_.\/]{6,40}$/.test(trxId)) throw new Error("Enter the transaction ID exactly as shown in your payment message (6-40 letters/numbers).");
  let senderNumber = "";
  if (method === "bkash" || method === "nagad") {
    senderNumber = text(body?.senderNumber, 20).replace(/[\s()+-]/g, "");
    if (!/^(88)?01[3-9]\d{8}$/.test(senderNumber)) throw new Error("Enter the mobile number you paid from (e.g. 01712345678).");
  } else {
    senderNumber = text(body?.senderNumber, 40); // for bank: sender account / reference (optional)
  }
  return { plan, method: method as "bkash" | "nagad" | "bank", trxId, senderNumber, note: text(body?.note, 200) };
}
