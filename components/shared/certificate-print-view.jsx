"use client";

import { useEffect, useRef, useState } from "react";
import { createTranslator, useTranslations } from "next-intl";
import enProgress from "@/messages/en/progress.json";

/*
 * The certificate DOCUMENT is always English (owner decision 2026-11-30): it
 * is an issued credential, shown and printed the same for everyone. Only the
 * dialog around it (title fallback, revoked note, buttons) follows the
 * viewer's language.
 */
const docT = createTranslator({ locale: "en", messages: enProgress, namespace: "progress.print" });
const DOC_LOCALE = "en";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Download } from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { apiClient } from "@/lib/api-client";
import { PRODUCT_BY } from "@/lib/brand";

/**
 * THE CERTIFICATE DOCUMENT — three designs, one per kind of certificate.
 *
 * Built to the owner's reference PDFs (`Edstellar-Course-Certificate`,
 * `-LearningPath-`, `-Session-`). The three share one layout — corner
 * brackets, a pill naming the kind of learning, a serif "This is to certify
 * that", the learner's name over a fading rule, a details row, one named
 * signature — and differ in their COLOUR and in what they certify:
 *
 *   course   blue    Certificate of Completion     category, issue date, duration
 *   path     purple  Certificate of Achievement    the path's courses, count, length, date
 *   session  teal    Certificate of Participation  mode, trainer, date, duration, venue
 *
 * `cert.kind` decides which, and the API decides `kind` once
 * (`CertificatesService.certificateKind`), so the list chip and this
 * document cannot disagree.
 *
 * ## It does not use the Spectra palette, and that is a decision
 *
 * Gradients, rounded pills, a purple and a teal that are nowhere else in the
 * product. This is not a screen: it is a document the learner downloads,
 * keeps and shows to people who never see the rest of the product, so the
 * consistency the palette rules protect does not apply to it
 * (`.claude/rules/design-palette.md` records the exception). Treat THEMES as
 * FIXED, not as tokens.
 *
 * ## The tenant's branding, not the reference's
 *
 * The PDFs carry Edstellar's wordmark and Edstellar's CEO. Here the header is
 * the ISSUING ORGANISATION's logo (or its name, set as a wordmark, when none
 * is uploaded) and the signature is whoever that organisation names in its
 * certificate branding (0039). With no signatory set, the signature is the
 * organisation itself — never a person nobody at that tenant chose.
 *
 * ## Kept although the reference omits it: the certificate ID
 *
 * `GET /api/certificates/verify/:code` takes exactly this code, so a
 * certificate without it cannot be checked by anybody it is shown to. It is
 * printed small, at the foot.
 *
 * ## Still deliberately absent: the final score
 *
 * Removed from every certificate surface on the owner's instruction.
 *
 * ## ONE document, previewed and downloaded
 *
 * The dialog shows the same HTML the download writes, in a scaled iframe.
 * It used to be a hand-built React copy beside an HTML-string copy, and two
 * copies of a formal document are two chances for the preview to promise
 * something the file does not say.
 */

/* Fixed — see the note above. `main` is the kind's ink; `from`/`to` its
   gradient; `soft` the pill; `corner` the brackets; `frame` the hairline. */
const THEMES = {
  course: {
    main: "#1E4FA3", from: "#1A4DA1", to: "#3B6FD4",
    soft: "#E7EDF8", corner: "#8EA6CE", frame: "#DCE4F2",
  },
  path: {
    main: "#5B21B6", from: "#5B21B6", to: "#7C3AED",
    soft: "#F1EBFC", corner: "#B39DDB", frame: "#E4DAF5",
  },
  session: {
    main: "#0F6E6A", from: "#0F766E", to: "#17A2B8",
    soft: "#E3F1F0", corner: "#8DBDB9", frame: "#D5E8E7",
  },
};

const INK = "#0F172A";
const SLATE = "#334155";
const MUTED = "#64748B";
const FAINT = "#94A3B8";

/** A4 landscape at 96 dpi — the page the download prints onto. */
const PAGE_W = 1123;
const PAGE_H = 794;

/**
 * Postgres hands back `2026-06-06 02:54:34.739+00`, which is not ISO, and a
 * session's `date` is a bare `2026-05-31`. Both are normalised before `Date`
 * sees them — Safari rejects the first, and the offset repair would read the
 * "-31" of the second as an offset.
 */
