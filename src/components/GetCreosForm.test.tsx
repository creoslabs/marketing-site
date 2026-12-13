import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// The early-access form: what it sends, what a visitor is told, and what it counts.
const capture = vi.fn();
vi.mock("posthog-js", () => ({ default: { capture: (...a: unknown[]) => capture(...a) } }));

import { GetCreosForm } from "./GetCreosForm";

const gtag = vi.fn();
const fetchMock = vi.fn();

beforeEach(() => {
  capture.mockReset();
  gtag.mockReset();
  fetchMock.mockReset();
  (window as unknown as { gtag: unknown }).gtag = gtag;
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const submit = async (email: string) => {
  render(<GetCreosForm />);
  await userEvent.type(screen.getByLabelText("Email address"), email);
  await userEvent.click(screen.getByRole("button", { name: /request access/i }));
};

describe("the early-access form", () => {
  it("sends the email, says the visitor is on the list, and counts one request without the email", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
    await submit("jo@example.com");
    await screen.findByRole("status");
    expect(screen.getByRole("status").textContent).toMatch(/on the list/i);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/waitlist");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ email: "jo@example.com" });

    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith("waitlist_requested", { source: window.location.pathname });
    expect(gtag).toHaveBeenCalledWith("event", "generate_lead", { method: "early_access_form", source: window.location.pathname });
    // Nothing that was typed leaves the page in a tracking call.
    expect(JSON.stringify([capture.mock.calls, gtag.mock.calls])).not.toContain("jo@example.com");
  });

  it("shows the server's message and counts nothing when the request is refused", async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: "Enter a valid email address." }) });
    await submit("jo@example.com");
    expect((await screen.findByRole("alert")).textContent).toBe("Enter a valid email address.");
    expect(capture).not.toHaveBeenCalled();
    expect(gtag).not.toHaveBeenCalled();
  });

  it("says something went wrong when the network fails, keeps the form, and counts nothing", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    await submit("jo@example.com");
    expect((await screen.findByRole("alert")).textContent).toMatch(/something went wrong/i);
    expect(screen.getByLabelText("Email address")).toBeTruthy();
    expect(capture).not.toHaveBeenCalled();
  });

  it("cannot be sent twice while it is sending", async () => {
    let finish: (v: unknown) => void = () => {};
    fetchMock.mockReturnValue(new Promise((r) => (finish = r)));
    await submit("jo@example.com");
    const button = screen.getByRole("button") as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(true));
    expect(button.textContent).toMatch(/sending/i);
    finish({ ok: true, json: async () => ({ ok: true }) });
    await screen.findByRole("status");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("still works where Google Analytics has not loaded", async () => {
    delete (window as unknown as { gtag?: unknown }).gtag;
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
    await submit("jo@example.com");
    await screen.findByRole("status");
    expect(capture).toHaveBeenCalledTimes(1);
  });
});
