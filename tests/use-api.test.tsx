import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { attempt, useApi } from "@/lib/api/hooks";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("useApi", () => {
  it("loads, reloads and follows its inputs", async () => {
    const load = vi.fn((id: string) => Promise.resolve(`data for ${id}`));
    const { result, rerender } = renderHook(({ id }) => useApi(() => load(id), [id]), { initialProps: { id: "a" } });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.data).toBe("data for a"));
    expect(result.current.loading).toBe(false);

    rerender({ id: "b" });
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBe("data for a");
    await waitFor(() => expect(result.current.data).toBe("data for b"));

    act(() => result.current.reload());
    await waitFor(() => expect(load).toHaveBeenCalledTimes(3));
    expect(load).toHaveBeenLastCalledWith("b");
  });

  it("ignores an older answer that arrives after a newer one", async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const answers = [first, second];
    const { result, rerender } = renderHook(({ id }) => useApi(() => answers[id]!.promise, [id]), { initialProps: { id: 0 } });
    rerender({ id: 1 });
    await act(async () => second.resolve("new"));
    await act(async () => first.resolve("old"));
    expect(result.current.data).toBe("new");
  });

  it("keeps the last data when a reload fails and shows the API's message", async () => {
    let fail = false;
    const { result } = renderHook(() =>
      useApi(() => (fail ? Promise.reject(new ApiError(503, "database_unavailable", "The database is unavailable.")) : Promise.resolve(42)), []),
    );
    await waitFor(() => expect(result.current.data).toBe(42));
    fail = true;
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.error).toBe("The database is unavailable."));
    expect(result.current.data).toBe(42);
  });
});

describe("attempt", () => {
  it("turns a result into an outcome and never throws", async () => {
    const after = vi.fn();
    await expect(attempt(() => Promise.resolve({ number: "STL-1" }), (r) => `Started ${r.number}.`, after)).resolves.toEqual({ ok: true, message: "Started STL-1." });
    expect(after).toHaveBeenCalledWith({ number: "STL-1" });
    await expect(attempt(() => Promise.reject(new ApiError(409, "nothing_to_settle", "Nothing eligible.")), "x")).resolves.toEqual({ ok: false, error: "Nothing eligible." });
  });
});
