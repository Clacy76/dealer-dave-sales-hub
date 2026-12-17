import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VehicleCarfaxReports } from "./VehicleCarfaxReports";
import { CARFAX_MAX_BYTES } from "@/lib/inventory/carfax";

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  sign: vi.fn(),
  download: vi.fn(),
  reports: vi.fn(),
  insert: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: mocks.getUser },
    storage: { from: () => ({ upload: mocks.upload, remove: mocks.remove, createSignedUrl: mocks.sign, download: mocks.download }) },
    from: () => ({
      insert: mocks.insert,
      select: () => ({ eq: () => ({ order: mocks.reports }) }),
    }),
  },
}));

const vehicle = {
  id: "vehicle-1",
  dealership_id: "dealer-1",
  condition: "used",
  year: 2022,
  make: "Honda",
  model: "Accord",
  trim_level: "EX",
  stock_number: "U100",
  vin: "1HGCV1F30NA000000",
};

function mount(condition = "used") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={client}><VehicleCarfaxReports vehicle={{ ...vehicle, condition }} canEdit /></QueryClientProvider>);
}

function pdf(name = "carfax.pdf", size = 1024) {
  const file = new File([new Uint8Array(size).fill(32)], name, { type: "application/pdf" });
  Object.defineProperty(file, "size", { value: size });
  file.slice = () => ({ arrayBuffer: async () => new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]).buffer }) as Blob;
  return file;
}

beforeEach(() => {
  mocks.upload.mockResolvedValue({ error: null });
  mocks.remove.mockResolvedValue({ error: null });
  mocks.insert.mockResolvedValue({ error: null });
  mocks.getUser.mockResolvedValue({ data: { user: { id: "staff-1" } }, error: null });
  mocks.reports.mockResolvedValue({ data: [], error: null });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("private CARFAX downloads", () => {
  function report() {
    mocks.reports.mockResolvedValue({ data: [{ id: "report-1", storage_path: "dealer-1/vehicle-1/report.pdf", original_file_name: "report.pdf", created_at: "2026-12-17T00:00:00Z", file_size: 100 }], error: null });
  }
  it("downloads through current-user storage permissions without issuing a bearer link", async () => {
    report();
    const tab = { opener: {}, location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:private-report");
    const blob = new Blob(["%PDF-1.7"], { type: "application/pdf" });
    mocks.download.mockResolvedValue({ data: blob, error: null });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "View PDF" }));
    await waitFor(() => expect(tab.location.href).toBe("blob:private-report"));
    expect(mocks.download).toHaveBeenCalledWith("dealer-1/vehicle-1/report.pdf");
    expect(create).toHaveBeenCalledWith(blob);
    expect(tab.opener).toBeNull();
    expect(mocks.sign).not.toHaveBeenCalled();
  });
  it("does not display bytes when current membership no longer permits downloading", async () => {
    report();
    const tab = { opener: {}, location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    const create = vi.spyOn(URL, "createObjectURL");
    mocks.download.mockResolvedValue({ data: null, error: { message: "Access denied" } });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "View PDF" }));
    await waitFor(() => expect(tab.close).toHaveBeenCalledOnce());
    expect(create).not.toHaveBeenCalled();
    expect(tab.location.href).toBe("");
    expect(mocks.sign).not.toHaveBeenCalled();
  });
  it("closes a pending tab and discards late bytes after the view unmounts", async () => {
    report();
    const tab = { opener: {}, location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    const create = vi.spyOn(URL, "createObjectURL");
    let finish!: (result: { data: Blob; error: null }) => void;
    mocks.download.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const view = mount();
    fireEvent.click(await screen.findByRole("button", { name: "View PDF" }));
    view.unmount();
    expect(tab.close).toHaveBeenCalledOnce();
    await act(async () => finish({ data: new Blob(["%PDF"]), error: null }));
    expect(create).not.toHaveBeenCalled();
    expect(tab.location.href).toBe("");
  });
  it("revokes allocated bytes when navigating the reserved tab fails", async () => {
    report();
    const tab = { opener: {}, location: { set href(_value: string) { throw new Error("Closed tab"); } }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:failed-report");
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    mocks.download.mockResolvedValue({ data: new Blob(["%PDF"]), error: null });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "View PDF" }));
    await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:failed-report"));
  });
  it("downloads locally when the browser blocks the new tab", async () => {
    report();
    vi.spyOn(window, "open").mockReturnValue(null);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:download-report");
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.href).toBe("blob:download-report");
      expect(this.download).toBe("carfax.pdf");
    });
    mocks.download.mockResolvedValue({ data: new Blob(["%PDF"]), error: null });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "View PDF" }));
    await waitFor(() => expect(click).toHaveBeenCalledOnce());
  });
});

describe("vehicle CARFAX uploads", () => {
  it("uploads one validated PDF with dealership, vehicle and uploader binding", async () => {
    mount();
    fireEvent.change(await screen.findByLabelText("Upload CARFAX PDF"), { target: { files: [pdf()] } });
    await waitFor(() => expect(mocks.insert).toHaveBeenCalledOnce());
    expect(mocks.upload).toHaveBeenCalledOnce();
    const [path, , options] = mocks.upload.mock.calls[0]!;
    expect(path).toMatch(/^dealer-1\/vehicle-1\/[0-9a-f-]+\.pdf$/);
    expect(options).toEqual({ contentType: "application/pdf", upsert: false });
    expect(mocks.insert.mock.calls[0]![0]).toMatchObject({ dealership_id: "dealer-1", vehicle_id: "vehicle-1", storage_path: path, uploaded_by: "staff-1", file_size: 1024 });
  });

  it("does not upload a file over 20 MB", async () => {
    mount();
    fireEvent.change(await screen.findByLabelText("Upload CARFAX PDF"), { target: { files: [pdf("large.pdf", CARFAX_MAX_BYTES + 1)] } });
    await waitFor(() => expect(screen.getByLabelText("Upload CARFAX PDF")).not.toBeDisabled());
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("does not offer uploads for a new vehicle", () => {
    mount("new");
    expect(screen.queryByLabelText("Upload CARFAX PDF")).toBeNull();
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});