function toDate(value) {
  if (!value) return null;
  const raw = String(value).trim();
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? `${raw}T00:00:00`
    : raw.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** English keeps its day-first en-GB form; every other language uses its own locale. */
const docLocale = (locale) => (locale === "en" ? "en-GB" : locale);

/** "12 Jun 2026" — the course and session designs. */
function shortDate(value, locale) {
  const d = toDate(value);
  return d ? d.toLocaleDateString(docLocale(locale), { day: "numeric", month: "short", year: "numeric" }) : null;
}

/** "6 October 2026" — the learning path design. */
function longDate(value, locale) {
  const d = toDate(value);
  return d ? d.toLocaleDateString(docLocale(locale), { day: "numeric", month: "long", year: "numeric" }) : null;
}

/** "45 min" under the hour, "3h 30m" over it. Null when nothing is declared. */
function formatDuration(minutes, t) {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return t("duration.min", { m: minutes });
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? t("duration.hm", { h, m }) : t("duration.h", { h });
}

/** Escape anything interpolated into the document's HTML. */
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]),
  );
}

/**
 * The tenant's uploaded logo, as an absolute URL, or null.
 *
 * Absolutised because the print window is `about:blank` and the preview is a
 * `srcdoc` iframe — a root-relative `/uploads/...` resolves against neither.
 */
function logoSrc(cert) {
  const raw = cert.organizationLogoUrl;
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (typeof window === "undefined") return raw;
  try {
    return new URL(raw, window.location.origin).href;
  } catch {
    return null;
  }
}

/**
 * WHAT THE DOCUMENT SAYS, per kind — wording and details, never layout.
 *
 * A detail with nothing behind it is OMITTED rather than printed as an em
 * dash: on a formal document a dash reads as a mistake, not an absence.
 */
function documentContent(cert, t, locale) {
  if (cert.kind === "path") {
    const courses = cert.path?.courses ?? [];
    return {
      theme: THEMES.path,
      pill: t("pill.path"),
      label: t("label.path"),
      seal: { emoji: "🌟", l1: t("seal.path.l1"), l2: t("seal.path.l2") },
      metaWidth: 680,
      lead: t("lead.path"),
      subject: cert.journeyName,
      tag: cert.path?.tag || null,
      courses,
      meta: [
        [t("meta.coursesCompleted"), courses.length ? t("meta.courseCount", { count: courses.length }) : null],
        [t("meta.totalDuration"), formatDuration(cert.path?.durationMinutes, t)],
        [t("meta.completionDate"), longDate(cert.path?.completedAt || cert.issuedAt, locale)],
      ].filter(([, value]) => value),
    };
  }
  if (cert.kind === "session") {
    const virtual = cert.session?.mode === "virtual";
    return {
      theme: THEMES.session,
      pill: virtual ? t("pill.virtual") : t("pill.ilt"),
      label: t("label.session"),
      seal: { emoji: "🎓", l1: t("seal.session.l1"), l2: t("seal.session.l2") },
      metaWidth: 520,
      lead: t("lead.session"),
      subject: cert.session?.title || cert.courseName,
      tag: null,
      courses: [],
      meta: [
        [t("meta.deliveryMode"), virtual ? t("meta.virtualMode") : t("meta.iltMode")],
        [t("meta.trainer"), cert.session?.trainer],
        /* The actual dates, across months when need be ("5th, 6th November and
           2nd December 2026"); a single-date payload keeps the old rendering. */
        cert.session?.dates_text
          ? [(cert.session.dates?.length ?? 2) > 1 ? t("meta.dates") : t("meta.date"), cert.session.dates_text]
          : [t("meta.date"), shortDate(cert.session?.date || cert.issuedAt, locale)],
        [t("meta.duration"), formatDuration(cert.durationMinutes, t)],
        [t("meta.venue"), cert.session?.venue],
      ].filter(([, value]) => value),
    };
  }
  return {
    theme: THEMES.course,
    pill: t("pill.course"),
    label: t("label.course"),
    seal: { emoji: "🏆", l1: t("seal.course.l1"), l2: t("seal.course.l2") },
    metaWidth: 680,
    lead: t("lead.course"),
    subject: cert.courseName,
    tag: null,
    courses: [],
    meta: [
      [t("meta.category"), cert.category],
      [t("meta.issueDate"), shortDate(cert.issuedAt, locale)],
      [t("meta.duration"), formatDuration(cert.durationMinutes, t)],
    ].filter(([, value]) => value),
  };
}

/**
 * The whole document, as one standalone HTML page.
 *
 * `forPrint` adds the Download / Print button and the screen backdrop; the
 * preview leaves both off and is otherwise byte-for-byte the same page.
 */
