// Storage backends: Google Sheet (production), local JSON file (dev, LOCAL_STORE=true), or "none" (not connected yet).
import fs from "fs";
import path from "path";
import { DATA_DIR, getConfig } from "./config";

export type Role = "user" | "admin";
export type Status = "active" | "disabled";
export type Summary = Record<string, string | number>;

export const SUMMARY_KEYS = [
  "progressPct", "daysCompleted", "lessonsCompleted", "checkpointsDone", "vocabWords",
  "mockTests", "latestMock", "streakDays", "targetBand", "examDate", "planStart",
] as const;

export type UserRecord = {
  username: string;
  passwordHash: string;
  role: Role;
  status: Status;
  resetPassword: string; // admin-typed temporary password (plain) waiting to be converted to a hash
  createdAt: string;
  lastLogin: string;
  lastSaved: string;
  trialEndsAt: string;
  subscriptionEndsAt: string;
  plan: string; // last plan bought
  totalPaid: number;
  summary: Summary;
};

export type UserPatch = {
  passwordHash?: string;
  role?: Role;
  status?: Status;
  clearResetPassword?: boolean;
  resetPassword?: string;
  trialEndsAt?: string;
  subscriptionEndsAt?: string;
  plan?: string;
  totalPaid?: number;
};

export type Payment = {
  id: string;
  username: string;
  planId: string;
  planName: string;
  amount: number;
  days: number;
  method: "bkash" | "nagad" | "bank";
  trxId: string;
  senderNumber: string;
  note: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  decidedAt: string;
  decidedNote: string;
  grantedUntil: string;
};

export type Stats = { total: number; active: number; disabled: number; avgProgress: number; trial: number; subscribed: number; expired: number; revenue: number };
export type UserQuery = { offset: number; limit: number; q?: string };
export type LoadedState = { state: unknown; savedAt: string } | null;

export class NotConnectedError extends Error {
  constructor() {
    super("The app is not set up yet. Please contact the admin.");
  }
}

export interface Store {
  readonly kind: "sheet" | "local" | "none";
  ping(): Promise<string>;
  getUser(username: string): Promise<UserRecord | null>;
  /** Returns false when the username already exists. */
  createUser(username: string, passwordHash: string, extra?: { trialEndsAt?: string }): Promise<boolean>;
  updateUser(username: string, patch: UserPatch): Promise<boolean>;
  /** Newest accounts first, paged (the sheet may hold very many users). */
  listUsers(q: UserQuery): Promise<{ users: UserRecord[]; total: number }>;
  stats(): Promise<Stats>;
  addPayment(p: Payment): Promise<void>;
  getPayment(id: string): Promise<Payment | null>;
  updatePayment(id: string, patch: Partial<Payment>): Promise<boolean>;
  listPayments(f: { username?: string; status?: Payment["status"]; limit?: number }): Promise<Payment[]>;
  trxExists(trxId: string): Promise<boolean>;
  deleteUser(username: string): Promise<boolean>;
  touchLogin(username: string): Promise<void>;
  loadState(username: string): Promise<LoadedState>;
  saveState(username: string, state: unknown, summary: Summary): Promise<string>;
  lookup(word: string): Promise<unknown>;
}

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));
const role = (v: unknown): Role => (str(v).trim().toLowerCase() === "admin" ? "admin" : "user");
const status = (v: unknown): Status => (str(v).trim().toLowerCase() === "disabled" ? "disabled" : "active");

function toRecord(r: any): UserRecord {
  const summary: Summary = {};
  for (const k of SUMMARY_KEYS) summary[k] = str(r?.[k] ?? r?.summary?.[k]); // flat (sheet row) or nested (local file)
  return {
    username: str(r?.username).toLowerCase(),
    passwordHash: str(r?.passwordHash),
    role: role(r?.role),
    status: status(r?.status),
    resetPassword: str(r?.resetPassword),
    createdAt: str(r?.createdAt),
    lastLogin: str(r?.lastLogin),
    lastSaved: str(r?.lastSaved),
    trialEndsAt: str(r?.trialEndsAt),
    subscriptionEndsAt: str(r?.subscriptionEndsAt),
    plan: str(r?.plan),
    totalPaid: Number(r?.totalPaid) || 0,
    summary,
  };
}

