import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import messages from "@/messages/en/adminLibrary.json";

vi.mock("@/hooks/use-permissions", () => ({ usePermissions: () => ({ can: () => true }) }));
const decide = vi.fn().mockResolvedValue({ request: {} });
const fetchList = vi.fn();
vi.mock("@/services/api/due-date-extensions-api", () => ({
  fetchExtensionRequests: (...a) => fetchList(...a),
  decideExtensionRequest: (...a) => decide(...a),
}));
vi.mock("next/link", () => ({ default: ({ children, href }) => <a href={href}>{children}</a> }));

import { MoreTimeRequests, MoreTimeRequestsPanel } from "./more-time-requests";

const row = {
  id: 4, status: "pending", reason: "I was on leave for two weeks", requested_at: "2026-12-05T10:00:00Z",
  decided_at: null, decided_by_name: null, decision_note: null,
  learner: { id: 9, name: "Asha Rao", email: "a@x.invalid", department: "Ops" },
  course: { id: 3, public_id: "u3", name: "Fire Safety" },
  due_date_at_request: "2026-12-01", current_due_date: "2026-12-01", new_due_date: null,
  progress_pct: 40, requests_used: 1, requests_limit: 2,
};
const wrap = (ui) => render(<NextIntlClientProvider locale="en" messages={messages}>{ui}</NextIntlClientProvider>);

beforeEach(() => { decide.mockClear(); fetchList.mockReset(); });

describe("MoreTimeRequests", () => {
  it("approve stays disabled until a future date is chosen", async () => {
    fetchList.mockResolvedValue({ requests: [row], total: 1, counts: { pending: 1, approved: 0, declined: 0 } });
    wrap(<MoreTimeRequests />);
    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
    const confirm = screen.getByRole("button", { name: "Approve and set date" });
    expect(confirm).toBeDisabled();
    const d = new Date(); const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    fireEvent.change(screen.getByLabelText("New due date"), { target: { value: today } });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText("New due date"), { target: { value: "2099-01-01" } });
    expect(confirm).not.toBeDisabled();
  });

  it("decline sends a null note when it is blank", async () => {
    fetchList.mockResolvedValue({ requests: [row], total: 1, counts: { pending: 1, approved: 0, declined: 0 } });
    wrap(<MoreTimeRequests />);
    fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
    fireEvent.change(screen.getByLabelText("Note to the learner (optional)"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Decline request" }));
    await waitFor(() => expect(decide).toHaveBeenCalledWith(4, { approve: false, dueDate: null, note: null }));
  });

  it("says so when nothing is waiting", async () => {
    fetchList.mockResolvedValue({ requests: [], total: 0, counts: { pending: 0, approved: 0, declined: 0 } });
    wrap(<MoreTimeRequests />);
    expect(await screen.findByText("No requests waiting.")).toBeInTheDocument();
  });

  it("the dashboard panel renders nothing with nothing pending", async () => {
    fetchList.mockResolvedValue({ requests: [], total: 0, counts: { pending: 0, approved: 0, declined: 0 } });
    const { container } = wrap(<MoreTimeRequestsPanel />);
    await waitFor(() => expect(fetchList).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});