function certificateHtml(cert, { forPrint = false, t: tx, locale = "en" } = {}) {
  const c = documentContent(cert, tx, locale);
  const t = c.theme;
  const issuer = cert.organizationName || PRODUCT_BY.replace(/^By\s+/i, "");
  const logo = logoSrc(cert);

  // The organisation names who signs (0039). Without one, the signature IS
  // the organisation — exactly what every earlier certificate said.
  const signed = cert.signatoryName
    ? { script: cert.signatoryName, name: cert.signatoryName, title: cert.signatoryTitle || issuer }
    : { script: issuer, name: null, title: tx("issuingOrg") };

  const meta = c.meta
    .map(([label, value]) => `
      <div class="meta-item">
        <div class="meta-label">${escapeHtml(label)}</div>
        <div class="meta-value">${escapeHtml(value)}</div>
      </div>`)
    .join("");

  const s = c.seal;
  const seal = `<div class="seal"><div class="seal-emoji">${s.emoji}</div><div class="seal-l1">${escapeHtml(s.l1)}</div><div class="seal-l2">${escapeHtml(s.l2)}</div></div>`;

  const pathBox = c.courses.length
    ? `<div class="path">
        <div class="path-title">${escapeHtml(tx("pathTitle"))}</div>
        <div class="path-grid">${c.courses
          .map((name, i) => `<div class="path-item"><span class="num">${i + 1}</span><span>${escapeHtml(name)}</span></div>`)
          .join("")}</div>
      </div>`
    : "";

  return `<!doctype html>
<html lang="${escapeHtml(locale)}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(c.label)} — ${escapeHtml(c.subject || "")}</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  * { margin:0; padding:0; box-sizing:border-box; }
  html, body { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  body { font-family: Arial, Helvetica, sans-serif; color:${INK}; background:${forPrint ? "#EEF2F7" : "#fff"}; }
  ${forPrint ? `body { display:flex; align-items:center; justify-content:center; min-height:100vh; padding:24px; }` : ""}
  .page { position:relative; width:${PAGE_W}px; height:${PAGE_H}px; background:#fff; overflow:hidden; ${forPrint ? "box-shadow:0 10px 40px rgba(15,23,42,.12);" : ""} }
  .bar { position:absolute; top:0; left:0; right:0; height:10px; background:linear-gradient(90deg, ${t.from}, ${t.to}); }
  .frame { position:absolute; top:20px; left:20px; right:20px; bottom:20px; border:2px solid ${t.frame}; }
  .corner { position:absolute; width:42px; height:42px; border-color:${t.corner}; border-style:solid; border-width:0; }
  .tl { top:30px; left:30px; border-top-width:4px; border-left-width:4px; }
  .tr { top:30px; right:30px; border-top-width:4px; border-right-width:4px; }
  .bl { bottom:30px; left:30px; border-bottom-width:4px; border-left-width:4px; }
  .br { bottom:30px; right:30px; border-bottom-width:4px; border-right-width:4px; }

  .head { position:absolute; top:66px; left:88px; right:88px; display:flex; align-items:center; justify-content:space-between; }
  .logo img { display:block; max-height:44px; max-width:280px; object-fit:contain; }
  .wordmark { font-size:30px; font-weight:800; letter-spacing:-.02em; color:#111827; }
  .pill { background:${t.soft}; color:${t.main}; font-size:13px; font-weight:700; letter-spacing:.12em; text-transform:uppercase; padding:8px 20px; border-radius:999px; white-space:nowrap; }

  .body { position:absolute; top:110px; left:88px; right:88px; bottom:200px; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; }
  .eyebrow { font-family: Georgia, "Times New Roman", serif; font-size:16px; font-weight:700; letter-spacing:.32em; text-transform:uppercase; color:${t.main}; }
  .certify { font-family: Georgia, "Times New Roman", serif; font-style:italic; font-size:30px; color:${SLATE}; margin-top:12px; }
  .name { font-family: Georgia, "Times New Roman", serif; font-weight:700; font-size:44px; color:${t.main}; margin-top:8px; line-height:1.15; }
  .rule { width:420px; height:3px; margin:12px auto 16px; background:linear-gradient(90deg, rgba(255,255,255,0), ${t.to}, rgba(255,255,255,0)); }
  .lead { font-size:16px; color:${MUTED}; }
  .subject { font-size:24px; font-weight:700; color:${INK}; margin-top:6px; }
  .tag { font-size:16px; color:${MUTED}; margin-top:10px; }
  .path { width:780px; margin:14px auto 0; background:#F8FAFC; border:1px solid #E5E7EB; border-radius:10px; padding:12px 28px 14px; }
  .path-title { font-size:12px; font-weight:700; letter-spacing:.14em; text-transform:uppercase; color:${FAINT}; margin-bottom:8px; }
  .path-grid { display:grid; grid-template-columns:1fr 1fr; gap:6px 32px; text-align:left; }
  .path-item { display:flex; align-items:center; gap:12px; font-size:13.5px; color:${SLATE}; line-height:1.3; }
  .num { flex:none; width:22px; height:22px; border-radius:50%; background:linear-gradient(135deg, ${t.from}, ${t.to}); color:#fff; font-size:11px; font-weight:700; display:flex; align-items:center; justify-content:center; }
  /* Per kind: narrow enough that a session's five details wrap 3 + 2 as the
     reference does, wide enough that a path's three never wrap at all. */
  .meta { display:flex; flex-wrap:wrap; justify-content:center; gap:18px 48px; max-width:${c.metaWidth}px; margin-top:${c.courses.length ? 16 : 14}px; }
  .meta-item { text-align:center; }
  .meta-label { font-size:12px; letter-spacing:.1em; text-transform:uppercase; color:${FAINT}; margin-bottom:4px; }
  .meta-value { font-size:17px; font-weight:700; color:${INK}; }

  /* Seal above a centred signature — the reference footer. The gold seal is a
     fixed emblem, not a palette token (it is a document, not a screen). */
  .foot { position:absolute; left:88px; right:88px; bottom:34px; border-top:1px solid #E2E8F0; padding-top:18px; display:flex; flex-direction:column; align-items:center; gap:8px; }
  .seal { width:60px; height:60px; border-radius:50%; background:linear-gradient(135deg, #B8860B, #8A6200); border:3px solid rgba(255,255,255,.6); box-shadow:0 5px 18px rgba(184,134,11,.32); display:flex; flex-direction:column; align-items:center; justify-content:center; color:#fff; text-transform:uppercase; text-align:center; }
  .seal-emoji { font-size:18px; line-height:1; }
  .seal-l1, .seal-l2 { font-size:7.5px; font-weight:800; letter-spacing:.06em; margin-top:1px; }
  .sig { text-align:center; }
  .script { font-family: Georgia, "Times New Roman", serif; font-style:italic; font-size:26px; color:${t.main}; }
  .sig-line { width:244px; height:3px; background:${INK}; margin:6px auto 10px; }
  .sig-name { font-size:16px; font-weight:700; color:${INK}; }
  .sig-title { font-size:13.5px; color:${MUTED}; margin-top:2px; }
  .code { position:absolute; right:88px; bottom:34px; font-size:10.5px; color:${FAINT}; letter-spacing:.04em; }

  /* QR verification block, bottom-left. The image is a data URL so a printed or
     saved certificate carries it with no network fetch. */
  .qr { position:absolute; left:72px; bottom:30px; width:78px; text-align:center; }
  .qr img { width:78px; height:78px; display:block; }
  .qr-cap { font-size:7px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; color:${FAINT}; margin-top:3px; }
  /* One small line, clear of the QR (left) and the ID (right). */
  .disclaimer { position:absolute; left:180px; right:180px; bottom:16px; text-align:center; font-size:8px; line-height:1.35; color:#94A3B8; }

  .print-btn { position:fixed; top:16px; right:16px; background:${t.main}; color:#fff; border:none; border-radius:8px; padding:10px 20px; font-size:14px; font-weight:700; cursor:pointer; font-family:Arial, Helvetica, sans-serif; }
  @media print {
    .print-btn { display:none; }
    body { background:#fff; padding:0; display:block; min-height:0; }
    .page { box-shadow:none; }
  }
</style>
</head>
<body>
${forPrint ? `<button class="print-btn" onclick="window.print()">${escapeHtml(tx("printBtn"))}</button>` : ""}
<div class="page">
  <div class="bar"></div>
  <div class="frame"></div>
  <div class="corner tl"></div><div class="corner tr"></div>
  <div class="corner bl"></div><div class="corner br"></div>

  <div class="head">
    <div class="logo">${
      logo ? `<img src="${escapeHtml(logo)}" alt="${escapeHtml(issuer)}" />` : `<div class="wordmark">${escapeHtml(issuer)}</div>`
    }</div>
    <div class="pill">${escapeHtml(c.pill)}</div>
  </div>

  <div class="body">
    <div class="eyebrow">${escapeHtml(c.label)}</div>
    <div class="certify">${escapeHtml(tx("certify"))}</div>
    <div class="name">${escapeHtml(cert.learnerName || tx("learnerFallback"))}</div>
    <div class="rule"></div>
    <div class="lead">${escapeHtml(c.lead)}</div>
    <div class="subject">${escapeHtml(c.subject || "")}</div>
    ${c.tag ? `<div class="tag">${escapeHtml(c.tag)}</div>` : ""}
    ${pathBox}
    <div class="meta">${meta}</div>
  </div>

  <div class="foot">
    ${seal}
    <div class="sig">
      <div class="script">${escapeHtml(signed.script)}</div>
      <div class="sig-line"></div>
      ${signed.name ? `<div class="sig-name">${escapeHtml(signed.name)}</div>` : ""}
      <div class="sig-title">${escapeHtml(signed.title)}</div>
    </div>
  </div>
  ${
    cert.qrDataUrl
      ? `<div class="qr"><img src="${escapeHtml(cert.qrDataUrl)}" alt="${escapeHtml(tx("scan"))}" /><div class="qr-cap">${escapeHtml(tx("scan"))}</div></div>`
      : ""
  }
  <div class="disclaimer">${escapeHtml(tx("disclaimer"))}${
    cert.qrDataUrl ? ` ${escapeHtml(tx("disclaimerQr"))}` : ""
  }</div>
  <div class="code">${escapeHtml(tx("certId", { code: cert.certificateCode || "—" }))}</div>
</div>
</body>
</html>`;
}