function toPayment(r: any): Payment {
  const m = str(r?.method).toLowerCase();
  const st = str(r?.status).toLowerCase();
  return {
    id: str(r?.id),
    username: str(r?.username).toLowerCase(),
    planId: str(r?.planId),
    planName: str(r?.planName),
    amount: Number(r?.amount) || 0,
    days: Number(r?.days) || 0,
    method: m === "nagad" ? "nagad" : m === "bank" ? "bank" : "bkash",
    trxId: str(r?.trxId),
    senderNumber: str(r?.senderNumber),
    note: str(r?.note),
    status: st === "approved" ? "approved" : st === "rejected" ? "rejected" : "pending",
    createdAt: str(r?.createdAt),
    decidedAt: str(r?.decidedAt),
    decidedNote: str(r?.decidedNote),
    grantedUntil: str(r?.grantedUntil),
  };
}

/* ------------------------------------------------------------------ */
/* Google Sheet (through the Apps Script web app)                      */
/* ------------------------------------------------------------------ */

class SheetStore implements Store {
  readonly kind = "sheet" as const;
  constructor(private url: string, private secret: string) {}

  private async call<T = any>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
    // text/plain keeps this a "simple" request; Apps Script answers with a 302 that fetch follows
    const r = await fetch(this.url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ secret: this.secret, action, ...payload }),
      redirect: "follow",
      signal: AbortSignal.timeout(30000),
    });
    const text = await r.text();
    let data: any;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Google Sheet did not return JSON. The link must end with /exec and "Who has access" must be "Anyone".');
    }
    if (!data.ok) throw new Error(data.error || "Google Sheet error");
    return data as T;
  }

  async ping() {
    const r = await this.call<{ sheet: string }>("ping");
    return r.sheet || "OK";
  }
  async getUser(username: string) {
    const r = await this.call<{ user: any | null }>("getUser", { username });
    return r.user ? toRecord(r.user) : null;
  }
  async createUser(username: string, passwordHash: string, extra?: { trialEndsAt?: string }) {
    return (await this.call<{ created: boolean }>("createUser", { username, passwordHash, ...extra })).created;
  }
  async updateUser(username: string, patch: UserPatch) {
    return (await this.call<{ updated: boolean }>("updateUser", { username, patch })).updated;
  }
  async listUsers(q: UserQuery) {
    const r = await this.call<{ users: any[]; total: number }>("listUsers", q);
    return { users: r.users.map(toRecord), total: r.total };
  }
  async stats() {
    return (await this.call<{ stats: Stats }>("stats")).stats;
  }
  async addPayment(p: Payment) {
    await this.call("addPayment", { payment: p });
  }
  async getPayment(id: string) {
    const r = await this.call<{ payment: any | null }>("getPayment", { id });
    return r.payment ? toPayment(r.payment) : null;
  }
  async updatePayment(id: string, patch: Partial<Payment>) {
    return (await this.call<{ updated: boolean }>("updatePayment", { id, patch })).updated;
  }
  async listPayments(f: { username?: string; status?: Payment["status"]; limit?: number }) {
    return (await this.call<{ payments: any[] }>("listPayments", f)).payments.map(toPayment);
  }
  async trxExists(trxId: string) {
    return (await this.call<{ exists: boolean }>("trxExists", { trxId })).exists;
  }
  async deleteUser(username: string) {
    return (await this.call<{ deleted: boolean }>("deleteUser", { username })).deleted;
  }
  async touchLogin(username: string) {
    await this.call("touchLogin", { username });
  }
  // short cache: the app polls for changes, and the sheet should not be read on every poll
  private stateCache = new Map<string, { at: number; value: LoadedState }>();
  async loadState(username: string): Promise<LoadedState> {
    const hit = this.stateCache.get(username);
    if (hit && Date.now() - hit.at < 30_000) return hit.value;
    const r = await this.call<{ state: unknown | null; savedAt: string }>("load", { username });
    const value: LoadedState = r.state == null ? null : { state: r.state, savedAt: r.savedAt || "" };
    this.stateCache.set(username, { at: Date.now(), value });
    return value;
  }
  async saveState(username: string, state: unknown, summary: Summary) {
    const savedAt = (await this.call<{ savedAt: string }>("save", { username, state, summary })).savedAt;
    this.stateCache.set(username, { at: Date.now(), value: { state, savedAt } });
    return savedAt;
  }
  async lookup(word: string) {
    return this.call("lookup", { word });
  }

  /** small encrypted app documents (see persist.ts) */
  async kvGet(name: string) {
    return (await this.call<{ doc: { value: string; updatedAt: string } | null }>("kvGet", { name })).doc;
  }
  async kvSet(name: string, value: string) {
    return (await this.call<{ updatedAt: string }>("kvSet", { name, value })).updatedAt;
  }
  async kvMeta(names: string[]) {
    return (await this.call<{ meta: Record<string, string> }>("kvMeta", { names })).meta;
  }
}

