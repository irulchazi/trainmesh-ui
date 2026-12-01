import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { ActivityRow } from "../app/components/ui";
import { getDemoActivities } from "../app/lib/activities";

describe("ActivityRow", () => {
  it("links to the activity detail and shows its source device", () => {
    const activity = getDemoActivities(new Date("2026-09-29T12:00:00"))[0];
    render(<MemoryRouter><ActivityRow activity={activity} unit="km" /></MemoryRouter>);
    const link = screen.getByRole("link", { name: /Morning tempo run/ });
    expect(link).toHaveAttribute("href", "/activities/run-01");
    expect(screen.getByText(/Forerunner 965/)).toBeInTheDocument();
  });
});
