// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "../components/ui/dialog";
afterEach(cleanup);
describe("confirmation dialog", () => {
  it("exposes the action and confirms explicitly", () => {
    const confirm = vi.fn();
    render(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Confirm action"
        description="Revoke credential?"
        onConfirm={confirm}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Confirm action" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(confirm).toHaveBeenCalledOnce();
  });
});
