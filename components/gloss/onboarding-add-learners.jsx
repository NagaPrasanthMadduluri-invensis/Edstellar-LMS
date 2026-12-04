"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileSpreadsheet, UserPlus, Users } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { apiClient } from "@/lib/api-client";
import { GradientBar, Section } from "@/components/gloss/gloss-pro-parts";
import { StepFrame, StepMessage, StepSkeleton } from "@/components/gloss/onboarding-step-frame";

/** Fields of the real add-user form (components/admin/admin-employees-content.jsx). */
const FIELDS = ["First name", "Last name", "Email", "Department", "Location", "Job role", "Job level", "Role"];

const initials = (u) => `${u.first_name?.[0] ?? ""}${u.last_name?.[0] ?? ""}`.toUpperCase();

/** Step 1 preview: seats, who is already in, and what the two ways of adding people take. */
export function OnboardingAddLearners() {
  const [seats, setSeats] = useState(null);
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([apiClient("/api/admin/seats"), apiClient("/api/admin/users")])
      .then(([s, u]) => { if (alive) { setSeats(s); setUsers(u?.users ?? []); } })
      .catch(() => alive && setError(true));
    return () => { alive = false; };
  }, []);

  const learners = seats?.breakdown?.learners ?? users?.length ?? 0;
  const recent = (users ?? []).slice(0, 5);
  const pct = seats?.limit ? Math.round((seats.used / seats.limit) * 100) : 0;

  return (
    <StepFrame
      step={1}
      title="Add"
      emphasis="learners"
      summary="Start with a few people, or prepare a spreadsheet for a bulk upload."
      realHref="/admin/users"
      realLabel="Add learners on the current page"
    >
      {error ? (
        <StepMessage>We could not load your seats and people. <Link href="/admin/users">Open Manage Users</Link></StepMessage>
      ) : !seats ? (
        <StepSkeleton />
      ) : (
        <>
          <Box className="sgo-grid">
            <Section title="Seats" accent="indigo" icon={Users} description="Each learner takes one seat." delay={1}>
              <Box className="sgo-seatbar">
                <Box className="sgo-seatbar-top">
                  <Text as="span" className="sgp-big">{seats.used.toLocaleString()}</Text>
                  <Text as="span" className="sgp-meta">of {seats.limit.toLocaleString()} seats used, {seats.remaining.toLocaleString()} left</Text>
                </Box>
                <GradientBar value={pct} accent={seats.is_near_limit || seats.is_full ? "amber" : "indigo"} size="lg" label={`Seats used: ${seats.used} of ${seats.limit}`} />
                <Text as="p" className="sgp-meta">{learners.toLocaleString()} {learners === 1 ? "learner" : "learners"} in your organization today.</Text>
              </Box>
            </Section>
            <Section title="Already in your workspace" accent="violet" icon={UserPlus} description="The most recent people added." delay={2}>
              {recent.length ? (
                <Box as="ul" className="sgo-people">
                  {recent.map((u) => (
                    <Box as="li" key={u.id}>
                      <Text as="span" className="sgo-ava" aria-hidden>{initials(u)}</Text>
                      <Box className="sgo-person">
                        <Box as="b">{u.first_name} {u.last_name}</Box>
                        <Box as="span">{u.department || u.email}</Box>
                      </Box>
                    </Box>
                  ))}
                </Box>
              ) : (
                <StepMessage>No learners yet. Add the first few people to get started.</StepMessage>
              )}
            </Section>
          </Box>

          <Box className="sgo-grid">
            <Section title="Add a few people" accent="violet" icon={UserPlus} description="One at a time, for a small pilot group." delay={3}
              action={{ href: "/admin/users", label: "Open Manage Users" }}>
              <Box as="dl" className="sgo-fields">
                {FIELDS.map((f) => (
                  <Box key={f} className="sgo-field">
                    <Box as="dt" className="lbl">{f}</Box>
                    <Box as="dd" className="m-0"><Box as="input" type="text" disabled aria-label={`${f} (preview only)`} /></Box>
                  </Box>
                ))}
              </Box>
              <Text as="p" className="sgo-note mt-3">Shown as the form asks for it. Add people on the current page.</Text>
            </Section>
            <Section title="Bulk upload (spreadsheet)" accent="green" icon={FileSpreadsheet} description="For a larger group, in one go." delay={4}
              action={{ href: "/admin/users", label: "Open Manage Users" }}>
              <Box as="ol" className="sgo-people">
                <Box as="li"><Text as="span" className="sgo-ava" aria-hidden>1</Text><Text as="span">Download the spreadsheet template.</Text></Box>
                <Box as="li"><Text as="span" className="sgo-ava" aria-hidden>2</Text><Text as="span">Fill in one row per person, using the same fields.</Text></Box>
                <Box as="li"><Text as="span" className="sgo-ava" aria-hidden>3</Text><Text as="span">Upload the .xlsx file and check the preview before you confirm.</Text></Box>
              </Box>
              <Text as="p" className="sgo-note mt-3">Uploading happens on the current page. Nothing is uploaded here.</Text>
            </Section>
          </Box>
        </>
      )}
    </StepFrame>
  );
}
