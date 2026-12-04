"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Layers } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { apiClient } from "@/lib/api-client";
import { CoverImage } from "@/components/shared/course-art";
import { Section } from "@/components/gloss/gloss-pro-parts";
import { StepFrame, StepMessage, StepSkeleton } from "@/components/gloss/onboarding-step-frame";

const ref = (c) => c.public_id ?? c.id;

function Outline({ course }) {
  const [mods, setMods] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setMods(null);
    setFailed(false);
    apiClient(`/api/admin/courses/${ref(course)}/modules`)
      .then((d) => alive && setMods(d?.modules ?? []))
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [course]);

  if (failed) return <StepMessage>We could not load this course outline.</StepMessage>;
  if (!mods) return <StepSkeleton />;
  if (!mods.length) return <StepMessage>This course has no modules yet.</StepMessage>;
  return (
    <Box as="ol" className="sgo-outline">
      {mods.map((m) => (
        <Box as="li" key={m.id} className="sgo-mod">
          <Box as="b">{m.title}</Box>
          <Box as="ul" className="sgo-lessons">
            {(m.lessons ?? []).map((l) => (
              <Box as="li" key={l.id}>
                <Text as="span">{l.title}</Text>
                {l.duration_minutes ? <Text as="span" className="min">{l.duration_minutes} min</Text> : null}
              </Box>
            ))}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

/** Step 2 preview: published courses, the first one chosen, and its outline as a learner meets it. */
export function OnboardingPreviewCourse() {
  const [courses, setCourses] = useState(null);
  const [error, setError] = useState(false);
  const [picked, setPicked] = useState(null);

  useEffect(() => {
    let alive = true;
    apiClient("/api/admin/courses")
      .then((d) => {
        if (!alive) return;
        const live = (d?.courses ?? []).filter((c) => c.is_active && !c.archived_at);
        setCourses(live);
        // The first published course that has lessons, so the preview is never an empty shell.
        setPicked(live.find((c) => (c.lessons_count ?? 0) > 0) ?? live[0] ?? null);
      })
      .catch(() => alive && setError(true));
    return () => { alive = false; };
  }, []);

  return (
    <StepFrame
      step={2}
      title="Choose and preview"
      emphasis="a course"
      summary="See what learners will experience before you assign it."
      realHref={picked ? `/admin/courses/${ref(picked)}/preview` : "/admin/courses"}
      realLabel="Open the full preview"
      nextHref={picked ? `/onboarding/review-assign?course=${ref(picked)}` : undefined}
    >
      {error ? (
        <StepMessage>We could not load your courses. <Link href="/admin/courses">Open the Course Library</Link></StepMessage>
      ) : !courses ? (
        <StepSkeleton />
      ) : !courses.length ? (
        <StepMessage>No published course yet. <Link href="/admin/courses">Publish one in the Course Library</Link></StepMessage>
      ) : (
        <Box className="sgo-course">
          <Section title="Published courses" accent="violet" icon={Layers} description="Pick one to preview." delay={1}>
            <Box as="ul" className="sgo-picker">
              {courses.map((c) => (
                <Box as="li" key={c.id}>
                  <Box as="button" type="button" className="sgo-pick" aria-pressed={picked?.id === c.id} onClick={() => setPicked(c)}>
                    <Box className="thumb">
                      <CoverImage thumbnailUrl={c.thumbnail_url} category={c.category} seed={ref(c)} fill sizes="72px" unoptimized className="object-cover" />
                    </Box>
                    <Box className="min-w-0">
                      <Text as="span" className="block">{c.name}</Text>
                      <Text as="span" className="meta">{c.category || "Uncategorised"}</Text>
                    </Box>
                  </Box>
                </Box>
              ))}
            </Box>
          </Section>

          {picked && (
            <Section title={picked.name} accent="blue" icon={BookOpen} description="As a learner will see it." delay={2}>
              <Box className="sgo-cover">
                <CoverImage thumbnailUrl={picked.thumbnail_url} category={picked.category} seed={ref(picked)} fill priority sizes="(max-width: 900px) 100vw, 40vw" unoptimized className="object-cover" />
              </Box>
              <Box as="ul" className="sgo-facts">
                <Box as="li">{picked.category || "Uncategorised"}</Box>
                <Box as="li">{picked.total_duration_minutes || 0} min</Box>
                <Box as="li">{picked.modules_count ?? 0} {picked.modules_count === 1 ? "module" : "modules"}</Box>
                <Box as="li">{picked.lessons_count ?? 0} {picked.lessons_count === 1 ? "lesson" : "lessons"}</Box>
              </Box>
              {picked.description ? <Text as="p" className="sgp-meta mt-3 line-clamp-2">{picked.description}</Text> : null}
              <Box className="mt-4"><Outline course={picked} /></Box>
              <Link href={`/admin/courses/${ref(picked)}/preview`} className="sg-link mt-3 min-h-11">
                Open full preview <ArrowRight className="sg-icon" aria-hidden />
              </Link>
            </Section>
          )}
        </Box>
      )}
    </StepFrame>
  );
}
