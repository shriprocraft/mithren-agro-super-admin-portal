"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, KeyRound, Lock, Mail } from "lucide-react";
import { Field } from "@/components/admin/field";
import { InlineAlert, LoadingState } from "@/components/admin/primitives";
import { BrandLogo } from "@/components/shell/brand-logo";
import { SiteFooter } from "@/components/shell/site-footer";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { brandAssets } from "@/config/brand";
import { ApiError } from "@/lib/api/client";
import { EMAIL_PATTERN, safeNextPath, signIn, useSession, validateLogin, type LoginErrors } from "@/lib/auth/session";

const NOTICES: Record<string, { tone: "warning" | "danger"; title: string; body: string }> = {
  expired: { tone: "warning", title: "Your session ended", body: "For security, admin sessions end after 30 minutes without activity or 12 hours in total. Sign in again to continue." },
  unreachable: { tone: "danger", title: "The admin API couldn't be reached", body: "Check your connection, or ask the platform team whether the API is running, then try again." },
};

export function LoginView() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const next = safeNextPath(params.get("next"));
  const notice = NOTICES[params.get("reason") ?? ""];

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [errors, setErrors] = React.useState<LoginErrors>({});
  const [failure, setFailure] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [forgotOpen, setForgotOpen] = React.useState(false);
  const emailRef = React.useRef<HTMLInputElement>(null);
  const passwordRef = React.useRef<HTMLInputElement>(null);

  // Already signed in (e.g. the login page was opened directly): go straight to the panel.
  React.useEffect(() => {
    if (session.status === "signed_in" && !submitting) router.replace(next);
  }, [session.status, submitting, router, next]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setFailure(null);
    const found = validateLogin(email, password);
    setErrors(found);
    if (found.email) return emailRef.current?.focus();
    if (found.password) return passwordRef.current?.focus();

    setSubmitting(true);
    try {
      await signIn(email, password);
      router.replace(next);
    } catch (error) {
      setSubmitting(false);
      // The server gives one answer for a wrong email or password, and its own message for a locked account,
      // too many attempts or an unreachable API.
      setFailure(error instanceof ApiError ? error.message : "Sign-in failed. Try again.");
      setPassword("");
      passwordRef.current?.focus();
    }
  };

  if (session.status === "signed_in" && !submitting) return <LoadingState label="Opening the dashboard…" fullHeight />;

  return (
    <div className="flex min-h-svh flex-col bg-soft">
      <main className="flex flex-1 items-center justify-center px-4 py-10 lg:px-8 lg:py-12">
        <div className="grid w-full max-w-[1180px] items-center gap-12 lg:grid-cols-[minmax(0,1fr)_440px]">
          {/* Branded welcome panel (desktop only): the finalized hero at its native 16:9 ratio, uncropped. */}
          <figure className="hidden lg:block">
            <div className="surface-card overflow-hidden rounded-3xl">
              <Image src={brandAssets.hero.src} alt="Fresh vegetables in a Mithren Agro crate in a farm field" width={brandAssets.hero.width} height={brandAssets.hero.height} sizes="(min-width: 1280px) 700px, 55vw" className="block h-auto w-full" />
            </div>
            <figcaption className="mt-5 max-w-xl">
              <span className="block font-heading text-2xl leading-snug font-semibold text-foreground xl:text-[1.75rem]">Mithren Agro administration</span>
              <span className="mt-1.5 block text-sm leading-relaxed text-muted-foreground">Marketplace operations and the agricultural investment programme, managed in one place.</span>
            </figcaption>
          </figure>
          <div className="mx-auto w-full max-w-[440px]">
            <div className="surface-card rounded-3xl px-6 py-8 sm:px-9 sm:py-10">
              <div className="flex justify-center"><BrandLogo className="w-48 sm:w-56" preload /></div>
              <div className="mt-7 text-center">
                <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">Super Admin</p>
                <h1 className="mt-1.5 text-2xl font-semibold text-foreground">Sign in to the admin panel</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">Restricted to marketplace administrators. There is no public registration.</p>
              </div>

              <form onSubmit={submit} noValidate className="mt-7 grid gap-4" aria-describedby={failure ? "login-failure" : undefined}>
                {notice && !failure && (
                  <InlineAlert tone={notice.tone} title={notice.title}>
                    {notice.body}
                  </InlineAlert>
                )}
                {failure && (
                  <div id="login-failure">
                    <InlineAlert tone="danger" title="Sign-in failed">
                      {failure}
                    </InlineAlert>
                  </div>
                )}
                <Field label="Email address" error={errors.email} required>
                  {(control) => (
                  <div className="relative">
                    <Mail className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <Input
                      {...control}
                      ref={emailRef}
                      type="email"
                      name="email"
                      autoComplete="username"
                      inputMode="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) setErrors((er) => ({ ...er, email: undefined }));
                      }}
                      className="pl-11"
                      placeholder="name@example.com"
                    />
                  </div>
                  )}
                </Field>
                <Field label="Password" error={errors.password} required>
                  {(control) => (
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <Input
                      {...control}
                      ref={passwordRef}
                      type={showPassword ? "text" : "password"}
                      name="password"
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errors.password) setErrors((er) => ({ ...er, password: undefined }));
                      }}
                      className="pr-12 pl-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-soft hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                    </button>
                  </div>
                  )}
                </Field>
                <div className="-mt-1 flex justify-end">
                  <button type="button" onClick={() => setForgotOpen(true)} className="min-h-9 cursor-pointer rounded-md text-sm font-medium text-primary hover:text-primary-hover hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                    Forgot password?
                  </button>
                </div>
                <Button type="submit" size="lg" loading={submitting} className="w-full">
                  {submitting ? "Signing in…" : "Sign in"}
                </Button>
              </form>
            </div>
          </div>
        </div>
        <ForgotPasswordDialog open={forgotOpen} onOpenChange={setForgotOpen} initialEmail={email} />
      </main>
      <SiteFooter />
    </div>
  );
}

function ForgotPasswordDialog({ open, onOpenChange, initialEmail }: { open: boolean; onOpenChange: (open: boolean) => void; initialEmail: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <ForgotPasswordBody initialEmail={initialEmail} onClose={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function ForgotPasswordBody({ initialEmail, onClose }: { initialEmail: string; onClose: () => void }) {
  const [email, setEmail] = React.useState(initialEmail);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!email.trim()) return setError("Enter your email address.");
    if (!EMAIL_PATTERN.test(email.trim())) return setError("Enter a valid email address, like name@example.com.");
    setDone(true);
  };

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <KeyRound className="size-5 text-primary" aria-hidden="true" />
          Reset your password
        </DialogTitle>
        <DialogDescription>Self-service password reset isn&apos;t available for admin accounts yet.</DialogDescription>
      </DialogHeader>
      {done ? (
        <>
          <InlineAlert tone="info" title="No email was sent">
            Admin passwords can&apos;t be reset from this page yet. Ask a super admin on the platform team to reset the password for{" "}
            <strong className="break-all">{email.trim()}</strong>. After several wrong passwords an account is locked for 15 minutes, then you can try again.
          </InlineAlert>
          <DialogFooter>
            <Button onClick={onClose}>Back to sign in</Button>
          </DialogFooter>
        </>
      ) : (
        <form onSubmit={submit} noValidate className="grid gap-4">
          <Field label="Email address" error={error} required>
            <Input
              type="email"
              autoComplete="username"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Continue</Button>
          </DialogFooter>
        </form>
      )}
    </DialogContent>
  );
}
