import { describe, expect, it } from "vitest";
import { savedWorkspaceOf, uploadWorkspace } from "./scope-cookie";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("savedWorkspaceOf", () => {
  it("reads the saved workspace among other cookies", () => {
    expect(savedWorkspaceOf(`signal-theme=dark; signal_client=${B}; other=1`)).toBe(B);
    expect(savedWorkspaceOf(`signal_client=${A}`)).toBe(A);
  });
  it("names none for a combined value, nothing saved, or a malformed value", () => {
    expect(savedWorkspaceOf("signal_client=all")).toBeNull();
    expect(savedWorkspaceOf("signal_client=none")).toBeNull();
    expect(savedWorkspaceOf("signal-theme=dark")).toBeNull();
    expect(savedWorkspaceOf("signal_client=%E0%A4%A")).toBeNull();
    expect(savedWorkspaceOf(`xsignal_client=${A}`)).toBeNull();
  });
});

describe("uploadWorkspace", () => {
  it("files under the workspace selected now when the page is older than the selection", () => {
    expect(uploadWorkspace({ shown: A, saved: B, inAddress: false, savedRejected: false })).toBe(B);
  });
  it("keeps the page's workspace when they agree or nothing is saved", () => {
    expect(uploadWorkspace({ shown: A, saved: A, inAddress: false, savedRejected: false })).toBe(A);
    expect(uploadWorkspace({ shown: A, saved: null, inAddress: false, savedRejected: false })).toBe(A);
  });
  it("follows the address when it chose the workspace", () => {
    expect(uploadWorkspace({ shown: A, saved: B, inAddress: true, savedRejected: false })).toBe(A);
  });
  it("keeps the page's workspace once the server has declined the saved one", () => {
    expect(uploadWorkspace({ shown: A, saved: B, inAddress: false, savedRejected: true })).toBe(A);
  });
});
