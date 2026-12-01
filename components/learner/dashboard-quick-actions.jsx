"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { LibraryBig, Calendar, MessageCircle, ClipboardList, Award, ChevronRight } from "lucide-react";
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
  // ride near the top instead, as one horizontally scrolling row of chips.
  if (variant === "chips") {
    return (
      <Box as="nav" aria-label={t("title")} className="-mx-1 overflow-x-auto px-1 pb-1">
        <Box as="ul" className="flex w-max gap-2">
          {ACTIONS.map((a) => (
            <Box as="li" key={a.href}>
              <Link
                href={a.href}
                className="flex min-h-9 items-center gap-2 rounded-full bg-white/70 px-3.5 py-2 text-xs font-semibold text-ink backdrop-blur transition-colors hover:bg-accent-tint"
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
    <Box as="nav" aria-labelledby="home-quick" className="glass rounded-2xl p-2">
      <Text as="h2" id="home-quick" className="px-2.5 pb-1 pt-1.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-text-3">
        {t("title")}
      </Text>
      <Box as="ul">
        {ACTIONS.map((a) => (
          <Box as="li" key={a.href}>
            <Link
              href={a.href}
              className="group flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-ink transition-colors hover:bg-accent-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
            >
              <Box className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent-tint text-accent-blue transition-colors group-hover:bg-white">
                <a.icon className="h-3.5 w-3.5" />
              </Box>
              <Text as="span" className="min-w-0 flex-1 truncate text-inherit">{t(a.key)}</Text>
              {a.badge && unread > 0 ? (
                <Text as="span" className="rounded-full bg-accent-blue px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white">
                  {unread > 99 ? "99+" : unread}
                </Text>
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-text-3 opacity-0 transition-opacity group-hover:opacity-100 rtl:-scale-x-100" />
              )}
            </Link>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
