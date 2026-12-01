import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, Loader2, LogIn, UserPlus, TriangleAlert } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { Button } from "../lib/shadcn/button";
import { Input } from "../lib/shadcn/input";
import { Label } from "../lib/shadcn/label";
import { cn } from "../lib/shadcn/utils";
import { BrandLogo, useBrand } from "../brand/brand";
import { ContactLinks } from "../brand/Contact";

type Info = { storage: "sheet" | "local" | "none"; connected: boolean; signup: boolean; maxDevices: number };

export default function LoginPage() {
  const { login, register } = useAuth();
  const brand = useBrand();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  // shown once, e.g. "You were signed out because this account was opened on another device."
  const [notice] = useState<string | null>(() => {
    try {
      const n = sessionStorage.getItem("auth_notice");
      sessionStorage.removeItem("auth_notice");
      return n;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    fetch("/api/storage-info")
      .then((r) => r.json())
      .then((d) => d?.ok && setInfo({ storage: d.storage, connected: d.connected, signup: d.signup, maxDevices: d.maxDevices || 1 }))
      .catch(() => undefined);
  }, []);

  const signupOpen = info ? info.signup : true;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === "signup" && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    const err = mode === "login" ? await login(username, password) : await register(username, password);
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <div className="grid min-h-screen place-items-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo className="h-16 w-16 rounded-2xl shadow-md" />
          <h1 className="mt-3 text-xl font-bold">{brand.name}</h1>
          <p className="text-sm text-muted-foreground">IELTS Planner + Dania speaking partner</p>
        </div>

        {notice && (
          <div role="status" className="mb-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        <div className="rounded-xl border bg-card p-5 shadow-retool-md">
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-sm font-semibold">
            {(["login", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={m === "signup" && !signupOpen}
                onClick={() => {
                  setMode(m);
                  setError(null);
                }}
                className={cn(
                  "rounded-md py-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                  mode === m ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {m === "login" ? "Log in" : "Sign up"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-3" autoComplete="on">
            <div className="space-y-1.5">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. himel"
                required
              />
              {mode === "signup" && <p className="text-xs text-muted-foreground">3-24 characters: letters, numbers, . - _</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={show ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="absolute right-2 top-2 text-muted-foreground hover:text-foreground"
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {mode === "signup" && <p className="text-xs text-muted-foreground">At least 6 characters.</p>}
            </div>

            {mode === "signup" && (
              <div className="space-y-1.5">
                <Label htmlFor="confirm">Confirm password</Label>
                <Input id="confirm" name="confirm" type={show ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
              </div>
            )}

            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === "login" ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
              {mode === "login" ? "Log in" : "Create account"}
            </Button>
          </form>
        </div>

        {info && !info.signup && info.connected && mode === "login" && (
          <p className="mt-3 text-center text-xs text-muted-foreground">New accounts are closed. Ask the admin to create one for you.</p>
        )}
        <p className="mt-4 text-center text-xs text-muted-foreground">
          {info?.storage === "none"
            ? "This app is not set up yet. Only the admin can log in right now."
            : "Your progress is saved to your own account."}
          {info && info.storage !== "none" && (
            <span className="mt-1 block">
              {info.maxDevices === 1 ? "One account works on one device at a time." : `One account works on up to ${info.maxDevices} devices at a time.`} Logging in here signs out the oldest device.
            </span>
          )}
        </p>
        {(brand.contact.whatsapp || brand.contact.facebook) && (
          <div className="mt-5 rounded-xl border bg-card p-4 text-center">
            <p className="mb-2 text-sm font-semibold">Forgot your password or need help?</p>
            <p className="mb-3 text-xs text-muted-foreground">Contact the admin:</p>
            <ContactLinks username={username.trim().toLowerCase()} className="justify-center" />
          </div>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-1.5 text-[11px] text-muted-foreground">
          {["150-day roadmap", "Vocab + Bangla meaning", "Mock score tracker", "Live voice practice", "IELTS speaking exam"].map((f) => (
            <span key={f} className="rounded-full border px-2 py-0.5">{f}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
