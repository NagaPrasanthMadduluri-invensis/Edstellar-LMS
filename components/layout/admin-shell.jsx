"use client";

import { PortalShell } from "@/components/layout/portal-shell";
import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { AdminPageGate } from "@/components/layout/admin-page-gate";

export function AdminShell({ user, children }) {
  return (
    <PortalShell user={user} sidebar={<AdminSidebar />}>
      {/* Marks the admin portal for the shared corner rule in globals.css
          (admin mobile pass, 2026-12-08). `contents` adds no box. */}
      <div data-portal="admin" className="contents">
        <AdminPageGate>{children}</AdminPageGate>
      </div>
    </PortalShell>
  );
}
