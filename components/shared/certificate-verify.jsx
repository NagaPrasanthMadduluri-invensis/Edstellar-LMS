"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  BadgeCheck,
  ShieldCheck,
  ShieldX,
  ShieldAlert,
  Calendar,
  Clock,
  Building2,
  GraduationCap,
  Route,
  Users,
} from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { apiClient } from "@/lib/api-client";
import { PRODUCT_NAME, PRODUCT_BY } from "@/lib/brand";

/* Postgres timestamps (and bare dates) need the offset repaired before Date. */
function toDate(value) {
  if (!value) return null;
  const d = new Date(String(value).trim().replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"));
  return Number.isNaN(d.getTime()) ? null : d;
}
function longDate(value, locale) {
  const d = toDate(value);
  return d ? d.toLocaleDateString(locale === "en" ? "en-GB" : locale, { day: "numeric", month: "long", year: "numeric" }) : "—";
}
function duration(minutes, t) {
  if (minutes === null || minutes === undefined) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return t("duration.hm", { h, m });
  if (h) return t("duration.h", { h });
  return t("duration.min", { m });
}

const KIND_META = {
  course: { icon: GraduationCap },
  path: { icon: Route },
  session: { icon: Users },
};

function DetailRow({ icon: Icon, label, value }) {
  if (!value) return null;
  return (
    <Box className="flex items-start gap-3 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-text-3" />
      <Box className="min-w-0">
        <Text as="p" className="text-[11px] font-medium uppercase tracking-wide text-text-3">
          {label}
        </Text>
        <Text as="p" className="break-words text-sm font-semibold text-ink">{value}</Text>
      </Box>
    </Box>
  );
}

export function CertificateVerify({ code }) {
  const t = useTranslations("progress.verify");
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    apiClient(`/api/certificates/verify/${encodeURIComponent(code)}`)
      .then((d) => live && setData(d))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [code]);

  return (
    <Box className="mx-auto w-full max-w-xl">
      {/* Masthead */}
      <Box className="mb-6 text-center">
        <Text as="p" className="text-2xl font-bold leading-none text-ink">{PRODUCT_NAME}</Text>
        <Text as="p" className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.2em] text-text-3">
          {PRODUCT_BY}
        </Text>
        <Text as="p" className="mt-4 text-sm font-semibold text-ink">{t("heading")}</Text>
      </Box>

      {failed ? (
        <Card className="p-6 text-center">
          <Text as="p" className="text-sm text-danger">
            {t("failed")}
          </Text>
        </Card>
      ) : data === null ? (
        <Card className="space-y-4 p-6">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-24 w-full" />
        </Card>
      ) : (
        <Result code={code} data={data} />
      )}

      <Text as="p" className="mt-6 text-center text-[11px] text-text-3">
        {t("footer", { product: PRODUCT_NAME })}
      </Text>
    </Box>
  );
}

function Result({ code, data }) {
  const t = useTranslations("progress.verify");
  const tp = useTranslations("progress.print");
  const locale = useLocale();
  const kindKey = KIND_META[data.kind] ? data.kind : "course";
  const kind = KIND_META[kindKey];

  // Three states: not found, revoked, valid — each with its own banner.
  let banner;
  if (!data.found) {
    banner = {
      tone: "bg-surface-2 text-text-2",
      icon: ShieldX,
      title: t("notFoundTitle"),
      sub: t("notFoundSub", { code }),
    };
  } else if (data.isRevoked) {
    banner = {
      tone: "bg-danger/10 text-danger",
      icon: ShieldAlert,
      title: t("revokedTitle"),
      sub: t("revokedSub"),
    };
  } else {
    banner = {
      tone: "bg-success/10 text-success",
      icon: ShieldCheck,
      title: t("verifiedTitle"),
      sub: t("verifiedSub", { product: PRODUCT_NAME }),
    };
  }

  const Banner = banner.icon;

  return (
    <Card className="overflow-hidden p-0">
      <Box className={`flex items-center gap-3 px-6 py-5 ${banner.tone}`}>
        <Banner className="h-7 w-7 shrink-0" />
        <Box className="min-w-0">
          <Text as="p" className="text-sm font-bold leading-tight">{banner.title}</Text>
          <Text as="p" className="mt-0.5 text-xs opacity-90">{banner.sub}</Text>
        </Box>
      </Box>

      {data.found && (
        <Box className="px-6 py-5">
          <Box className="flex items-center gap-2">
            <kind.icon className="h-4 w-4 text-accent-blue" />
            <Text as="p" className="text-[11px] font-semibold uppercase tracking-wide text-accent-blue">
              {tp(`label.${kindKey}`)}
            </Text>
          </Box>
          <Text as="h1" className="mt-1 text-xl font-bold leading-snug text-ink">
            {data.title || "—"}
          </Text>

          <Box className="mt-3 divide-y divide-line border-t border-line">
            <DetailRow icon={BadgeCheck} label={t("awardedTo")} value={data.learnerName} />
            <DetailRow icon={Building2} label={t("issuedBy")} value={data.organizationName} />
            <DetailRow icon={Calendar} label={t("issuedOn")} value={longDate(data.issuedAt, locale)} />
            <DetailRow icon={Clock} label={t("durationLabel")} value={duration(data.durationMinutes, tp)} />
            {data.kind === "course" && <DetailRow icon={GraduationCap} label={t("category")} value={data.category} />}
            {data.kind === "path" && <DetailRow icon={Route} label={t("path")} value={data.pathTag} />}
            {data.kind === "session" && (
              <>
                <DetailRow icon={Users} label={t("format")} value={data.session?.format} />
                <DetailRow
                  icon={Calendar}
                  label={data.session?.dates_text && (data.session?.dates?.length ?? 2) > 1 ? t("sessionDates") : t("sessionDate")}
                  value={data.session?.dates_text || longDate(data.session?.date, locale)}
                />
                <DetailRow icon={BadgeCheck} label={t("trainer")} value={data.session?.trainer} />
              </>
            )}
          </Box>

          <Box className="mt-4 rounded-lg bg-surface-2 px-3 py-2">
            <Text as="p" className="text-[11px] uppercase tracking-wide text-text-3">{t("certificateId")}</Text>
            <Text as="p" className="font-mono text-sm font-semibold tracking-wider text-ink">
              {data.certificateCode}
            </Text>
          </Box>
        </Box>
      )}
    </Card>
  );
}