function printCertificate(cert, t, locale) {
  const win = window.open("", "_blank", "width=1200,height=900");
  if (!win) return;
  win.document.write(certificateHtml(cert, { forPrint: true, t, locale }));
  win.document.close();
}

/**
 * The same page the download writes, scaled to the dialog.
 *
 * `sandbox` with no allowances: the document has no script, and an iframe
 * fed our own HTML should not be given the ability to run any.
 */
function CertificatePreview({ cert, t, locale }) {
  const wrapRef = useRef(null);
  const [scale, setScale] = useState(0.6);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const fit = () => setScale(el.clientWidth / PAGE_W);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <Box
      ref={wrapRef}
      dir="ltr"
      className="relative w-full overflow-hidden border border-line"
      style={{ height: PAGE_H * scale }}
    >
      <Box
        as="iframe"
        title={t("previewTitle")}
        sandbox=""
        srcDoc={certificateHtml(cert, { t, locale })}
        className="absolute left-0 top-0 border-0"
        style={{ width: PAGE_W, height: PAGE_H, transform: `scale(${scale})`, transformOrigin: "0 0" }}
      />
    </Box>
  );
}

/**
 * `endpoint` is where the document is read: the learner's own
 * (`/api/learner/certificates`, default) or the admin's
 * (`/api/admin/certificates`, any certificate in the organization). Both
 * return the same payload, so the preview is the same document either way.
 */
