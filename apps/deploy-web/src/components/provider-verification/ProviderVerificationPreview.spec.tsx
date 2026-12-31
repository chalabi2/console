import { afterEach, describe, expect, it, vi } from "vitest";

import { mockProviders } from "./providerVerification.mock";
import { ProviderVerificationPreview } from "./ProviderVerificationPreview";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe(ProviderVerificationPreview.name, () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the default provider eligibility result", () => {
    render(<ProviderVerificationPreview initialDataSource="scenarios" />);

    expect(screen.getByText((_, element) => element?.textContent === "2 eligible · 2 filtered")).toBeInTheDocument();
    expect(screen.getByText("Registered and reachable; operator claims are not independently verified.")).toBeInTheDocument();
    expect(screen.getByText("A physical audit, SLA, and the strongest ongoing compliance requirements apply.")).toBeInTheDocument();
  });

  it("moves between provider and active-lease verification views", async () => {
    const user = userEvent.setup();
    render(<ProviderVerificationPreview initialDataSource="scenarios" />);

    await user.click(screen.getByRole("tab", { name: /provider/i }));
    expect(screen.getByRole("heading", { name: "Atlas Cloud" })).toBeInTheDocument();
    expect(screen.getByText("Audit escrow lifecycle")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /active lease/i }));
    expect(screen.getByRole("heading", { name: "Deployment #741923" })).toBeInTheDocument();
    expect(screen.getByText(/provider network maintenance scheduled/i)).toBeInTheDocument();
    expect(screen.getByText("Persistent storage")).toBeInTheDocument();
    expect(screen.getByText("1+ qualified")).toBeInTheDocument();
  });

  it("shows a failed request once and lets the user switch to scenarios", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(new Response("unavailable", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ProviderVerificationPreview />);
    expect(await screen.findByText("Live state request returned 503")).toBeInTheDocument();
    expect(screen.getByText("Live testnet state is unavailable")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/aep86/provider-verification", { headers: { Accept: "application/json" } });
    await user.click(screen.getByRole("button", { name: "Open product scenarios" }));
    expect(screen.getByText("Product scenarios · typed review fixtures")).toBeInTheDocument();
    expect(screen.queryByText("Live testnet state is unavailable")).not.toBeInTheDocument();
    expect(screen.queryByText("Refresh")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("refreshes an empty feed without substituting scenario providers", async () => {
    const user = userEvent.setup();
    const feed = { chainId: "test-chain", moduleActive: false, observedAt: "2026-07-20T12:00:00Z", providers: [] };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(feed))
      .mockResolvedValueOnce(Response.json({ ...feed, moduleActive: true, providers: [mockProviders[1]] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ProviderVerificationPreview />);
    expect(screen.getByText("Reading AEP-86 testnet state")).toBeInTheDocument();
    expect(screen.getByText("AEP-86 testnet · on-chain provider state")).toBeInTheDocument();
    expect(await screen.findByText("Matching inactive")).toBeInTheDocument();
    expect(screen.getByText("test-chain · on-chain provider state")).toBeInTheDocument();
    expect(screen.queryByText("Atlas Cloud")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText("Matching active")).toBeInTheDocument();
    expect(screen.getAllByText("Atlas Cloud").length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("loads the live testnet feed", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ chainId: "aep-86", moduleActive: true, observedAt: "2026-07-20T12:00:00Z", providers: [mockProviders[0]] }), {
            status: 200
          })
      )
    );

    render(<ProviderVerificationPreview />);

    expect(await screen.findAllByText("Nebula Compute")).not.toHaveLength(0);
    expect(screen.getByText("Matching active")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /active lease/i }));
    expect(screen.getByRole("heading", { name: "No active lease is available" })).toBeInTheDocument();
  });
});
