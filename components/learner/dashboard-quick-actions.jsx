"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { LibraryBig, Calendar, MessageCircle, ClipboardList, Award } from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { useUnreadMessages } from "@/hooks/use-unread-messages";

/**
 * Home quick actions: the places a learner reaches for most, one tap away.
 * Pure navigation; every destination is a real page.
 *
 * They live in the narrow right-hand column as a compact list (36px rows,
 * still above the 24px minimum target of WCAG 2.2 2.5.8), so they no longer
 * take a full-width row of the page. Messages carries the SAME unread count
 * the sidebar badge shows (`useUnreadMessages`), which is why the old "Unread
 * messages" tile could go.
 */
const ACTIONS = [
  { key: "browse", href: "/catalogue", icon: LibraryBig },
  { key: "sessions", href: "/my-sessions", icon: Calendar },
  { key: "messages", href: "/messages", icon: MessageCircle, badge: true },
  { key: "feedback", href: "/surveys", icon: ClipboardList },
  { key: "certificates", href: "/certifications", icon: Award },
];

export function DashboardQuickActions({ variant = "rail" }) {
  const t = useTranslations("dashboard.quickActions");
  const unread = useUnreadMessages();

  // On a phone the right-hand column stacks below everything, so the actions
  // ride near the top instead, as chips that WRAP (audit MO1: a scrolling row
  // ran off the screen with no sign there was more). 44px tall to tap.
  if (variant === "chips") {
    return (
      <Box as="nav" aria-label={t("title")}>
        <Box as="ul" className="flex flex-wrap gap-2">
          {ACTIONS.map((a) => (
            <Box as="li" key={a.href}>
              <Link
                href={a.href}
                className="flex min-h-11 items-center gap-2 rounded-full bg-white/70 px-3.5 py-2 text-xs font-semibold text-ink backdrop-blur transition-colors hover:bg-accent-tint"
              >
                <a.icon className="h-3.5 w-3.5 shrink-0 text-accent-blue" />
                <Text as="span" className="text-inherit">{t(a.key)}</Text>
                {a.badge && unread > 0 && (
                  <Text as="span" className="rounded-full bg-accent-blue px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white">
                    {unread > 99 ? "99+" : unread}
                  </Text>
                )}
              </Link>
            </Box>
          ))}
        </Box>
      </Box>
    );
  }

  return (
    // Right column: five small icon tiles in one row (bento, 2026-12-01),
    // each a 44px target with its label under it, so the block stays short.
    <Box as="nav" aria-labelledby="home-quick" className="home-rise rounded-[20px] border border-white/70 bg-white/75 p-3 shadow-[0_6px_20px_-14px_rgba(30,45,64,0.4)] backdrop-blur" style={{ "--i": 1 }}>
      <Text as="h2" id="home-quick" className="px-1 pb-2 text-[15px] font-semibold leading-snug text-ink">
        {t("title")}
      </Text>
      <Box as="ul" className="grid grid-cols-5 gap-1.5">
        {ACTIONS.map((a) => (
          <Box as="li" key={a.href} className="min-w-0">
            <Link
              href={a.href}
              aria-label={t(a.key)}
              title={t(a.key)}
              className="group flex flex-col items-center gap-1.5 rounded-xl px-0.5 py-1.5 text-center transition-colors hover:bg-accent-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
            >
              <Box className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-accent-tint text-accent-blue transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:bg-accent-blue group-hover:text-white">
                <a.icon className="h-[18px] w-[18px]" aria-hidden />
                {a.badge && unread > 0 && (
                  <Text as="span" className="absolute -end-1 -top-1 min-w-4 rounded-full bg-danger px-1 font-mono text-[10px] font-bold leading-4 text-white">
                    {unread > 99 ? "99+" : unread}
                  </Text>
                )}
              </Box>
              {/* One short word under the tile (audit D7): "Browse catalogue"
                  broke as "Browse cata-" in a fifth of the column. The full
                  wording stays as the link's accessible name. */}
              <Text as="span" className="w-full truncate text-[11px] font-medium leading-tight text-ink [hyphens:none]">{t(`short.${a.key}`)}</Text>
            </Link>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
