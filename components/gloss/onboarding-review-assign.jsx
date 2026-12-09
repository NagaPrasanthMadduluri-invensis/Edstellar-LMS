"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookOpen, CalendarClock, Users } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { apiClient } from "@/lib/api-client";
import { GradientBar, Section } from "@/components/gloss/gloss-pro-parts";
import { StepFrame, StepMessage, StepSkeleton } from "@/components/gloss/onboarding-step-frame";
import { formatDay, indiaDayOf } from "@/lib/dates";

const ref = (c) => c.public_id ?? c.id;

/** Step 3 preview: the audience, the chosen course, read-only due date and notifications, and who already has it. */
export function OnboardingReviewAssign() {
  const wanted = useSearchParams().get("course");
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [dash, list] = await Promise.all([apiClient("/api/admin/dashboard"), apiClient("/api/admin/courses")]);
      const live = (list?.courses ?? []).filter((c) => c.is_active && !c.archived_at);
      const course = live.find((c) => String(ref(c)) === wanted || String(c.id) === wanted) ?? live.find((c) => (c.lessons_count ?? 0) > 0) ?? live[0] ?? null;
      const assigned = course ? (await apiClient(`/api/admin/courses/${ref(course)}/assignments`))?.assignments ?? [] : [];
      if (alive) setData({ dash, course, assigned });
    })().catch(() => alive && setError(true));
    return () => { alive = false; };
  }, [wanted]);

  const learners = data?.dash?.headline?.totalLearners ?? 0;
  const depts = (data?.dash?.deptCompletion ?? []).filter((d) => d.dept);
  const course = data?.course;
  const assigned = data?.assigned ?? [];

  return (
    <StepFrame
      step={3}
      title="Review"
      emphasis="and assign"
      summary="Confirm the audience, due date, and notifications."
      realHref="/admin/assign-learning"
      realLabel="Assign on the current page"
    >
      {error ? (
        <StepMessage>We could not load the details. <Link href="/admin/assign-learning">Open Assign Learning</Link></StepMessage>
      ) : !data ? (
        <StepSkeleton />
      ) : (
        <>
          <Box className="sgo-grid">
            <Section title="Audience" accent="violet" icon={Users} description="Who can be assigned." delay={1}>
              <Box as="p" className="sgp-meta"><Box as="b" className="sgp-big mr-2">{learners.toLocaleString()}</Box>{learners === 1 ? "learner" : "learners"} in your organization</Box>
              {depts.length ? (
                <Box as="ul" className="sgo-chips mt-3" aria-label="Departments">
                  {depts.map((d) => <Box as="li" key={d.dept}>{d.dept} ({d.total})</Box>)}
                </Box>
              ) : (
                <Text as="p" className="sgo-note mt-3">No departments to show yet.</Text>
              )}
            </Section>
            <Section title="Course" accent="blue" icon={BookOpen} description="Chosen in the previous step." delay={2}
              action={{ href: "/onboarding/preview-course", label: "Change" }}>
              {course ? (
                <>
                  <Text as="p" className="sg-section-title">{course.name}</Text>
                  <Text as="p" className="sgp-meta mt-1">{course.category || "Uncategorised"}, {course.total_duration_minutes || 0} min, {course.modules_count ?? 0} {course.modules_count === 1 ? "module" : "modules"}</Text>
                </>
              ) : (
                <StepMessage>No published course yet. <Link href="/admin/courses">Open the Course Library</Link></StepMessage>
              )}
            </Section>
          </Box>

          <Section title="Due date and notifications" accent="orange" icon={CalendarClock} description="Set these when you assign, on the current page." delay={3}>
            <Box className="sgo-fields">
              <Box className="sgo-field">
                <Box as="label" htmlFor="sgo-due">Due date</Box>
                <Box as="input" id="sgo-due" type="text" disabled value="Not set (optional)" readOnly />
              </Box>
              <Box className="sgo-field">
                <Box as="label" htmlFor="sgo-notify">Notification</Box>
                <Box as="input" id="sgo-notify" type="text" disabled value="Each learner is notified when you assign" readOnly />
              </Box>
            </Box>
            <Text as="p" className="sgo-note mt-3">Read only. Nothing is assigned from this page.</Text>
          </Section>

          {course && (
            <Section title="Already assigned" accent="green" icon={Users} description={`People who already have ${course.name}.`} delay={4}>
              {assigned.length ? (
                <>
                  <Text as="p" className="sgp-meta mb-3">{assigned.length} {assigned.length === 1 ? "person" : "people"}</Text>
                  <Box as="ul" className="sgo-people">
                    {assigned.slice(0, 6).map((a) => {
                      const pct = a.total_lessons ? Math.round((a.completed_lessons / a.total_lessons) * 100) : 0;
                      return (
                        <Box as="li" key={a.id}>
                          <Text as="span" className="sgo-ava" aria-hidden>{`${a.first_name?.[0] ?? ""}${a.last_name?.[0] ?? ""}`.toUpperCase()}</Text>
                          <Box className="sgo-person grow">
                            <Box as="b">{a.first_name} {a.last_name}</Box>
                            <Box as="span">{a.due_date ? `Due ${formatDay(indiaDayOf(a.due_date), "en")}` : "No due date"}</Box>
                          </Box>
                          <Box className="w-24 shrink-0"><GradientBar value={pct} accent="green" size="sm" label={`${a.first_name} ${a.last_name}: ${pct}% of lessons complete`} /></Box>
                        </Box>
                      );
                    })}
                  </Box>
                  {assigned.length > 6 ? <Text as="p" className="sgo-note mt-3">and {assigned.length - 6} more</Text> : null}
                </>
              ) : (
                <StepMessage>Nobody has this course yet.</StepMessage>
              )}
            </Section>
          )}
        </>
      )}
    </StepFrame>
  );
}
