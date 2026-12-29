// This suite verifies accessible interactions for Lumora's reusable UI primitives.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";

// This group checks button actions and its loading state.
describe("UI primitives", () => {
  it("fires Button onClick and disables the control while loading", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Save changes</Button>);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onClick).toHaveBeenCalledOnce();
    rerender(<Button isLoading onClick={onClick}>Saving</Button>);
    expect(screen.getByRole("button", { name: "Saving" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Saving" })).toHaveAttribute("aria-busy", "true");
  });

  // This case checks labeled input typing and accessible validation messaging.
  it("connects Input labels and errors while accepting typed text", async () => {
    const user = userEvent.setup();
    render(<Input label="Email address" error="Enter a valid email" />);
    const input = screen.getByRole("textbox", { name: "Email address" });
    await user.type(input, "shopper@example.com");
    expect(input).toHaveValue("shopper@example.com");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Enter a valid email")).toBeVisible();
  });

  // This case checks that the Modal closes when Escape is pressed.
  it("calls Modal onClose after Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Modal open onClose={onClose} title="Confirm action">Continue with this change?</Modal>);
    expect(screen.getByRole("dialog", { name: "Confirm action" })).toBeVisible();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });
});
