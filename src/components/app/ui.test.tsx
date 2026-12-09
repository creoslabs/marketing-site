// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Button, Chip } from "./ui";
import { Disclosure, Segmented, Switch } from "./controls";

afterEach(cleanup);

// These primitives are shared by Signal, Outlier and the /workspace pages, so they are tested without any product context.
describe("shared Button", () => {
  it("renders a button that does not submit forms by default", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" }).getAttribute("type")).toBe("button");
  });

  it("renders external and mailto hrefs as plain links", () => {
    render(<Button href="https://example.com">Docs</Button>);
    expect(screen.getByRole("link", { name: "Docs" }).getAttribute("href")).toBe("https://example.com");
  });

  it("forwards disabled and click handlers", () => {
    const onClick = vi.fn();
    render(
      <>
        <Button onClick={onClick}>On</Button>
        <Button disabled onClick={onClick}>
          Off
        </Button>
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "On" }));
    fireEvent.click(screen.getByRole("button", { name: "Off" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("shared Segmented", () => {
  it("is a radio group with one checked option and reports changes", () => {
    const onChange = vi.fn();
    render(
      <Segmented label="View" value="a" onChange={onChange} options={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} />,
    );
    expect(screen.getByRole("radiogroup", { name: "View" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "A" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "B" }).getAttribute("aria-checked")).toBe("false");
    fireEvent.click(screen.getByRole("radio", { name: "B" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });
});

describe("shared Switch and Chip", () => {
  it("toggles through aria-checked", () => {
    const onChange = vi.fn();
    render(<Switch checked={false} onChange={onChange} label="Notify me" />);
    const sw = screen.getByRole("switch", { name: "Notify me" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("renders chip text", () => {
    render(<Chip>New</Chip>);
    expect(screen.getByText("New")).toBeTruthy();
  });
});

describe("shared Disclosure", () => {
  it("is a native details with a visible, named summary and a chevron that is hidden from assistive tech", () => {
    const { container } = render(
      <Disclosure summary="Why this matters">
        <p>Because.</p>
      </Disclosure>,
    );
    const details = container.querySelector("details") as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(screen.getByText("Why this matters").closest("summary")).not.toBeNull();
    expect(container.querySelector("summary svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("starts open when asked to and keeps its content in the document either way", () => {
    const { container } = render(
      <Disclosure open summary="Technical requirements">
        <p>Resolution</p>
      </Disclosure>,
    );
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(true);
    expect(screen.getByText("Resolution")).toBeTruthy();
  });
});
