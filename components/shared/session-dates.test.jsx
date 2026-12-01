import { describe, expect, it } from "vitest";
import { render as rtlRender, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import en from "../../messages/en/sessions.json";
import { DateChangeChip } from "./session-dates";

const render = (ui) =>
  rtlRender(ui, {
    wrapper: ({ children }) => (
      <NextIntlClientProvider locale="en" messages={en}>{children}</NextIntlClientProvider>
    ),
  });

describe("DateChangeChip", () => {
  it("says Postponed or Preponed, and nothing for an unmoved date", () => {
    const { rerender, container } = render(<DateChangeChip change="postponed" />);
    expect(screen.getByText("Postponed").className).toContain("chip-warning");
    rerender(<DateChangeChip change="preponed" />);
    expect(screen.getByText("Preponed").className).toContain("chip-progress");
    rerender(<DateChangeChip change={null} />);
    expect(container.textContent).toBe("");
  });

  it("is a solid light pill on a selected navy tab, so it stays readable", () => {
    render(<DateChangeChip change="postponed" onDark />);
    const chip = screen.getByText("Postponed");
    expect(chip.className).toContain("bg-white");
    expect(chip.className).toContain("text-warning");
    expect(chip.className).not.toContain("chip-warning");
  });
});