export function CertificatePrintView({ certificateId, open, onClose, endpoint = "/api/learner/certificates" }) {
  const t = useTranslations("progress.print");
  const [cert, setCert] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!certificateId || !open) return;
    setCert(null);
    setError(null);
    setLoading(true);
    apiClient(`${endpoint}/${certificateId}`)
      .then((d) => setCert(d.certificate))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [certificateId, open, endpoint]);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{cert ? documentContent(cert, docT, DOC_LOCALE).label : t("dialogFallbackTitle")}</DialogTitle>
        </DialogHeader>

        {loading && (
          <Box className="space-y-4 py-2">
            <Skeleton className="h-6 w-40 mx-auto" />
            <Skeleton className="h-8 w-64 mx-auto" />
            <Skeleton className="h-32 w-full" />
          </Box>
        )}

        {!loading && error && (
          <Box className="py-8 text-center">
            <Text as="p" className="text-error text-sm">{error}</Text>
          </Box>
        )}

        {!loading && cert?.isRevoked && (
          <Box className="border border-danger/30 bg-danger/10 px-3 py-2" role="status">
            <Text as="p" className="text-[12.5px] text-danger">
              {t("revokedNote")}
            </Text>
          </Box>
        )}

        {!loading && cert && <CertificatePreview cert={cert} t={docT} locale={DOC_LOCALE} />}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("close")}</Button>
          <Button
            disabled={!cert}
            onClick={() => cert && printCertificate(cert, docT, DOC_LOCALE)}
            className="gap-1.5 bg-navy hover:bg-navy-soft text-paper"
          >
            <Download className="h-4 w-4" />
            {t("downloadPdf")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
