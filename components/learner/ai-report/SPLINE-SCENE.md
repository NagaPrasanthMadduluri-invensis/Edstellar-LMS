# The AI orb: Spline scene brief

The learner's AI Insights page shows a 3D "learning core" beside the AI's
headline (`ai-orb.jsx`). Until a Spline scene is configured, a code-drawn orb
stands in; once one is set, the Spline scene loads lazily on top of it.

## What to build in Spline (app.spline.design)

One small, looping scene, transparent background, about 600 x 600.

1. **Core**: a sphere (name it `Core`), glossy glass or iridescent material,
   violet to indigo (#8B5CF6 to #4F46E5) with a soft cyan rim light (#22D3EE).
2. **Rings**: two thin torus rings around it (name them `RingA`, `RingB`),
   tilted about 70 degrees on different axes, each rotating slowly in
   opposite directions (a looping state animation, 9s and 13s).
3. **Sparks**: three to five tiny emissive spheres orbiting the core.
4. **Idle motion**: the core floats up and down a few pixels (6s loop).
5. **Hover**: on mouse hover the core scales to 1.05 and glows brighter.
6. **Thinking state** (optional but nice): add a Boolean **variable named
   `thinking`**. When it is true, speed the rings up (about 2.5s per turn).
   The page sets `thinking` to true while the AI is writing the report.
7. Camera fixed, no scroll zoom, no orbit controls (the page scrolls past it).
8. Background: transparent (Export settings, "Hide background").

Keep it light: under about 1 MB, no large textures, no physics.

## Export and connect

1. In Spline: Export, then **Code Export, React**. Copy the scene URL that
   looks like `https://prod.spline.design/<id>/scene.splinecode`.
2. Local: add to `client/.env.local`
   `NEXT_PUBLIC_SPLINE_AI_SCENE=https://prod.spline.design/<id>/scene.splinecode`
3. Production: add the same line to the client `.env` on the server
   (`/var/www/frontend/edstellar_lms/.env`), then redeploy the client. The
   value is inlined at BUILD time, so a restart alone does not pick it up.

## How the page loads it

- `@splinetool/react-spline` is a dynamic import with no SSR, fetched only on
  this page and only after the browser is idle.
- Never loaded for someone with "reduce motion" switched on.
- The code-drawn orb stays until the scene reports it has loaded, and stays
  for good if the scene fails, so the page never shows an empty box.
- The scene file and the 3D engine come from Spline's servers
  (`prod.spline.design`, `unpkg.com/@splinetool`) at that point.
