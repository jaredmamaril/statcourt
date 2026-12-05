import { afterEach, describe, expect, it, vi } from "vitest";
import { shareInFlight } from "./share-in-flight";

afterEach(() => {
  vi.useRealTimers();
});

describe("shareInFlight", () => {
  it("shares one pending call per argument list", async () => {
    const load = vi.fn(async (page: number) => page * 10);
    const shared = shareInFlight(load);

    expect(await Promise.all([shared(1), shared(1), shared(2)])).toEqual([10, 10, 20]);
    expect(load).toHaveBeenCalledTimes(2);

    await shared(1);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("reuses a settled result for reuseForMs, unless reuseIf rejects it", async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => ({ isFallback: load.mock.calls.length === 1 }));
    const shared = shareInFlight(load, {
      reuseForMs: 1000,
      reuseIf: (result) => !result.isFallback,
    });

    expect(await shared()).toEqual({ isFallback: true });
    expect(await shared()).toEqual({ isFallback: false }); // fallback wasn't kept
    expect(await shared()).toEqual({ isFallback: false });
    expect(load).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(1000);
    await shared();
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("never keeps a failure", async () => {
    const load = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue("ok");
    const shared = shareInFlight(load, { reuseForMs: 1000 });

    await expect(shared()).rejects.toThrow("down");
    expect(await shared()).toBe("ok");
  });
});
