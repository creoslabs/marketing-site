import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { SiteFooter } from "./SiteFooter";

afterEach(cleanup);

describe("the site footer's account link", () => {
  for (const variant of ["product", "home"] as const) {
    it(`${variant}: a signed-in visitor is not shown "Open Signal" or "Open Outlier" (the header has it)`, () => {
      render(<SiteFooter variant={variant} product="signal" isLoggedIn />);
      expect(screen.queryByText(/open signal|open outlier/i)).toBeNull();
      expect(screen.queryByRole("link", { name: /^log in$/i })).toBeNull();
    });

    it(`${variant}: a signed-out visitor still has a way to log in`, () => {
      render(<SiteFooter variant={variant} product="signal" />);
      expect(screen.getByRole("link", { name: /^log in$/i })).toBeTruthy();
    });
  }

  it("the product footer still lists the products and the company and legal links", () => {
    render(<SiteFooter variant="product" product="signal" isLoggedIn />);
    for (const name of ["Outlier", "Signal", "About", "Insights", "Privacy Policy", "Terms of Use", "Cookie Notice"]) expect(screen.getAllByRole("link", { name }).length).toBeGreaterThan(0);
  });
});
