import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import courses from "@/messages/en/courses.json";
import { MoreTimeDialog } from "@/components/learner/more-time-dialog";
import { ApiError } from "@/lib/api-client";

const requestMoreTime = vi.fn();
vi.mock("@/services/api/due-date-extensions-api", () => ({ requestMoreTime: (...a) => requestMoreTime(...a) }));

const ext = { limit: 2, requestsUsed: 0, requestsLeft: 2, pending: false, canRequest: true };

function setup(props = {}) {
  const onSent = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={courses}>
      <MoreTimeDialog courseId="c1" courseName="Safety" extension={ext} open onOpenChange={onOpenChange} onSent={onSent} {...props} />
    </NextIntlClientProvider>,
  );
  return { onSent, onOpenChange };
}

beforeEach(() => requestMoreTime.mockReset());

describe("MoreTimeDialog", () => {
  it("tells the learner how many requests are left and keeps Send disabled under 10 characters", () => {
    setup();
    expect(screen.getByText("You have 2 requests left for this course.")).toBeInTheDocument();
    const send = screen.getByRole("button", { name: /Send request/ });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Why do you need more time?"), { target: { value: "too short" } });
    expect(send).toBeDisabled();
    expect(screen.getByText("Write at least 10 characters.")).toBeInTheDocument();
    expect(screen.getByTestId("more-time-counter")).toHaveTextContent("9 of 500 characters");
    fireEvent.change(screen.getByLabelText("Why do you need more time?"), { target: { value: "I was on leave for two weeks" } });
    expect(send).toBeEnabled();
  });

  it("sends the trimmed reason and hands the new history to the caller", async () => {
    const { onSent, onOpenChange } = setup();
    const history = { ...ext, pending: true, canRequest: false, requestsLeft: 1 };
    requestMoreTime.mockResolvedValueOnce({ extension: history });
    fireEvent.change(screen.getByLabelText("Why do you need more time?"), { target: { value: "  I was on leave for two weeks  " } });
    fireEvent.click(screen.getByRole("button", { name: /Send request/ }));
    await waitFor(() => expect(onSent).toHaveBeenCalledWith(history));
    expect(requestMoreTime).toHaveBeenCalledWith({ courseId: "c1", reason: "I was on leave for two weeks" });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("shows the server's message when the request is refused", async () => {
    const { onSent } = setup();
    requestMoreTime.mockRejectedValueOnce(new ApiError("You already have a request waiting.", 409));
    fireEvent.change(screen.getByLabelText("Why do you need more time?"), { target: { value: "I was on leave for two weeks" } });
    fireEvent.click(screen.getByRole("button", { name: /Send request/ }));
    expect(await screen.findByText("You already have a request waiting.")).toBeInTheDocument();
    expect(onSent).not.toHaveBeenCalled();
  });
});
