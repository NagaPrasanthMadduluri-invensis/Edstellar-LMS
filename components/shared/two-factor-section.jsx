"use client";

import { useEffect, useState } from "react";
import { Check, ChevronRight, Copy, Download, Mail, ShieldCheck, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  disableMfa,
  emailMfaCode,
  enableMfa,
  fetchMfaStatus,
  setupMfa,
} from "@/services/api/auth";

/**
 * Two-step sign-in, for every role (2026-11-18): MANDATORY for admin
 * accounts, optional for everyone else. Each person chooses the method: an
 * authenticator app, or a code emailed at each sign-in (0069). Recovery codes
 * work with either.
 *
 * Used in two places with one flow so they cannot drift: the My Profile
 * dialog, and the /mfa-setup page an admin is held at until it is on. The
 * API says whether it is `required`; the panel only hides "Turn off" on that,
 * and the API refuses the disable regardless. `onComplete` runs once the
 * recovery codes are saved, which is how the setup page moves on.
 *
 * Switching method runs the new method's setup while the current one stays
 * active; the API swaps them only when the new code is confirmed.
 */
/** What each method is, for the option cards on the setup page. */
const METHOD_INFO = {
  totp: {
    icon: Smartphone,
    badge: true,
  },
  email: {
    icon: Mail,
    badge: false,
  },
};

const PAGE_STEPS = ["choose", "confirm", "save"];

/** "1 Choose a method > 2 Confirm the code > 3 Save recovery codes". */
function SetupSteps({ current }) {
  const t = useTranslations("account.twoFactor");
  return (
    <Box as="ol" className="mb-5 flex flex-wrap items-center gap-x-2 gap-y-1.5" aria-label={t("setupProgress")}>
      {PAGE_STEPS.map((key, i) => {
        const label = t(`steps.${key}`);
        const done = i < current;
        const active = i === current;
        return (
          <Box as="li" key={label} className="flex items-center gap-2" aria-current={active ? "step" : undefined}>
            <Text
              as="span"
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold",
                done ? "bg-success text-white" : active ? "bg-accent-blue text-white" : "bg-surface-3 text-text-3",
              )}
            >
              {done ? <Check className="size-3" /> : i + 1}
            </Text>
            <Text as="span" className={cn("text-[12px]", active ? "font-semibold text-ink" : "text-text-3")}>
              {label}
            </Text>
            {i < PAGE_STEPS.length - 1 && <ChevronRight className="size-3.5 text-line-strong rtl:-scale-x-100" />}
          </Box>
        );
      })}
    </Box>
  );
}
/**
 * `variant`: "panel" (My Profile, compact) or "page" (the mandatory setup
 * screen: a step indicator and the methods as option cards, with the page
 * supplying the heading).
 */
