"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

import Box from "@/components/ui/box";

import { coursePhotoFor } from "@/lib/course-photos";

/**
 * Course and lesson artwork, with a dependable fallback.
 *
 * Most courses have no uploaded thumbnail. The fallback used to be two green
 * illustrations (video or "dashboard") laid under a heavy navy scrim, so every
 * course looked the same. It is now a real photo of people learning or at
 * work, chosen by category and course id in `lib/course-photos.js`: the same
 * course always shows the same picture, and neighbours differ.
 *
 * `contentType` is still accepted (older callers pass it) but no longer picks
 * the art; `category` and `seed` do.
 */

export function courseArtFor({ thumbnailUrl, category, seed } = {}) {
  if (thumbnailUrl) return thumbnailUrl;
  return coursePhotoFor({ category, seed });
}

/**
 * The cover as a `next/image`, falling back to the category photo when an
 * uploaded thumbnail fails to load (a file lost from storage, a stale URL).
 * A broken-image icon on a learner's card says the product is broken; the
 * stock photo says nothing false.
 */
export function CoverImage({ thumbnailUrl, category, seed, alt = "", ...props }) {
  const fallback = coursePhotoFor({ category, seed });
  const [src, setSrc] = useState(thumbnailUrl || fallback);
  useEffect(() => { setSrc(thumbnailUrl || fallback); }, [thumbnailUrl, fallback]);
  return (
    <Image
      {...props}
      src={src}
      alt={alt}
      onError={() => { if (src !== fallback) setSrc(fallback); }}
    />
  );
}

/**
 * @param {string}  [thumbnailUrl] Uploaded thumbnail, when the course has one
 * @param {string}  [category]     Picks the fallback photo set
 * @param {string|number} [seed]  Stable per course (public id); picks the photo
 * @param {string}  alt            Describe the course, not the picture
 * @param {"dark"|"light"} [scrim] How strongly to tint it
 * @param {boolean} [priority]     Set on the hero image only
 */
export function CourseArt({
  thumbnailUrl,
  // eslint-disable-next-line no-unused-vars
  contentType,
  category,
  seed,
  alt,
  scrim = "dark",
  priority = false,
  className = "",
  sizes = "(max-width: 768px) 100vw, 33vw",
}) {
  return (
    <Box className={`relative overflow-hidden ${className}`}>
      <CoverImage
        thumbnailUrl={thumbnailUrl}
        category={category}
        seed={seed}
        alt={alt}
        fill
        priority={priority}
        sizes={sizes}
        className="object-cover"
      />
      {/* A photo needs only enough tint for type laid over it; the old
          multiply scrim was for off-palette illustrations and hid faces. */}
      <Box
        aria-hidden="true"
        className={
          scrim === "dark"
            ? "absolute inset-0 bg-gradient-to-t from-navy/80 via-navy/35 to-navy/10"
            : "absolute inset-0 bg-navy/5"
        }
      />
    </Box>
  );
}
