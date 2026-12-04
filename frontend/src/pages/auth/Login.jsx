import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../shared/auth/AuthContext.jsx";
import { Button, ErrorText } from "../../shared/ui/index.jsx";

/* ------------------------------------------------------------------ */
/*  CONFIG — swap in your own image here                               */
/* ------------------------------------------------------------------ */
const SIDE_IMAGE_URL = ""; // e.g. '/images/auth-side.jpg' — leave empty to show the placeholder panel
const SIDE_IMAGE_CAPTION = "Abacco is a modern POS and business management platform for small businesses.";

/* ------------------------------------------------------------------ */
/*  Icons                                                              */
/* ------------------------------------------------------------------ */
const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
    <path
      fill="#FFC107"
      d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.5 6.1 29.5 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.7-.4-3.9z"
    />
    <path
      fill="#FF3D00"
      d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.5 6.1 29.5 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
    />
    <path
      fill="#4CAF50"
      d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
    />
    <path
      fill="#1976D2"
      d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.7-.4-3.9z"
    />
  </svg>
);

const FacebookIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="#1877F2" aria-hidden>
    <path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.09 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.5 0-1.96.93-1.96 1.89v2.26h3.32l-.53 3.49h-2.8V24C19.62 23.1 24 18.1 24 12.07z" />
  </svg>
);

const EyeIcon = ({ off }) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
    {off && <line x1="3" y1="21" x2="21" y2="3" />}
  </svg>
);

/* ------------------------------------------------------------------ */
/*  Right-side image panel — replace SIDE_IMAGE_URL above              */
/* ------------------------------------------------------------------ */
function SidePanel() {
  return (
    <div className="relative hidden h-full w-full lg:block">
      {/* layered offset backdrop shapes */}
      <div
        className="absolute inset-0 translate-x-5 translate-y-5 rounded-tl-[5rem] rounded-br-[5rem] bg-[#4a2440] opacity-90"
        aria-hidden
      />
      <div
        className="absolute inset-0 rounded-tl-[5rem] rounded-br-[5rem] bg-[#2b1c26] shadow-[0_25px_60px_-15px_rgba(0,0,0,.45)]"
        aria-hidden
      />

      {/* image / placeholder */}
      <div className="relative h-full w-full overflow-hidden rounded-tl-[5rem] rounded-br-[5rem]">
        {SIDE_IMAGE_URL ? (
          <img
            src={SIDE_IMAGE_URL}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          /* Placeholder until you add your image */
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#6b4a63] via-[#4a2440] to-[#2b1c26] px-10 text-center">
            <svg
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#c9a8bf"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="M21 15l-5-5L5 21" />
            </svg>
            <p className="text-sm font-medium text-[#e8d7e2]">
              Your image goes here
            </p>
            <p className="max-w-[260px] text-xs leading-relaxed text-[#b995ad]">
              Set{" "}
              <code className="rounded bg-black/20 px-1 py-0.5">
                SIDE_IMAGE_URL
              </code>{" "}
              at the top of Login.jsx — it fills this panel automatically.
            </p>
          </div>
        )}
        {/* soft overlay for caption legibility */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-transparent" />
        <p className="absolute top-8 right-8 left-8 text-right text-[15px] leading-snug font-medium text-white drop-shadow-[0_2px_6px_rgba(0,0,0,.5)]">
          {SIDE_IMAGE_CAPTION}
        </p>
      </div>
    </div>
  );
}

/** Kept as a stable export for Register/SelectBusiness — simple wrapper now. */
export function TiltCard({ children, className = "" }) {
  return <div className={className}>{children}</div>;
}

export function AuthFrame({ title, subtitle, children }) {
  return (
    <div className="min-h-screen bg-[#f3f4f6] p-4 sm:p-6 lg:p-10">
      <div className="mx-auto grid min-h-[calc(100vh-5rem)] w-full max-w-6xl overflow-hidden rounded-[2.5rem] bg-white shadow-[0_20px_60px_-20px_rgba(0,0,0,.15)] lg:grid-cols-2">
        {/* left: form */}
        <div className="flex items-center justify-center px-6 py-12 sm:px-12">
          <div className="w-full max-w-sm">
            {/* logo */}
            <div className="mb-8 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#4a2440] text-lg font-bold text-white">
                A
              </span>
              <span className="text-xl font-bold tracking-tight text-stone-900">
                Abacco
              </span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-stone-900">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 text-sm text-stone-500">{subtitle}</p>
            )}

            <div className="mt-8">{children}</div>
          </div>
        </div>

        {/* right: image */}
        <div className="p-6 sm:p-8">
          <SidePanel />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Shared field bits                                                  */
/* ------------------------------------------------------------------ */
function SocialButtons() {
  return (
    <div className="space-y-3">
      <button
        type="button"
        className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 shadow-[0_1px_2px_rgba(0,0,0,.05)] transition-all hover:border-stone-300 hover:bg-stone-50 hover:shadow-[0_4px_12px_rgba(0,0,0,.08)]"
      >
        <GoogleIcon /> Continue with Google
      </button>
      <button
        type="button"
        className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 shadow-[0_1px_2px_rgba(0,0,0,.05)] transition-all hover:border-stone-300 hover:bg-stone-50 hover:shadow-[0_4px_12px_rgba(0,0,0,.08)]"
      >
        <FacebookIcon /> Continue with Facebook
      </button>
    </div>
  );
}

function Divider() {
  return (
    <div className="my-5 flex items-center gap-3" aria-hidden>
      <span className="h-px flex-1 bg-stone-200" />
      <span className="text-xs font-medium text-stone-400">Or</span>
      <span className="h-px flex-1 bg-stone-200" />
    </div>
  );
}

const fieldWrap =
  "w-full rounded-xl border border-stone-200 bg-white px-3.5 pt-2.5 pb-2 shadow-[0_1px_2px_rgba(0,0,0,.04)] " +
  "transition-all outline-none placeholder:text-stone-400 focus:border-[#4a2440]/50 focus:shadow-[0_0_0_4px_rgba(74,36,64,.10)]";

function FloatingField({ label, right, ...props }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-stone-500">
        {label}
      </span>
      <div className="relative">
        <input {...props} className={fieldWrap + (right ? " pr-11" : "")} />
        {right && (
          <span className="absolute top-1/2 right-3 -translate-y-1/2 text-stone-400">
            {right}
          </span>
        )}
      </div>
    </label>
  );
}

