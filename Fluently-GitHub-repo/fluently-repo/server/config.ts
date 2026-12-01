// Runtime configuration managed from the Admin panel, persisted in data/config.json.
// (Sheet link, Gemini API keys, sign-up switch, admin account, session secret.)
import crypto from "crypto";
import fs from "fs";
import path from "path";
import webpush from "web-push";
import { hashPassword } from "./auth-crypto";

import { APP_ROOT, DATA_DIR } from "./paths";
import { markDirty } from "./persist";

export { APP_ROOT, DATA_DIR };
const FILE = path.join(DATA_DIR, "config.json");

export type GeminiKey = {
  id: string;
  label: string;
  key: string;
  enabled: boolean;
  addedAt: string;
  lastError?: string;
  lastErrorAt?: string;
};

export type Plan = { id: string; name: string; days: number; price: number };

/** Free trial + paid subscription. Payment is manual (bKash / Nagad / bank) and approved by the admin. */
export type Billing = {
  enabled: boolean;
  trialDays: number;
  currency: string;
  startedAt: string; // existing users get their trial from this moment (never earlier than their signup)
  plans: Plan[];
  bkash: { number: string };
  nagad: { number: string };
  bank: { bankName: string; accountName: string; accountNumber: string; routingNumber: string; branch: string };
  instructions: string;
};

export type Config = {
  sheetUrl: string;
  sheetSecret: string;
  geminiKeys: GeminiKey[];
  allowSignup: boolean;
  maxDevices: number; // how many devices one (non-admin) account can be logged in on at once
  brandName: string;
  contact: { whatsapp: string; facebook: string }; // already normalised (digits / https URL), empty = hidden
  vapid: { publicKey: string; privateKey: string }; // keys for phone push notifications
  logoV: number; // 0 = no custom logo uploaded
  billing: Billing;
  sessionSecret: string;
  admin: { username: string; display: string; passwordHash: string; defaultPassword: boolean };
};

let cfg: Config | null = null;
let cfgMtime = 0;

const fileMtime = () => {
  try {
    return fs.statSync(FILE).mtimeMs;
  } catch {
    return 0;
  }
};

/** Always the current settings. If another server process (some hosts run several) changed config.json, it is re-read. */
export function getConfig(): Config {
  if (!cfg) throw new Error("Config not loaded yet");
  const m = fileMtime();
  if (m && m !== cfgMtime) {
    try {
      cfg = normalize(JSON.parse(fs.readFileSync(FILE, "utf8")), cfg.admin);
      cfgMtime = m;
    } catch {
      /* half-written file: keep what we have, try again next time */
    }
  }
  return cfg;
}

