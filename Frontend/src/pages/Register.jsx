import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Loader2, MailCheck } from "lucide-react";
import AuthShell from "../components/auth/AuthShell.jsx";
import Field from "../components/auth/Field.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useUI } from "../context/UIContext.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { PAGE_TEXT } from "../i18n/pagesTranslations.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Register() {
  const { signUp, verifySignUp } = useAuth();
  const { showToast, isAppMode } = useUI();
  const { language } = useLanguage();
  const txt = (PAGE_TEXT[language] || PAGE_TEXT.en).auth;
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "", otp: "" });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ loading: false, message: "", stage: "register" });

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const onRegister = async (e) => {
    e.preventDefault();
    if (status.stage === "verify") {
      if (!/^\d{6}$/.test(form.otp.trim())) {
        setErrors({ otp: "Enter the six-digit code sent to your email." });
        return;
      }
      setErrors({});
      setStatus({ loading: true, message: "", stage: "verify" });
      try {
        await verifySignUp({ email: form.email.trim(), otp: form.otp });
        showToast("Account verified! Please set your farm location to continue.", { title: "Account created" });
        navigate("/setup-location", { replace: true });
      } catch (err) {
        setStatus({ loading: false, message: err.message, stage: "verify" });
      }
      return;
    }

    const next = {};
    if (form.name.trim().length < 2) next.name = "Tell us your name.";
    if (!EMAIL_RE.test(form.email.trim())) next.email = "Enter a valid email address.";
    if (form.password.length < 8 || form.password.length > 128) {
      next.password = "Use a password between 8 and 128 characters.";
    }
    if (form.confirm !== form.password || !form.confirm) next.confirm = "Passwords don't match.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setStatus({ loading: true, message: "", stage: "register" });
    try {
      await signUp({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      const message = "Check your email inbox and spam/junk folder for the six-digit verification code.";
      setStatus({ loading: false, message, stage: "verify" });
      showToast(`We sent a verification code to ${form.email.trim()}. Check your inbox and spam/junk folder.`, { title: "Check your email", type: "info" });
    } catch (err) {
      setStatus({ loading: false, message: err.message, stage: "register" });
    }
  };

  const resendCode = async () => {
    setStatus({ loading: true, message: "", stage: "verify" });
    try {
      await signUp({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      setStatus({ loading: false, message: "A new code was sent. Check your inbox and spam/junk folder.", stage: "verify" });
      showToast(`A new code was sent to ${form.email.trim()}. Check your inbox and spam/junk folder.`, { title: "Verification email sent", type: "info" });
    } catch (err) {
      setStatus({ loading: false, message: err.message, stage: "verify" });
    }
  };

  if (status.stage === "done") {
    return (
      <AuthShell mode="register">
        <div className="flex flex-col items-start py-6">
          <span className="grid size-14 place-items-center rounded-2xl bg-mint text-ink">
            <MailCheck className="size-6" aria-hidden="true" />
          </span>
          <h1 className="mt-6 text-3xl font-bold tracking-[-0.03em] text-ink">Your account is ready.</h1>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink/60">
            Your account for <strong className="text-ink">{form.email}</strong> is verified and ready. You can start using your workspace now.
          </p>
          <Link
            to={isAppMode ? "/app" : "/workspace"}
            className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-ink px-6 font-semibold text-cream hover:bg-emerald"
          >
            {isAppMode ? "Start shopping" : "Go to workspace"} <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell mode="register">
      <p className="text-[11px] font-semibold text-ink/50">{txt.joinEyebrow}</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink md:text-4xl">{txt.registerTitle}</h1>
      <p className="mt-2 text-sm text-ink/55">
        {status.stage === "verify"
          ? `${txt.resetSubOtp} (${form.email})`
          : txt.registerSub}
      </p>

      <form onSubmit={onRegister} noValidate className="mt-7 space-y-4">
        {status.stage === "verify" ? (
          <Field
            label={txt.otpLabel}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            value={form.otp}
            onChange={set("otp")}
            error={errors.otp}
          />
        ) : (
          <>
            <Field label={txt.nameLabel} autoComplete="name" placeholder="Aarav Sen" value={form.name} onChange={set("name")} error={errors.name} />
            <Field
              label={txt.email}
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={set("email")}
              error={errors.email}
            />
            <Field
              label={txt.password}
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={form.password}
              onChange={set("password")}
              error={errors.password}
            />
            <Field
              label={txt.confirmPassword}
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={form.confirm}
              onChange={set("confirm")}
              error={errors.confirm}
            />
          </>
        )}

        {status.message && (
          <p role="alert" className="rounded-xl border border-amber/50 bg-amber/10 px-4 py-3 text-sm text-ink/80">
            {status.message}
          </p>
        )}

        <button
          type="submit"
          disabled={status.loading}
          className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink font-semibold text-cream transition-colors hover:bg-emerald disabled:opacity-60"
        >
          {status.loading ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <>
              {status.stage === "verify" ? txt.verifyBtn : txt.createBtn}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </>
          )}
        </button>

        {status.stage === "verify" ? (
          <div className="flex items-center justify-between text-sm">
            <button type="button" onClick={resendCode} disabled={status.loading} className="font-semibold text-ink hover:text-emerald disabled:opacity-60">
              {txt.resend}
            </button>
            <button type="button" onClick={() => { setErrors({}); setStatus({ loading: false, message: "", stage: "register" }); }} className="text-ink/55 hover:text-ink">
              {txt.editDetails}
            </button>
          </div>
        ) : (
          <p className="text-center text-sm text-ink/55">
            {txt.haveAccount}{" "}
            <Link to="/login" className="font-semibold text-ink hover:text-emerald">
              {txt.signInBtn}
            </Link>
          </p>
        )}
      </form>
    </AuthShell>
  );
}
