import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { App } from "../src/App";
import type { Todo } from "../src/api/todos";

const fetchMock = vi.fn<Parameters<typeof fetch>, ReturnType<typeof fetch>>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function todo(id: string, description: string, completed: boolean): Todo {
  return {
    id: `00000000-0000-4000-8000-${id.padStart(12, "0")}`,
    description,
    completed,
    createdAt: "2026-04-21T13:17:42.123Z",
    dueDate: null,
  };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe("App task status filter", () => {
  it("offers all three options, filters while preserving order, and shows the no-match message", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        todo("1", "Pending A", false),
        todo("2", "Completed B", true),
        todo("3", "Pending C", false),
      ]),
    );

    render(<App />);

    const filter = await screen.findByRole("combobox", {
      name: "Estado de tareas",
    });
    expect(within(filter).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Todas",
      "Pendientes",
      "Completadas",
    ]);
    expect((filter as HTMLSelectElement).value).toBe("all");
    await screen.findByText("Pending A");
    expect(screen.getByText("Completed B")).not.toBeNull();
    expect(screen.getByText("Pending C")).not.toBeNull();

    fireEvent.change(filter, { target: { value: "pending" } });
    await waitFor(() => {
      expect(
        screen
          .getAllByTestId("todo-item")
          .map((item) => item.querySelector(".todo-item__description")?.textContent),
      ).toEqual(["Pending A", "Pending C"]);
    });
    expect(screen.queryByText("Completed B")).toBeNull();

    fireEvent.change(filter, { target: { value: "completed" } });
    expect(await screen.findByText("Completed B")).not.toBeNull();
    expect(screen.queryByText("Pending A")).toBeNull();

    fireEvent.change(filter, { target: { value: "pending" } });
    expect(await screen.findByText("Pending A")).not.toBeNull();
  });

  it("shows the no-match message when a populated list has no tasks for the selected status", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([todo("1", "Already done", true)]));

    render(<App />);
    const filter = await screen.findByRole("combobox", {
      name: "Estado de tareas",
    });

    fireEvent.change(filter, { target: { value: "pending" } });

    expect(await screen.findByText("No hay tareas para este estado")).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