export function TwoFactorSection({ onComplete, variant = "panel" } = {}) {
  const t = useTranslations("account.twoFactor");
  const methodLabel = (m) => t(`method.${m}`);
  const isPage = variant === "page";
  const [status, setStatus] = useState(null);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState("idle"); // idle | setup | codes | disable
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let alive = true;
    fetchMfaStatus()
      .then((d) => alive && setStatus(d))
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, []);

  // Secondary panel: a failed fetch renders nothing, like EmailPreferences.
  // On the mandatory setup page there is nowhere else to go, so say so.
  if (failed) {
    return onComplete ? (
      <Box className="px-5 py-4">
        <Text as="p" className="text-sm text-danger">
          {t("loadFailed")}
        </Text>
      </Box>
    ) : null;
  }

  if (!status) {
    return (
      <Box className={isPage ? "px-6 py-5" : "border-t border-line px-5 py-4"}>
        <Skeleton className="h-3 w-40" />
        <Skeleton className="mt-3 h-8 w-full" />
      </Box>
    );
  }

  const reset = () => {
    setStep("idle");
    setSetup(null);
    setCode("");
    setError(null);
    setNotice(null);
  };

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const start = (method) =>
    run(async () => {
      setSetup(await setupMfa({ method }));
      setCode("");
      setStep("setup");
    });

  const resendSetup = () =>
    run(async () => {
      setSetup(await setupMfa({ method: "email" }));
      setNotice(t("newCodeSent"));
    });

  const sendDisableCode = () =>
    run(async () => {
      const d = await emailMfaCode();
      setNotice(t("emailedCodeTo", { address: d.sent_to }));
    });

  const enable = () =>
    run(async () => {
      const d = await enableMfa({ code: code.trim() });
      setCodes(d.recoveryCodes ?? []);
      setStatus((prev) => ({ ...prev, enrolled: true, enabled: true, method: d.method, pending_method: null }));
      setCode("");
      setSetup(null);
      setStep("codes");
    });

  const disable = () =>
    run(async () => {
      await disableMfa({ code: code.trim() });
      setStatus((prev) => ({ ...prev, enrolled: false, enabled: false, method: null }));
      reset();
    });

  const copyCodes = () => navigator.clipboard?.writeText(codes.join("\n"));

  const downloadCodes = () => {
    const url = URL.createObjectURL(
      new Blob([codes.join("\n") + "\n"], { type: "text/plain" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const enabled = status.enabled;
  // Admins cannot turn it off (mandatory since 2026-11-18); the API refuses too.
  const required = status.required === true;
  const available = status.methods_available ?? { totp: true, email: false };
  const methods = ["totp", "email"].filter((m) => available[m]);
  const other = methods.find((m) => m !== status.method);

  const methodButtons = isPage ? (
    <Box className="grid gap-3 sm:grid-cols-2" role="group" aria-label={t("chooseHow")}>
      {methods.map((m) => {
        const info = METHOD_INFO[m];
        const Icon = info.icon;
        return (
          <button
            key={m}
            type="button"
            onClick={() => start(m)}
            disabled={busy}
            className="group flex cursor-pointer flex-col gap-2 rounded-lg border border-line bg-surface p-4 text-start transition-colors hover:border-accent-blue hover:bg-accent-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Box className="flex items-center justify-between gap-2">
              <Text as="span" className="tile-accent flex size-9 items-center justify-center rounded-md">
                <Icon className="size-[18px]" />
              </Text>
              {info.badge && (
                <Text as="span" className="chip chip-progress text-[10px]">{t("recommended")}</Text>
              )}
            </Box>
            <Text as="span" className="text-[14px] font-semibold text-ink">{methodLabel(m)}</Text>
            <Text as="span" className="text-[12px] leading-relaxed text-text-2">{t(`methodDetail.${m}`)}</Text>
            <Text as="span" className="mt-auto inline-flex items-center gap-1 text-[12px] font-semibold text-accent-blue">
              {t("setUp")} <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100" />
            </Text>
          </button>
        );
      })}
    </Box>
  ) : (
    <Box className="flex flex-wrap gap-2">
      {methods.map((m) => (
        <Button
          key={m}
          size="sm"
          variant="outline"
          onClick={() => start(m)}
          disabled={busy}
          className="gap-1.5"
        >
          {m === "totp" ? <Smartphone className="size-3.5" /> : <Mail className="size-3.5" />}
          {methodLabel(m)}
        </Button>
      ))}
    </Box>
  );

  return (
    <Box className={isPage ? "px-6 py-5" : "border-t border-line px-5 py-4"}>
      {isPage ? (
        <SetupSteps current={step === "codes" ? 2 : step === "setup" ? 1 : 0} />
      ) : (
        <Text as="p" className="mb-1 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-text-3">
          {t("title")}
        </Text>
      )}

      {status.configured === false ? (
        <Text as="p" className="text-[11.5px] leading-relaxed text-text-3">
          {t("unavailable")}
        </Text>
      ) : step === "codes" ? (
        <Box className="space-y-2.5">
          <Box className="border border-warning/30 bg-warning/10 px-3 py-2">
            <Text as="p" className="text-[12.5px] font-semibold text-ink">
              {t("saveCodesTitle")}
            </Text>
            <Text as="p" className="text-[11.5px] leading-relaxed text-text-2">
              {t("saveCodesHelp")}
            </Text>
          </Box>
          <Box className="grid grid-cols-2 gap-px border border-line bg-line">
            {codes.map((c) => (
              <Text key={c} as="p" className="bg-surface px-3 py-1.5 font-mono text-[12.5px] text-ink">
                {c}
              </Text>
            ))}
          </Box>
          <Box className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={copyCodes} className="gap-1.5">
              <Copy className="size-3.5" />{t("copy")}
            </Button>
            <Button variant="outline" size="sm" onClick={downloadCodes} className="gap-1.5">
              <Download className="size-3.5" />{t("download")}
            </Button>
            <Button
              size="sm"
              onClick={() => { setCodes([]); reset(); onComplete?.(); }}
              className="rounded-none bg-navy text-accent-soft hover:bg-accent-blue hover:text-white"
            >
              {t("savedThem")}
            </Button>
          </Box>
        </Box>
      ) : step === "setup" && setup ? (
        <Box className="space-y-3">
          {setup.method === "email" ? (
            <Box className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Text as="p" className="text-[11.5px] leading-relaxed text-text-3">
                {t("emailSetupHelp", { address: setup.sentTo })}
              </Text>
              <Button variant="link" size="sm" onClick={resendSetup} disabled={busy} className="h-auto p-0 text-[11.5px]">
                {t("sendAgain")}
              </Button>
            </Box>
          ) : (
          <>
          <Text as="p" className="text-[11.5px] leading-relaxed text-text-3">
            {t("scanHelp")}
          </Text>
          <Box className="flex flex-wrap items-center gap-4">
            {/* A data: URL generated by the API, which next/image cannot
                optimise; a plain img is the correct element here. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qrDataUrl} alt={t("qrAlt")} className="size-36 border border-line bg-white" />
            <Box className="min-w-0">
              <Text as="p" className="text-[11px] text-text-3">{t("manualKey")}</Text>
              <Text as="p" className="mt-0.5 break-all font-mono text-[12.5px] text-ink">
                {setup.secret}
              </Text>
            </Box>
          </Box>
          </>
          )}
          <Box className="max-w-[200px] space-y-1.5">
            <Label htmlFor="mfa-enable-code">{t("sixDigitCode")}</Label>
            <Input
              id="mfa-enable-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Box>
          <Box className="flex gap-2">
            <Button variant="outline" size="sm" onClick={reset} disabled={busy}>{t("cancel")}</Button>
            <Button
              size="sm"
              onClick={enable}
              disabled={busy || code.trim().length < 6}
              className="rounded-none bg-navy text-accent-soft hover:bg-accent-blue hover:text-white"
            >
              {busy ? t("confirming") : status.enabled ? t("switch") : t("enable")}
            </Button>
          </Box>
        </Box>
      ) : step === "disable" ? (
        <Box className="space-y-3">
          <Text as="p" className="text-[11.5px] leading-relaxed text-text-3">
            {status.method === "email"
              ? t("disableHelpEmail")
              : t("disableHelpApp")}
          </Text>
          {status.method === "email" && (
            <Button variant="outline" size="sm" onClick={sendDisableCode} disabled={busy} className="gap-1.5">
              <Mail className="size-3.5" />{t("emailMeCode")}
            </Button>
          )}
          <Box className="max-w-[200px] space-y-1.5">
            <Label htmlFor="mfa-disable-code">{t("code")}</Label>
            <Input
              id="mfa-disable-code"
              autoComplete="one-time-code"
              maxLength={16}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Box>
          <Box className="flex gap-2">
            <Button variant="outline" size="sm" onClick={reset} disabled={busy}>{t("cancel")}</Button>
            <Button
              size="sm"
              variant="outline"
              onClick={disable}
              disabled={busy || !code.trim()}
              className="text-danger hover:text-danger"
            >
              {busy ? t("disabling") : t("turnOff")}
            </Button>
          </Box>
        </Box>
      ) : enabled ? (
        <Box className="flex flex-wrap items-center justify-between gap-2">
          <Box>
            <Text as="p" className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
              <ShieldCheck className="size-4 text-success" />
              {t("on", { method: methodLabel(status.method ?? "totp") })}
            </Text>
            {required && (
              <Text as="p" className="mt-0.5 text-[11px] text-text-3">{t("requiredAdmin")}</Text>
            )}
          </Box>
          <Box className="flex flex-wrap gap-2">
            {other && (
              <Button variant="outline" size="sm" onClick={() => start(other)} disabled={busy}>
                {t(`switchTo.${other}`)}
              </Button>
            )}
            {!required && (
              <Button variant="outline" size="sm" onClick={() => setStep("disable")}>
                {t("turnOff")}
              </Button>
            )}
          </Box>
        </Box>
      ) : (
        <Box className="space-y-2.5">
          {/* The setup page states the requirement in its own heading. */}
          {!isPage && (
            <Text as="p" className="text-[11.5px] leading-relaxed text-text-3">
              {required
                ? t("introRequired")
                : t("introOptional")}
            </Text>
          )}
          {methodButtons}
        </Box>
      )}

      {notice && !error && (
        <Text as="p" className="mt-2 text-[11.5px] text-success">{notice}</Text>
      )}
      {error && (
        <Box className="mt-2 border border-danger/30 bg-danger/10 px-3 py-2">
          <Text as="p" className="text-[12.5px] text-danger">{error}</Text>
        </Box>
      )}
    </Box>
  );
}