/* ------------------------------------------------------------------ */
/* Local JSON file (development only)                                  */
/* ------------------------------------------------------------------ */

type LocalDb = { users: Record<string, UserRecord>; states: Record<string, { savedAt: string; state: unknown }>; payments: Payment[] };

async function dictionaryLookup(word: string) {
  const w = word.trim();
  const res = await fetch("https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(w.toLowerCase()), {
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  if (!res || !res.ok) return { ok: true, word: w, english: w, dict: null };
  const arr: any[] = await res.json();
  const e = arr[0] || {};
  const phonetic = e.phonetic || (e.phonetics || []).find((p: any) => p.text)?.text || "";
  const meanings = (e.meanings || []).slice(0, 3).map((m: any) => ({
    partOfSpeech: m.partOfSpeech,
    definitions: (m.definitions || []).slice(0, 2).map((d: any) => d.definition),
    synonyms: (m.synonyms || []).slice(0, 6),
  }));
  const synonyms = Array.from(new Set((e.meanings || []).flatMap((m: any) => m.synonyms || []))).slice(0, 10);
  return { ok: true, word: w, english: w, dict: { phonetic, meanings, synonyms } };
}

class LocalStore implements Store {
  readonly kind = "local" as const;
  private file = path.join(DATA_DIR, "local-store.json");
  private db: LocalDb;

  constructor() {
    try {
      this.db = JSON.parse(fs.readFileSync(this.file, "utf8"));
      this.db.payments = this.db.payments || [];
    } catch {
      this.db = { users: {}, states: {}, payments: [] };
    }
  }
  private persist() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(this.db, null, 2));
    fs.renameSync(tmp, this.file);
  }
  async ping() {
    return "local file";
  }
  async getUser(username: string) {
    const u = this.db.users[username];
    return u ? toRecord(u) : null;
  }
  async createUser(username: string, passwordHash: string, extra?: { trialEndsAt?: string }) {
    if (this.db.users[username]) return false;
    this.db.users[username] = toRecord({ username, passwordHash, role: "user", status: "active", createdAt: new Date().toISOString(), trialEndsAt: extra?.trialEndsAt || "" });
    this.persist();
    return true;
  }
  async updateUser(username: string, p: UserPatch) {
    const u = this.db.users[username];
    if (!u) return false;
    if (p.passwordHash !== undefined) u.passwordHash = p.passwordHash;
    if (p.role) u.role = p.role;
    if (p.status) u.status = p.status;
    if (p.resetPassword !== undefined) u.resetPassword = p.resetPassword;
    if (p.clearResetPassword) u.resetPassword = "";
    if (p.trialEndsAt !== undefined) u.trialEndsAt = p.trialEndsAt;
    if (p.subscriptionEndsAt !== undefined) u.subscriptionEndsAt = p.subscriptionEndsAt;
    if (p.plan !== undefined) u.plan = p.plan;
    if (p.totalPaid !== undefined) u.totalPaid = p.totalPaid;
    this.persist();
    return true;
  }
  async listUsers({ offset, limit, q }: UserQuery) {
    let all = Object.values(this.db.users).map(toRecord).reverse(); // newest first
    if (q) all = all.filter((u) => u.username.includes(q.toLowerCase()));
    return { users: all.slice(offset, offset + limit), total: all.length };
  }
  async stats(): Promise<Stats> {
    const us = Object.values(this.db.users).map(toRecord);
    const now = Date.now();
    const t = (s: string) => (s ? Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + "T23:59:59Z" : s) : NaN);
    const subscribed = us.filter((u) => t(u.subscriptionEndsAt) > now).length;
    const trial = us.filter((u) => !(t(u.subscriptionEndsAt) > now) && (!u.trialEndsAt || t(u.trialEndsAt) > now)).length;
    const prog = us.map((u) => Number(u.summary.progressPct) || 0);
    return {
      total: us.length,
      active: us.filter((u) => u.status === "active").length,
      disabled: us.filter((u) => u.status === "disabled").length,
      avgProgress: prog.length ? Math.round(prog.reduce((a, b) => a + b, 0) / prog.length) : 0,
      trial,
      subscribed,
      expired: us.length - subscribed - trial,
      revenue: this.db.payments.filter((p) => p.status === "approved").reduce((a, p) => a + p.amount, 0),
    };
  }
  async addPayment(p: Payment) {
    this.db.payments.push(p);
    this.persist();
  }
  async getPayment(id: string) {
    const p = this.db.payments.find((x) => x.id === id);
    return p ? toPayment(p) : null;
  }
  async updatePayment(id: string, patch: Partial<Payment>) {
    const p = this.db.payments.find((x) => x.id === id);
    if (!p) return false;
    Object.assign(p, patch);
    this.persist();
    return true;
  }
  async listPayments({ username, status, limit = 200 }: { username?: string; status?: Payment["status"]; limit?: number }) {
    let l = this.db.payments.slice().reverse();
    if (username) l = l.filter((p) => p.username === username);
    if (status) l = l.filter((p) => p.status === status);
    return l.slice(0, limit).map(toPayment);
  }
  async trxExists(trxId: string) {
    return this.db.payments.some((p) => p.trxId.toLowerCase() === trxId.toLowerCase());
  }
  async deleteUser(username: string) {
    if (!this.db.users[username]) return false;
    delete this.db.users[username];
    delete this.db.states[username];
    this.persist();
    return true;
  }
  async touchLogin(username: string) {
    if (this.db.users[username]) {
      this.db.users[username].lastLogin = new Date().toISOString();
      this.persist();
    }
  }
  async loadState(username: string): Promise<LoadedState> {
    const s = this.db.states[username];
    return s ? { state: s.state, savedAt: s.savedAt } : null;
  }
  async saveState(username: string, state: unknown, summary: Summary) {
    const savedAt = new Date().toISOString();
    this.db.states[username] = { savedAt, state };
    const u = this.db.users[username];
    if (u) {
      u.lastSaved = savedAt;
      u.summary = { ...u.summary, ...summary };
    }
    this.persist();
    return savedAt;
  }
  lookup(word: string) {
    return dictionaryLookup(word);
  }
}

