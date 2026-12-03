"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import Image from "next/image";
import { Eye, EyeOff } from "lucide-react";
import { PRODUCT_BY, PRODUCT_NAME } from "@/lib/brand";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { useAuth } from "@/hooks/use-auth";
import { AuthProvider } from "@/providers/auth-provider";
import { resendMfaCode } from "@/services/api/auth";
import { useTranslations } from "next-intl";
import { LanguagePicker } from "@/components/shared/language-picker";

/**
 * Why the user is looking at this form.
 *
 * `?session=expired` is set by every server-side redirect here when a cookie
 * was present but the API would not resolve it (see `middleware.js`). Saying
 * so matters: they did not click "sign out", they were bounced, and with no
 * reason given the form looks like it simply lost their password.
 *
 * Its own component, wrapped in Suspense by the caller, because
 * `useSearchParams()` opts a route out of static prerendering unless it sits
 * behind a boundary — and `/login` is SSG (TASTE §2.2). Reading the param
 * inside `LoginForm` failed the production build outright:
 * "useSearchParams() should be wrapped in a suspense boundary at page /login".
 */
function SessionExpiredNotice() {
  const params = useSearchParams();
  const t = useTranslations("auth.login");

  // Two different faults, and they must not wear the same message. Telling
  // someone their session ended when the server simply could not reach the
  // API points every subsequent minute of debugging at the wrong layer.
  if (params.get("error") === "unavailable") {
    return (
      <Box className="mb-4 rounded-lg border border-error/30 bg-error/10 px-3 py-2.5">
        <Text as="p" className="text-xs font-medium text-error">
          {t("unavailable")}
        </Text>
      </Box>
    );
  }

  if (params.get("session") === "expired") {
    return (
      <Box className="mb-4 rounded-lg border border-navy/20 bg-paper-cream px-3 py-2.5">
        <Text as="p" className="text-xs text-ink">
          {t("expired")}
        </Text>
      </Box>
    );
  }

  return null;
}