export function saveConfig() {
  if (!cfg) return;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = FILE + `.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
  cfgMtime = fileMtime();
  markDirty("config");
}

/** Loads (or creates) the config. Must be awaited once at start-up. */
export async function initConfig(): Promise<Config> {
  let raw: Partial<Config> = {};
  try {
    raw = JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    /* first run */
  }

  const adminDisplay = process.env.ADMIN_USERNAME || "SRH_Hacker";
  let admin = raw.admin;
  if (!admin || !admin.passwordHash) {
    admin = {
      username: adminDisplay.toLowerCase(),
      display: adminDisplay,
      passwordHash: await hashPassword(process.env.ADMIN_PASSWORD || "Pass123"),
      // an ADMIN_PASSWORD given by the host's settings is the owner's own choice, not the well-known default
      defaultPassword: !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD === "Pass123",
    };
  }

  cfg = normalize(raw, admin);
  saveConfig();
  return cfg;
}

/** Fills every missing setting with its default (also used when the file is re-read). */
function normalize(raw: Partial<Config>, admin: Config["admin"]): Config {
  // Environment variables only act as first-run defaults; the Admin panel wins afterwards.
  const keys: GeminiKey[] = Array.isArray(raw.geminiKeys) ? raw.geminiKeys : [];
  if (!keys.length && process.env.GEMINI_API_KEY) {
    keys.push({ id: crypto.randomBytes(6).toString("hex"), label: "From environment", key: process.env.GEMINI_API_KEY.trim(), enabled: true, addedAt: new Date().toISOString() });
  }

  return {
    // environment variables win (needed on hosts that wipe the disk: they hold the link to the sheet)
    sheetUrl: (process.env.APPS_SCRIPT_URL || "").trim() || raw.sheetUrl || "",
    sheetSecret: (process.env.SHEET_SECRET || "").trim() || raw.sheetSecret || "",
    geminiKeys: keys,
    brandName: raw.brandName || "Fluently",
    contact: { whatsapp: raw.contact?.whatsapp || "", facebook: raw.contact?.facebook || "" },
    vapid: raw.vapid?.publicKey && raw.vapid?.privateKey ? raw.vapid : webpush.generateVAPIDKeys(),
    logoV: raw.logoV || 0,
    billing: {
      enabled: raw.billing?.enabled ?? true,
      trialDays: raw.billing?.trialDays ?? 7,
      currency: raw.billing?.currency || "BDT",
      startedAt: raw.billing?.startedAt || new Date().toISOString(),
      // placeholder prices: change them in Admin -> Billing
      plans: raw.billing?.plans?.length
        ? raw.billing.plans
        : [
            { id: "monthly", name: "1 Month", days: 30, price: 300 },
            { id: "quarterly", name: "3 Months", days: 90, price: 800 },
          ],
      bkash: { number: raw.billing?.bkash?.number || "" },
      nagad: { number: raw.billing?.nagad?.number || "" },
      bank: {
        bankName: raw.billing?.bank?.bankName || "",
        accountName: raw.billing?.bank?.accountName || "",
        accountNumber: raw.billing?.bank?.accountNumber || "",
        routingNumber: raw.billing?.bank?.routingNumber || "",
        branch: raw.billing?.bank?.branch || "",
      },
      instructions:
        raw.billing?.instructions ??
        "Send the amount, then enter your transaction ID below. Your access is switched on after the admin checks the payment.",
    },
    maxDevices: Math.min(5, Math.max(1, Math.floor(Number(raw.maxDevices) || 1))),
    allowSignup: raw.allowSignup ?? (process.env.ALLOW_SIGNUP || "true").toLowerCase() !== "false",
    sessionSecret: raw.sessionSecret || process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex"),
    // the admin account stored in the file wins (it may have been changed by another server instance)
    admin: raw.admin && raw.admin.passwordHash ? raw.admin : admin,
  };
}

/* ---------------- Gemini key pool ---------------- */

const COOLDOWN_MS = 60_000;
const cooldown = new Map<string, number>(); // key id -> retry-after timestamp
let rr = 0;

export function availableKeys(): GeminiKey[] {
  const now = Date.now();
  const list = getConfig().geminiKeys.filter((k) => k.enabled && k.key);
  if (!list.length) return [];
  const ready = list.filter((k) => (cooldown.get(k.id) || 0) <= now);
  const pool = ready.length ? ready : list; // if every key is cooling down, try them anyway
  const start = rr++ % pool.length;
  return pool.slice(start).concat(pool.slice(0, start));
}

export function reportKeyFailure(id: string, err: unknown) {
  cooldown.set(id, Date.now() + COOLDOWN_MS);
  const k = getConfig().geminiKeys.find((x) => x.id === id);
  if (k) {
    k.lastError = String((err as any)?.message || err).slice(0, 200);
    k.lastErrorAt = new Date().toISOString();
    saveConfig();
  }
}

export function clearKeyCooldown(id: string) {
  cooldown.delete(id);
}

/** Errors that mean "this key is exhausted / invalid -> try another one". */
export function isKeyProblem(err: unknown): boolean {
  const m = String((err as any)?.message || err).toLowerCase();
  const status = (err as any)?.status || (err as any)?.code;
  return (
    status === 429 || status === 401 || status === 403 ||
    /429|quota|rate.?limit|resource_exhausted|api key|api_key|permission|unauthenticated|billing/.test(m)
  );
}