/* ------------------------------------------------------------------ */
/* Not connected                                                       */
/* ------------------------------------------------------------------ */

class NoneStore implements Store {
  readonly kind = "none" as const;
  private no(): never {
    throw new NotConnectedError();
  }
  async ping(): Promise<string> { return this.no(); }
  async getUser(): Promise<UserRecord | null> { return this.no(); }
  async createUser(): Promise<boolean> { return this.no(); }
  async updateUser(): Promise<boolean> { return this.no(); }
  async listUsers(): Promise<{ users: UserRecord[]; total: number }> { return this.no(); }
  async stats(): Promise<Stats> { return this.no(); }
  async addPayment(): Promise<void> { return this.no(); }
  async getPayment(): Promise<Payment | null> { return this.no(); }
  async updatePayment(): Promise<boolean> { return this.no(); }
  async listPayments(): Promise<Payment[]> { return this.no(); }
  async trxExists(): Promise<boolean> { return this.no(); }
  async deleteUser(): Promise<boolean> { return this.no(); }
  async touchLogin(): Promise<void> { return; }
  async loadState(): Promise<LoadedState> { return null; }
  async saveState(): Promise<string> { return this.no(); }
  async lookup(word: string) { return dictionaryLookup(word); }
}

/* ------------------------------------------------------------------ */

let current: Store | null = null;

function build(): Store {
  const { sheetUrl, sheetSecret } = getConfig();
  if (sheetUrl) {
    if (!sheetSecret) return new NoneStore();
    return new SheetStore(sheetUrl, sheetSecret);
  }
  if ((process.env.LOCAL_STORE || "").toLowerCase() === "true") {
    console.warn("[store] LOCAL_STORE=true -> local file storage (development only).");
    return new LocalStore();
  }
  return new NoneStore();
}

export function getStore(): Store {
  if (!current) current = build();
  return current;
}
/** Call after the Admin panel changed the Sheet link. */
export function rebuildStore(): Store {
  current = build();
  return current;
}
/** A store for a link that is being tested but not saved yet. */
export function tempSheetStore(url: string, secret: string): Store {
  return new SheetStore(url, secret);
}

/** Read-only digest of a planner state; keys are the column names in the Users sheet. */
export function summarize(state: any): Summary {
  const days = state?.days && typeof state.days === "object" ? Object.values(state.days as object).filter(Boolean).length : 0;
  const len = (a: unknown) => (Array.isArray(a) ? a.length : 0);
  const mocks: any[] = Array.isArray(state?.mocks) ? state.mocks : [];
  const last = mocks[mocks.length - 1];
  return {
    progressPct: Math.min(100, Math.round((days / 150) * 100)),
    daysCompleted: days,
    lessonsCompleted: len(state?.lessons),
    checkpointsDone: len(state?.checkpoints),
    vocabWords: len(state?.vocab),
    mockTests: mocks.length,
    latestMock: last && typeof last.o !== "undefined" ? String(last.o) : "",
    streakDays: len(state?.streakDates),
    targetBand: String(state?.target ?? ""),
    examDate: String(state?.exam ?? ""),
    planStart: String(state?.start ?? ""),
  };
}
