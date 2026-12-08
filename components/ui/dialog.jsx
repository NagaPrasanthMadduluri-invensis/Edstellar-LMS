"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

// True when the popup is flush (p-0) and its header and footer bring their own padding.
const FlushContext = React.createContext(false)

function Dialog({
  ...props
}) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({
  ...props
}) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({
  ...props
}) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({
  ...props
}) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({
  className,
  ...props
}) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props} />
  );
}

/**
 * The dialog is centred with -translate-y-1/2, so a form taller than the
 * viewport used to extend past both the top and the bottom edge with no way to
 * reach either — the Save button simply was not on screen. Twenty call sites
 * set their own `max-h-[90vh]`; the other twenty did not, and each was one long
 * form away from the same bug.
 *
 * Capping height here fixes all of them at once, and a call site that sets its
 * own max-h still wins through `cn`. `dvh` rather than `vh` because mobile
 * browser chrome makes `vh` taller than the space actually visible.
 *
 * Phones (2026-12-08): the grid track is `minmax(0,1fr)`, because a grid
 * column otherwise grows to its widest child and one long line pushed every
 * Add course field past the right edge. The header and footer are sticky and
 * the close button is `fixed` (pinned to this translated box, not the page),
 * so the title, Close and Save stay on screen while a long form scrolls.
 */
function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}) {
  const flush = /(^|\s)p-0(\s|$)/.test(className || "")
  return (
    <DialogPortal>
      <DialogOverlay />
      <FlushContext.Provider value={flush}>
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "fixed top-1/2 left-1/2 z-50 grid grid-cols-[minmax(0,1fr)] max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className
        )}
        {...props}>
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button variant="ghost" className="fixed top-2 end-2 z-20 rounded-full bg-popover/90 shadow-xs backdrop-blur-sm" size="icon-sm" />
            }>
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
      </FlushContext.Provider>
    </DialogPortal>
  );
}

function DialogHeader({
  className,
  ...props
}) {
  const flush = React.useContext(FlushContext)
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        // Sticky into the popup's 1rem padding (top 0 when the popup is flush,
        // p-0), so scrolled text never shows above the title.
        "sticky z-10 flex flex-col gap-2",
        flush ? "top-0" : "-top-4 -mt-4 pt-4",
        // A plain header gets the popup's own fill so scrolled text does not
        // show through. A header that brings its own surface keeps it.
        !/surface-dark|\bbg-/.test(className || "") && "bg-popover pe-8 backdrop-blur-md",
        className
      )}
      {...props} />
  );
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}) {
  const flush = React.useContext(FlushContext)
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "sticky z-10 -mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted p-4 sm:flex-row sm:justify-end",
        flush ? "bottom-0" : "-bottom-4",
        className
      )}
      {...props}>
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  );
}

function DialogTitle({
  className,
  ...props
}) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("font-heading text-base leading-none font-medium", className)}
      {...props} />
  );
}

function DialogDescription({
  className,
  ...props
}) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props} />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
