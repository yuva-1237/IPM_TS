import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../app/providers/AuthProvider";
import { ToastProvider } from "../app/providers/ToastProvider";
import { AppRouter } from "../app/router/AppRouter";
import { ErrorState, EmptyState, StatusBadge } from "../components/ui/DesignSystem";
import { RegisterPetitionPage } from "../features/registration/RegisterPetitionPage";
import { categoriesApi } from "../services/endpoints";

function renderWithProviders(initialPath = "/login") {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialPath]}>
            <AppRouter />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe("JANASEVA AI Frontend Core Components & Workflows", () => {
  it("validates login form inputs and supports demo quick fill", async () => {
    const user = userEvent.setup();
    renderWithProviders("/login");

    await user.click(screen.getByRole("button", { name: /Sign In to Workspace/i }));
    expect(await screen.findByText(/Enter a valid official email address/i)).toBeInTheDocument();
    expect(await screen.findByText(/Password must be at least 6 characters/i)).toBeInTheDocument();

    await user.click(screen.getByText("Administrator"));
    const emailInput = screen.getByPlaceholderText("name@janaseva.demo") as HTMLInputElement;
    expect(emailInput.value).toBe("admin@janaseva.demo");
  });

  it("redirects unauthenticated users from protected dashboard to login", async () => {
    renderWithProviders("/dashboard");
    expect(await screen.findByText(/Authorized Staff Sign In/i)).toBeInTheDocument();
  });

  it("renders petition registration validation messages", async () => {
    vi.spyOn(categoriesApi, "list").mockResolvedValue([
      {
        id: "cat-1",
        name: "Land Records",
        description: "Patta",
        pending_threshold_days: 10,
        active: true,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
    ]);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const user = userEvent.setup();

    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <MemoryRouter>
            <RegisterPetitionPage />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    );

    await user.click(
      screen.getByRole("button", { name: /Submit & Generate Reference ID/i })
    );

    await waitFor(() => {
      expect(screen.getByText(/Petitioner name is required/i)).toBeInTheDocument();
      expect(screen.getByText(/Select a petition category/i)).toBeInTheDocument();
    });
  });

  it("renders error retry, empty state, and status badge feedback states", async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(
      <div>
        <ErrorState message="Backend unavailable" onRetry={onRetry} />
        <EmptyState title="No petitions" description="Register a petition to begin." />
        <StatusBadge status="Under Enquiry" />
      </div>
    );

    expect(screen.getByText("Backend unavailable")).toBeInTheDocument();
    expect(screen.getByText("No petitions")).toBeInTheDocument();
    expect(screen.getByText("Under Enquiry")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
