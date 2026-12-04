"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, CheckCircle2, PieChart, Send, Users } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { apiClient } from "@/lib/api-client";
import { AccentTile, BigNumber, Donut, Ring, Section } from "@/components/gloss/gloss-pro-parts";
import { StepFrame, StepMessage, StepSkeleton } from "@/components/gloss/onboarding-step-frame";

/** Step 4 preview: real status split and figures from the dashboard, and who needs a reminder. Read only. */
export function OnboardingTrackCompletion() {
  const [dash, setDash] = useState(null);
  const [actions, setActions] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    apiClient("/api/admin/dashboard").then((d) => alive && setDash(d)).catch(() => alive && setError(true));
    apiClient("/api/admin/dashboard/action-required").then((d) => alive && setActions(d?.items ?? [])).catch(() => alive && setActions([]));
    return () => { alive = false; };
  }, []);

  const h = dash?.headline ?? {};
  const split = dash?.statusBreakdown ?? [];
  const by = (name) => split.find((s) => s.status === name)?.value ?? 0;
  const overdue = h.overdue ?? 0;
  const completion = h.completionRate ?? 0;
  const totalSplit = split.reduce((a, s) => a + s.value, 0);

  return (
    <StepFrame
      step={4}
      title="Track"
      emphasis="completion"
      summary="See who has started, finished, or needs a reminder."
      realHref="/admin/reports"
      realLabel="Open Reports on the current page"
    >
      {error ? (
        <StepMessage>We could not load your figures. <Link href="/admin/reports">Open Reports</Link></StepMessage>
      ) : !dash ? (
        <StepSkeleton />
      ) : (
        <>
          <Box className="sgo-kpis">
            {[
              { i: 1, accent: "violet", Icon: Users, label: "Learners", value: h.totalLearners ?? 0 },
              { i: 2, accent: "blue", Icon: Send, label: "Assigned", value: h.assigned ?? 0 },
              { i: 3, accent: "green", Icon: CheckCircle2, label: "Completed", value: by("Completed") },
              { i: 4, accent: "red", Icon: BellRing, label: "Overdue", value: overdue },
            ].map((k) => (
              <Box key={k.label} className={`sgp-card sgp-in sgo-kpi sgp-a-${k.accent}`}>
                <AccentTile icon={k.Icon} accent={k.accent} />
                <BigNumber value={k.value} />
                <Text as="span" className="lbl">{k.label}</Text>
              </Box>
            ))}
          </Box>

          <Box className="sgo-grid">
            <Section title="Where everyone is" accent="indigo" icon={PieChart} description="Across all assignments." delay={1}>
              {totalSplit ? (
                <Donut
                  segments={[
                    { label: "Not started", value: by("Not Started"), accent: "violet" },
                    { label: "In progress", value: by("In Progress"), accent: "blue" },
                    { label: "Completed", value: by("Completed"), accent: "green" },
                  ]}
                  centerValue={totalSplit.toLocaleString()}
                  centerLabel="assignments"
                />
              ) : (
                <StepMessage>Nothing is assigned yet, so there is nothing to track.</StepMessage>
              )}
              <Text as="p" className="sgo-note mt-3">{overdue.toLocaleString()} of these {overdue === 1 ? "is" : "are"} overdue, counted in the groups above.</Text>
            </Section>
            <Section title="Completion rate" accent="green" icon={CheckCircle2} description="Of all learners." delay={2}>
              <Ring value={completion} size={150} stroke={14} accent="green" label={`Completion rate ${completion} percent`} />
            </Section>
          </Box>

          <Section title="Needs a reminder" accent="orange" icon={BellRing} description="People who have not started or have gone quiet." delay={3}
            action={{ href: "/admin/reports", label: "Open Reports" }}>
            {actions == null ? (
              <StepSkeleton />
            ) : actions.length ? (
              <Box as="ul" className="sgo-remind">
                {actions.slice(0, 6).map((a) => (
                  <Box as="li" key={`${a.user_id}-${a.course_id}`}>
                    <Box className="sgo-person">
                      <Box as="b">{a.name}</Box>
                      <Box as="span">{a.reason}</Box>
                    </Box>
                    <Link href="/admin/dashboard" className="sg-link min-h-11">Remind on the current page</Link>
                  </Box>
                ))}
              </Box>
            ) : (
              <StepMessage>Everyone is on track. No reminders needed.</StepMessage>
            )}
          </Section>
        </>
      )}
    </StepFrame>
  );
}