function LoginForm() {
  const t = useTranslations("auth.login");
  const { login, completeMfa } = useAuth();
  // Set when the password was right but this admin has a second factor. The
  // token is held here, never in storage, and the step renders inline.
  const [mfaToken, setMfaToken] = useState(null);
  // "totp" (authenticator app) or "email" (a code just emailed), and where it went.
  const [mfaMethod, setMfaMethod] = useState("totp");
  const [sentTo, setSentTo] = useState(null);
  const [resendState, setResendState] = useState(""); // "", "sending", "sent"
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    setLoading(true);

    try {
      if (mfaToken) {
        await completeMfa(mfaToken, code.trim());
      } else {
        const result = await login({ email, password });
        if (result?.mfaRequired) {
          setMfaToken(result.mfaToken);
          setMfaMethod(result.mfaMethod ?? "totp");
          setSentTo(result.sentTo ?? null);
          if (result.sendError) setError(result.sendError);
          setPassword("");
        }
      }
    } catch (err) {
      if (err.errors) {
        setFieldErrors(err.errors);
      }
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setError("");
    setResendState("sending");
    try {
      const d = await resendMfaCode({ mfa_token: mfaToken });
      setSentTo(d.sent_to ?? sentTo);
      setResendState("sent");
    } catch (err) {
      setError(err.message);
      setResendState("");
    }
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        {/* The maker's mark first (audit SI1): a text-only wordmark on a
            blur read as a template. Edstellar's logo for now. */}
        <Image
          src="/brand/edstellar-logo.svg"
          alt="Edstellar"
          width={139}
          height={50}
          priority
          className="mx-auto mb-2 h-10 w-auto"
        />
        <CardTitle>
          <Text as="h1" className="text-2xl leading-none">{PRODUCT_NAME}</Text>
          <Text
            as="p"
            className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.2em] text-text-3"
          >
            {PRODUCT_BY}
          </Text>
        </CardTitle>
        <Text as="p" className="text-muted-foreground text-sm">
          {mfaToken ? t("mfaSubtitle") : t("subtitle")}
        </Text>
      </CardHeader>
      <CardContent>
        <Suspense fallback={null}>
          <SessionExpiredNotice />
        </Suspense>
        <form onSubmit={handleSubmit} className="space-y-4">
          {mfaToken ? (
            <Box className="space-y-2">
              <Label htmlFor="mfa-code">
                {useRecovery ? t("recoveryCode") : t("sixDigitCode")}
              </Label>
              <Input
                id="mfa-code"
                inputMode={useRecovery ? "text" : "numeric"}
                autoComplete="one-time-code"
                autoFocus
                maxLength={useRecovery ? 16 : 6}
                placeholder={useRecovery ? "ab12c-d3e4f" : "123456"}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
              <Text as="p" className="text-xs text-muted-foreground">
                {useRecovery
                  ? t("recoveryHelp")
                  : mfaMethod === "email"
                    ? t("emailHelp", { address: sentTo ?? t("yourAddress") })
                    : t("appHelp")}
              </Text>
              {mfaMethod === "email" && !useRecovery && (
                <button
                  type="button"
                  onClick={resend}
                  disabled={resendState === "sending"}
                  className="text-[11.5px] text-accent-blue hover:underline disabled:opacity-60"
                >
                  {resendState === "sending" ? t("sending") : resendState === "sent" ? t("sentAgain") : t("sendNew")}
                </button>
              )}
              <Box className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setUseRecovery((v) => !v);
                    setCode("");
                    setError("");
                  }}
                  className="text-[11.5px] text-accent-blue hover:underline"
                >
                  {useRecovery ? (mfaMethod === "email" ? t("useEmailed") : t("useApp")) : t("useRecovery")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMfaToken(null);
                    setSentTo(null);
                    setResendState("");
                    setCode("");
                    setUseRecovery(false);
                    setError("");
                  }}
                  className="text-[11.5px] text-text-2 hover:underline"
                >
                  {t("back")}
                </button>
              </Box>
            </Box>
          ) : (
            <>
          <Box className="space-y-2">
            <Label htmlFor="email">{t("email")}</Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              placeholder={t("emailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            {fieldErrors.email && (
              <Text as="p" className="text-xs text-error">{fieldErrors.email[0]}</Text>
            )}
          </Box>
          <Box className="space-y-2">
            <Box className="flex items-baseline justify-between">
              <Label htmlFor="password">{t("password")}</Label>
              {/* The way out of the one dead end this form has. Before it
                  existed the only recovery was asking an admin to set a
                  password and read it out. */}
              <Link
                href="/forgot-password"
                className="text-[11.5px] text-accent-blue hover:underline"
              >
                {t("forgot")}
              </Link>
            </Box>
            {/* A show-password toggle and the autocomplete hint password
                managers look for (audit SI1). */}
            <Box className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder={t("passwordPlaceholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pe-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? t("hidePassword") : t("showPassword")}
                aria-pressed={showPassword}
                className="absolute inset-y-0 end-0 flex w-10 cursor-pointer items-center justify-center rounded-e-md text-text-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent-blue"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </Box>
            {fieldErrors.password && (
              <Text as="p" className="text-xs text-error">{fieldErrors.password[0]}</Text>
            )}
          </Box>

            </>
          )}

          {error && !Object.keys(fieldErrors).length && (
            <Text as="p" className="text-sm text-error">{error}</Text>
          )}

          <Button
            type="submit"
            className="w-full bg-navy hover:bg-navy-soft text-paper"
            disabled={loading}
          >
            {loading ? (mfaToken ? t("verifying") : t("submitting")) : mfaToken ? t("verify") : t("submit")}
          </Button>

          {/* Self-registration was retired with multi-tenancy: a public signup
              form cannot know which organization a learner belongs to, and any
              default would place strangers inside a real customer's tenant.
              Accounts are created by an organization's admin. */}
          <Text as="p" className="text-sm text-center text-muted-foreground">
            {t("noAccount")}
          </Text>
        </form>
        {/* Before sign-in only the browser knows the language; this sets it
            (cookie), and the account's own choice takes over once signed in. */}
        <Box className="mt-5 flex justify-center">
          <LanguagePicker id="login-language" />
        </Box>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <AuthProvider>
      <LoginForm />
    </AuthProvider>
  );
}