/* ------------------------------------------------------------------ */
/*  Login                                                              */
/* ------------------------------------------------------------------ */
export function Login() {
  const { login, verifyMfa } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "", code: "" });
  const [mfaToken, setMfaToken] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mfaToken) {
        await verifyMfa(mfaToken, form.code);
        navigate("/dashboard");
        return;
      }
      const r = await login(form.email, form.password);
      if (r.mfaToken) setMfaToken(r.mfaToken);
      else navigate("/dashboard");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame
      title={mfaToken ? "Two-step verification" : "Welcome Back"}
      subtitle={
        mfaToken
          ? "Enter your verification code to continue"
          : "Let's login to access your business"
      }
    >
      {!mfaToken && <SocialButtons />}
      {!mfaToken && <Divider />}

      <form onSubmit={submit} className="space-y-4">
        {!mfaToken ? (
          <>
            <FloatingField
              label="Email"
              type="email"
              autoComplete="username"
              required
              placeholder="rownok@gmail.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <FloatingField
              label="Password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              placeholder="••••••••"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              right={
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="cursor-pointer transition-colors hover:text-stone-600"
                  onClick={() => setShowPassword((s) => !s)}
                >
                  <EyeIcon off={showPassword} />
                </button>
              }
            />
            <div className="flex items-center justify-between pt-1">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-stone-600 select-none">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="h-4 w-4 rounded border-stone-300 accent-[#4a2440]"
                />
                Remember me
              </label>
              <Link
                to="/forgot-password"
                className="text-sm font-medium text-stone-700 underline-offset-2 transition-colors hover:text-[#4a2440] hover:underline"
              >
                Forgot Password?
              </Link>
            </div>
          </>
        ) : (
          <FloatingField
            label="6-digit code or backup code"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            placeholder="••••••"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
          />
        )}

        <ErrorText error={error} />

        <Button
          type="submit"
          loading={busy}
          className="w-full rounded-xl border border-black/10 bg-[#4a2440] py-2.5 text-sm font-semibold text-white shadow-[0_6px_16px_-6px_rgba(74,36,64,.5)] transition-all hover:bg-[#3a1b32] hover:shadow-[0_10px_22px_-6px_rgba(74,36,64,.55)] active:translate-y-px"
        >
          {mfaToken ? "Verify" : "Login"}
        </Button>
      </form>

      {!mfaToken ? (
        <p className="mt-6 text-center text-sm text-stone-500">
          Don't have an account?{" "}
          <Link
            to="/register"
            className="font-semibold text-stone-800 underline-offset-2 transition-colors hover:text-[#4a2440] hover:underline"
          >
            Sign Up
          </Link>
        </p>
      ) : (
        <p className="mt-6 text-center text-sm">
          <button
            type="button"
            className="text-sm text-stone-500 underline-offset-2 transition-colors hover:text-[#4a2440] hover:underline"
            onClick={() => {
              setMfaToken(null);
              setForm({ ...form, code: "" });
            }}
          >
            ← Back to sign in
          </button>
        </p>
      )}
    </AuthFrame>
  );
}
