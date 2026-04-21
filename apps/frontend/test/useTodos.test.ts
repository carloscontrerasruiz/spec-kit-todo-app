import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useTodos } from "../src/hooks/useTodos";
import type { Todo } from "../src/api/todos";

// useTodos talks to the backend via the module-level `request` helper in
// src/api/todos.ts, which calls global fetch(). We mock fetch directly so
// the hook is exercised exactly as it runs in the browser, end-to-end
// through the api wrappers.

function jsonResponse(status: number, body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

const fetchMock = vi.fn<Parameters<typeof fetch>, ReturnType<typeof fetch>>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function seeded(): Todo[] {
  return [
    {
      id: "00000000-0000-4000-8000-000000000001",
      description: "Buy milk",
      completed: false,
      createdAt: "2026-04-21T13:17:42.123Z",
      dueDate: null,
    },
  ];
}

describe("useTodos", () => {
  it("loads an empty list on mount", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, []));

    const { result } = renderHook(() => useTodos());

    await waitFor(() => {
      expect(result.current.status).toBe("ready");
    });
    expect(result.current.todos).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it("loads a populated list on mount", async () => {
    const initial = seeded();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, initial));

    const { result } = renderHook(() => useTodos());

    await waitFor(() => {
      expect(result.current.status).toBe("ready");
    });
    expect(result.current.todos).toHaveLength(1);
    expect(result.current.todos[0]!.description).toBe("Buy milk");
  });

  it("optimistic create: temp id is swapped for the server id on success", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, []));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(201, {
        id: "00000000-0000-4000-8000-00000000dead",
        description: "Write tests",
        completed: false,
        createdAt: "2026-04-22T10:00:00.000Z",
        dueDate: null,
      }),
    );

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));

    await act(async () => {
      await result.current.create("Write tests");
    });

    expect(result.current.todos).toHaveLength(1);
    expect(result.current.todos[0]!.id).toBe(
      "00000000-0000-4000-8000-00000000dead",
    );
    expect(result.current.todos[0]!.description).toBe("Write tests");
    expect(result.current.error).toBeNull();
  });

  it("optimistic create: rolls back and surfaces error when the server returns 500", async () => {
    const initial = seeded();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, initial));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(500, {
        error: { code: "INTERNAL_ERROR", message: "boom" },
      }),
    );

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.todos).toHaveLength(1);

    await act(async () => {
      await expect(result.current.create("Will fail")).rejects.toMatchObject({
        code: "INTERNAL_ERROR",
      });
    });

    // Post-rollback, the list matches the pre-action state (seeded todo
    // only — the optimistic entry is removed).
    expect(result.current.todos).toHaveLength(1);
    expect(result.current.todos[0]!.description).toBe("Buy milk");
    expect(result.current.error?.code).toBe("INTERNAL_ERROR");
    expect(result.current.error?.message).toBe("boom");
  });

  it("trims description and skips the network call for whitespace-only input", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, []));

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));

    await act(async () => {
      await result.current.create("   \t   ");
    });

    expect(result.current.todos).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("optimistic toggle: flips completed and reconciles with the server echo on success", async () => {
    const initial = seeded();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, initial));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { ...initial[0]!, completed: true }),
    );

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.todos[0]!.completed).toBe(false);

    await act(async () => {
      await result.current.toggleComplete(initial[0]!.id, true);
    });

    expect(result.current.todos).toHaveLength(1);
    expect(result.current.todos[0]!.completed).toBe(true);
    expect(result.current.error).toBeNull();

    // The PATCH call was issued with the right body + method.
    const patchCall = fetchMock.mock.calls[1]!;
    const patchInit = patchCall[1] as RequestInit;
    expect(patchInit.method).toBe("PATCH");
    expect(patchInit.body).toBe(JSON.stringify({ completed: true }));
  });

  it("optimistic toggle: rolls back to previous completed state when the server returns 500", async () => {
    const initial = seeded();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, initial));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(500, {
        error: { code: "INTERNAL_ERROR", message: "boom" },
      }),
    );

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.todos[0]!.completed).toBe(false);

    await act(async () => {
      await expect(
        result.current.toggleComplete(initial[0]!.id, true),
      ).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    });

    // Post-rollback, the todo is back to its pre-toggle completion state.
    expect(result.current.todos[0]!.completed).toBe(false);
    expect(result.current.error?.code).toBe("INTERNAL_ERROR");
    expect(result.current.error?.message).toBe("boom");
  });

  // T052 (US4): due-date flows cover create-with-dueDate happy path,
  // setDueDate set/clear optimistic success, setDueDate rollback on
  // VALIDATION_ERROR, and create rollback when the server rejects a
  // dueDate value per FR-024 / FR-014.

  it("optimistic create-with-dueDate: sends dueDate and echoes server value on success", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, []));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(201, {
        id: "00000000-0000-4000-8000-0000000000c1",
        description: "Dentist",
        completed: false,
        createdAt: "2026-04-22T10:00:00.000Z",
        dueDate: "2026-04-30",
      }),
    );

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));

    await act(async () => {
      await result.current.create("Dentist", "2026-04-30");
    });

    expect(result.current.todos).toHaveLength(1);
    expect(result.current.todos[0]!.dueDate).toBe("2026-04-30");
    expect(result.current.error).toBeNull();

    const postCall = fetchMock.mock.calls[1]!;
    const postInit = postCall[1] as RequestInit;
    expect(postInit.method).toBe("POST");
    expect(postInit.body).toBe(
      JSON.stringify({ description: "Dentist", dueDate: "2026-04-30" }),
    );
  });

  it("optimistic setDueDate: updates the field and reconciles with the server echo", async () => {
    const initial = seeded();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, initial));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { ...initial[0]!, dueDate: "2026-05-15" }),
    );

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.todos[0]!.dueDate).toBeNull();

    await act(async () => {
      await result.current.setDueDate(initial[0]!.id, "2026-05-15");
    });

    expect(result.current.todos[0]!.dueDate).toBe("2026-05-15");
    expect(result.current.error).toBeNull();

    const patchCall = fetchMock.mock.calls[1]!;
    const patchInit = patchCall[1] as RequestInit;
    expect(patchInit.method).toBe("PATCH");
    expect(patchInit.body).toBe(JSON.stringify({ dueDate: "2026-05-15" }));
  });

  it("optimistic setDueDate: clearing to null round-trips through the server", async () => {
    const seedWithDate: Todo[] = [
      {
        id: "00000000-0000-4000-8000-0000000000c2",
        description: "Scheduled",
        completed: false,
        createdAt: "2026-04-21T13:17:42.123Z",
        dueDate: "2026-05-15",
      },
    ];
    fetchMock.mockResolvedValueOnce(jsonResponse(200, seedWithDate));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { ...seedWithDate[0]!, dueDate: null }),
    );

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.todos[0]!.dueDate).toBe("2026-05-15");

    await act(async () => {
      await result.current.setDueDate(seedWithDate[0]!.id, null);
    });

    expect(result.current.todos[0]!.dueDate).toBeNull();
    expect(result.current.error).toBeNull();

    const patchCall = fetchMock.mock.calls[1]!;
    const patchInit = patchCall[1] as RequestInit;
    expect(patchInit.body).toBe(JSON.stringify({ dueDate: null }));
  });

  it("optimistic setDueDate: rolls back on 400 VALIDATION_ERROR and surfaces the error", async () => {
    const initial = seeded();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, initial));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(400, {
        error: {
          code: "VALIDATION_ERROR",
          message: "dueDate is not a valid calendar date",
          details: { field: "dueDate" },
        },
      }),
    );

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.todos[0]!.dueDate).toBeNull();

    await act(async () => {
      await expect(
        result.current.setDueDate(initial[0]!.id, "2026-02-30"),
      ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    });

    // Post-rollback, dueDate is back to null.
    expect(result.current.todos[0]!.dueDate).toBeNull();
    expect(result.current.error?.code).toBe("VALIDATION_ERROR");
    expect(result.current.error?.details?.field).toBe("dueDate");
  });

  it("optimistic create: rolls back when the server rejects an invalid dueDate", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, []));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(400, {
        error: {
          code: "VALIDATION_ERROR",
          message: "dueDate is not a valid calendar date",
          details: { field: "dueDate" },
        },
      }),
    );

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));

    await act(async () => {
      await expect(
        result.current.create("Fake day", "2026-02-30"),
      ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    });

    expect(result.current.todos).toEqual([]);
    expect(result.current.error?.code).toBe("VALIDATION_ERROR");
    expect(result.current.error?.details?.field).toBe("dueDate");
  });

  // T059 (US3): optimistic-delete flows cover (a) success where the list
  // shrinks (and on deleting the last todo the list is empty so App.tsx
  // will render EmptyState), and (b) rollback on 500 where the removed
  // todo reappears and the error is surfaced via state.error per FR-014.

  it("optimistic remove: drops the row and issues DELETE; empties the list when it was the last one", async () => {
    const initial = seeded();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, initial));
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.todos).toHaveLength(1);

    await act(async () => {
      await result.current.remove(initial[0]!.id);
    });

    expect(result.current.todos).toEqual([]);
    expect(result.current.error).toBeNull();

    const deleteCall = fetchMock.mock.calls[1]!;
    const deleteInit = deleteCall[1] as RequestInit;
    expect(deleteInit.method).toBe("DELETE");
    expect(deleteCall[0]).toMatch(
      new RegExp(`/todos/${initial[0]!.id}$`),
    );
  });

  // T064 (Phase 7): regression for the concurrent-action scenario from
  // spec.md §Edge Cases — firing toggleComplete and remove back-to-back
  // on the same id must settle in a single consistent end state
  // ("removed") with no surfaced error, even if the toggle's server
  // response arrives after the delete. Backed by the pendingRemovalsRef
  // guard in useTodos (T063).

  it("concurrent toggle + remove on the same id: delete wins with no error", async () => {
    const initial = seeded();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, initial));

    // Hold the PATCH (toggle) until after the DELETE has settled so we
    // exercise the "late server response on a deleted row" path.
    let resolveToggle: ((value: Response) => void) | undefined;
    const togglePromise = new Promise<Response>((resolve) => {
      resolveToggle = resolve;
    });
    fetchMock.mockImplementationOnce(() => togglePromise);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.todos).toHaveLength(1);

    await act(async () => {
      // Fire toggle (will hang) and remove back-to-back. The toggle
      // handler should see pendingRemovalsRef has id and swallow its
      // late response without surfacing an error.
      const togglePending = result.current.toggleComplete(
        initial[0]!.id,
        true,
      );
      await result.current.remove(initial[0]!.id);
      resolveToggle!(
        jsonResponse(200, { ...initial[0]!, completed: true }),
      );
      await togglePending;
    });

    expect(result.current.todos).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  // T064 (Phase 7): also guard the symmetric path — if the toggle is
  // fired after the delete has landed (row is gone from state), the
  // toggle must no-op without touching fetch or surfacing an error.
  it("toggleComplete after the row was removed is a no-op", async () => {
    const initial = seeded();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, initial));
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));

    await act(async () => {
      await result.current.remove(initial[0]!.id);
    });
    expect(result.current.todos).toEqual([]);

    await act(async () => {
      // Row is gone — toggle must not fire a PATCH or surface an error.
      await result.current.toggleComplete(initial[0]!.id, true);
    });

    // Only the initial GET + the DELETE should have been issued.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.error).toBeNull();
  });

  // T065 (Phase 7): `clearError` dismisses an inline optimistic-rollback
  // error without requiring another round-trip, so users can acknowledge
  // the message per FR-013 / SC-006.
  it("clearError dismisses a surfaced optimistic-rollback error", async () => {
    const initial = seeded();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, initial));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(500, {
        error: { code: "INTERNAL_ERROR", message: "boom" },
      }),
    );

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));

    await act(async () => {
      await expect(
        result.current.toggleComplete(initial[0]!.id, true),
      ).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    });
    expect(result.current.error?.code).toBe("INTERNAL_ERROR");

    await act(async () => {
      result.current.clearError();
    });

    expect(result.current.error).toBeNull();
    expect(result.current.status).toBe("ready");
    // List content is preserved — only the error banner went away.
    expect(result.current.todos).toHaveLength(1);
  });

  it("optimistic remove: rolls back on 500 so the deleted todo reappears and error surfaces", async () => {
    const initial: Todo[] = [
      {
        id: "00000000-0000-4000-8000-0000000000e1",
        description: "Keep",
        completed: false,
        createdAt: "2026-04-21T09:00:00.000Z",
        dueDate: null,
      },
      {
        id: "00000000-0000-4000-8000-0000000000e2",
        description: "Try to delete",
        completed: false,
        createdAt: "2026-04-21T10:00:00.000Z",
        dueDate: null,
      },
    ];
    fetchMock.mockResolvedValueOnce(jsonResponse(200, initial));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(500, {
        error: { code: "INTERNAL_ERROR", message: "boom" },
      }),
    );

    const { result } = renderHook(() => useTodos());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.todos).toHaveLength(2);

    await act(async () => {
      await expect(
        result.current.remove(initial[1]!.id),
      ).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    });

    // Post-rollback, both todos are present and order is preserved.
    expect(result.current.todos.map((t) => t.id)).toEqual([
      initial[0]!.id,
      initial[1]!.id,
    ]);
    expect(result.current.error?.code).toBe("INTERNAL_ERROR");
    expect(result.current.error?.message).toBe("boom");
  });
});
