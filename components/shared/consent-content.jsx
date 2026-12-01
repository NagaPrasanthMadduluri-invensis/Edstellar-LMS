"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { PRODUCT_BY, PRODUCT_NAME } from "@/lib/brand";
import { CURRENT_PRIVACY_VERSION, PRIVACY_POLICY_URL } from "@/lib/consent";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import {
  getEmailPreferences,
  recordConsent,
  updateEmailPreferences,
} from "@/services/api/auth";
import { fetchMyProfile, updateMyProfile } from "@/services/api/profile-api";

/**
 * Privacy notice and choices (0057, rewritten with 0065).
 *
 * This is an ACKNOWLEDGEMENT, not a request for consent to the core training.
 * The employer runs workplace learning on its own lawful basis (employment
 * purposes / legitimate use / legitimate interests), so making the person
 * "agree" to it would be bundled consent that is not freely given, and a
 * withdrawal would stop their training. What the person genuinely chooses is
 * shown as separate switches, saved through their own routes (which write the
 * consent log themselves), and snapshotted beside the acknowledgement.
 *
 * The wording mirrors `/privacy` section by section. Change both, and raise
 * CURRENT_PRIVACY_VERSION (server and client) only after legal sign-off, which
 * re-shows this screen to everyone.
 */
export function ConsentContent() {
  const t = useTranslations("auth.consent");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState(null);
  const [emailPrefs, setEmailPrefs] = useState(null);
  const [leaderboardVisible, setLeaderboardVisible] = useState(true);
  const [recognitionEmails, setRecognitionEmails] = useState(true);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([fetchMyProfile(), getEmailPreferences()]).then(
      ([p, e]) => {
        if (!alive) return;
        const prof = p.status === "fulfilled" ? p.value?.profile ?? null : null;
        const prefs =
          e.status === "fulfilled" ? e.value?.preferences ?? null : null;
        setProfile(prof);
        setEmailPrefs(prefs);
        if (prof) setLeaderboardVisible(!prof.leaderboard_hidden);
        if (prefs) {
          setRecognitionEmails(
            !prefs.all_off && !(prefs.groups_off ?? []).includes("recognition"),
          );
        }
        setLoading(false);
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  const orgName = profile?.organization_name || t("yourOrganization");
  const isLearner = profile?.role === "learner";
  // With every email off, a recognition switch would be a control that does
  // nothing; the person changes the master switch in My Profile instead.
  const showEmailChoice = isLearner && emailPrefs && !emailPrefs.all_off;

  const acknowledge = async () => {
    setError("");
    setSaving(true);
    try {
      const choices = {};
      if (isLearner && profile) {
        if (leaderboardVisible === !!profile.leaderboard_hidden) {
          await updateMyProfile({
            data: { leaderboard_hidden: !leaderboardVisible },
          });
        }
        choices.leaderboard_visible = leaderboardVisible;
      }
      if (showEmailChoice) {
        const off = new Set(emailPrefs.groups_off ?? []);
        const wasOn = !off.has("recognition");
        if (wasOn !== recognitionEmails) {
          if (recognitionEmails) off.delete("recognition");
          else off.add("recognition");
          await updateEmailPreferences({ groupsOff: [...off] });
        }
        choices.recognition_emails = recognitionEmails;
      }
      await recordConsent(choices);
      window.location.assign("/");
    } catch (err) {
      setError(err.message || t("saveFailed"));
      setSaving(false);
    }
  };

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader className="text-center">
        <CardTitle>
          <Text as="h1" className="text-2xl leading-none">{PRODUCT_NAME}</Text>
          <Text
            as="p"
            className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.2em] text-text-3"
          >
            {PRODUCT_BY}
          </Text>
        </CardTitle>
        <Text as="p" className="text-sm text-muted-foreground">
          {t("subtitle")}
        </Text>
      </CardHeader>
      <CardContent className="space-y-4">
        <Box className="max-h-[46vh] space-y-3 overflow-y-auto border border-line bg-surface-2 px-4 py-3">
          <Block title={t("responsible.title")}>
            {t("responsible.body", {
              org: loading ? capitalise(t("yourOrganization")) : capitalise(orgName),
              product: PRODUCT_NAME,
            })}
          </Block>
          <Block title={t("held.title")}>{t("held.body")}</Block>
          <Block title={t("why.title")}>{t("why.body")}</Block>
          <Block title={t("who.title")}>{t("who.body")}</Block>
          <Block title={t("where.title")}>{t("where.body")}</Block>
          <Block title={t("howLong.title")}>{t("howLong.body")}</Block>
          <Block title={t("rights.title")}>{t("rights.body")}</Block>
          <Text as="p" className="text-[13px] leading-relaxed text-text-2">
            <Link
              href={PRIVACY_POLICY_URL}
              target="_blank"
              className="font-medium text-accent-blue underline-offset-2 hover:underline"
            >
              {t("readPolicy")}
            </Link>
          </Text>
        </Box>

        {isLearner && (
          <Box className="space-y-2">
            <Text as="p" className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-text-3">
              {t("choices")}
            </Text>
            <Choice
              checked={leaderboardVisible}
              disabled={saving}
              onChange={setLeaderboardVisible}
              title={t("leaderboardTitle")}
              body={t("leaderboardBody")}
            />
            {showEmailChoice && (
              <Choice
                checked={recognitionEmails}
                disabled={saving}
                onChange={setRecognitionEmails}
                title={t("recognitionTitle")}
                body={t("recognitionBody")}
              />
            )}
          </Box>
        )}

        {error && <Text as="p" className="text-sm text-error">{error}</Text>}

        <Button
          onClick={acknowledge}
          disabled={saving || loading}
          className="w-full bg-navy hover:bg-navy-soft text-paper"
        >
          {saving ? t("saving") : t("continue")}
        </Button>
        <Text as="p" className="text-center text-[11px] text-text-3">
          {t("versionNote", { version: CURRENT_PRIVACY_VERSION })}
        </Text>
      </CardContent>
    </Card>
  );
}

function Block({ title, children }) {
  return (
    <Box className="space-y-1">
      <Text as="p" className="text-[13px] font-semibold text-ink">{title}</Text>
      <Text as="p" className="text-[13px] leading-relaxed text-text-2">
        {children}
      </Text>
    </Box>
  );
}

function Choice({ checked, disabled, onChange, title, body }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 border border-line bg-surface-2 px-3 py-2.5">
      <input
        type="checkbox"
        className="mt-0.5 size-3.5 cursor-pointer accent-[#3B6FD4]"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <Box className="min-w-0">
        <Text as="span" className="text-[12.5px] font-semibold text-ink">
          {title}
        </Text>
        <Text as="p" className="text-[11px] leading-relaxed text-text-3">
          {body}
        </Text>
      </Box>
    </label>
  );
}

function capitalise(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
