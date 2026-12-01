// scrypt password hashing (separate file so config.ts and auth.ts do not import each other)
import crypto from "crypto";

const KEYLEN = 64;

function scrypt(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, KEYLEN, { N: 16384, r: 8, p: 1 }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

const DUMMY = `scrypt$${"00".repeat(16)}$${"00".repeat(KEYLEN)}`;

/** Spends the same time even when `stored` is missing (no timing leak about unknown users). */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const parts = String(stored || DUMMY).split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const salt = Buffer.from(parts[1], "hex");
  const expected = Buffer.from(parts[2], "hex");
  const actual = await scrypt(password, salt);
  const ok = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  return ok && !!stored;
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const x = crypto.createHash("sha256").update(a).digest();
  const y = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(x, y) && a.length === b.length;
}
