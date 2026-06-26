import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "../src/ui/Button";
import { Dialog } from "../src/ui/Dialog";
import { Input } from "../src/ui/Input";
import { Select } from "../src/ui/Select";

// Polyfill PointerEvent and hasPointerCapture for jsdom (needed by motion/react
// and Radix UI pointer gesture handling).
beforeAll(() => {
  if (typeof globalThis.PointerEvent === "undefined") {
    class MockPointerEvent extends Event {
      pointerId = 1;
      pointerType = "mouse";
      isPrimary = true;
      clientX = 0;
      clientY = 0;
      button = 0;
      constructor(type: string, opts?: EventInit) {
        super(type, opts);
      }
    }
    globalThis.PointerEvent = MockPointerEvent as unknown as typeof PointerEvent;
  }
  if (
    typeof Element !== "undefined" &&
    !Element.prototype.hasPointerCapture
  ) {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
  }
});

afterEach(cleanup);

describe("Button keyboard accessibility", () => {
  it("can be triggered with Enter key", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    render(<Button onClick={handleClick}>Submit</Button>);
    
    const button = screen.getByRole("button", { name: /submit/i });
    button.focus();
    await user.keyboard("{Enter}");
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("can be triggered with Space key", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    render(<Button onClick={handleClick}>Submit</Button>);
    
    const button = screen.getByRole("button", { name: /submit/i });
    button.focus();
    await user.keyboard(" ");
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("is focusable", () => {
    render(<Button>Focus me</Button>);
    const button = screen.getByRole("button", { name: /focus me/i });
    button.focus();
    expect(document.activeElement).toBe(button);
  });
});

describe("Input keyboard accessibility", () => {
  it("can be focused and typed into", async () => {
    const user = userEvent.setup();
    render(<Input placeholder="Enter name" />);
    
    const input = screen.getByPlaceholderText("Enter name");
    await user.click(input);
    await user.keyboard("John Doe");
    expect(input).toHaveValue("John Doe");
  });
});

describe("Select keyboard accessibility", () => {
  const options = [
    { value: "a", label: "Option A" },
    { value: "b", label: "Option B" },
    { value: "c", label: "Option C" },
  ];

  it("renders a trigger combobox with placeholder text that opens dropdown on click", async () => {
    const user = userEvent.setup();
    render(<Select options={options} placeholder="Pick one" />);
    
    // Radix Select trigger renders with role="combobox" and the placeholder text
    const trigger = screen.getByRole("combobox");
    expect(trigger).toBeInTheDocument();
    expect(trigger).toHaveTextContent("Pick one");
    
    // Click opens the dropdown — Radix auto-focuses the first option
    await user.click(trigger);
    expect(screen.getByRole("option", { name: /option a/i })).toBeInTheDocument();
  });

  it("calls onValueChange when an option is selected", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    render(<Select options={options} placeholder="Pick one" onValueChange={handleChange} />);
    
    // Click trigger to open dropdown
    const trigger = screen.getByRole("combobox");
    await user.click(trigger);
    
    // Radix renders options via Portal; find them in the document
    const optionA = screen.getByText("Option A");
    expect(optionA).toBeInTheDocument();
    
    await user.click(optionA);
    expect(handleChange).toHaveBeenCalledWith("a");
  });
});
describe("Dialog keyboard accessibility", () => {
  it("closes on Escape key", async () => {
    const user = userEvent.setup();
    const handleOpenChange = vi.fn();
    render(
      <Dialog open={true} onOpenChange={handleOpenChange}>
        <div>Dialog content</div>
      </Dialog>
    );
    
    await user.keyboard("{Escape}");
    expect(handleOpenChange).toHaveBeenCalledWith(false);
  });

  it("renders with accessible close button", () => {
    render(
      <Dialog open={true} onOpenChange={() => {}}>
        <div>Content</div>
      </Dialog>
    );
    const closeButton = screen.getByLabelText("Close");
    expect(closeButton).toBeInTheDocument();
  });
});

describe("Button disabled state keyboard", () => {
  it("does not trigger onClick when disabled and Enter pressed", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    render(<Button disabled onClick={handleClick}>Submit</Button>);
    
    const button = screen.getByRole("button", { name: /submit/i });
    await user.keyboard("{Enter}");
    expect(handleClick).not.toHaveBeenCalled();
  });
});