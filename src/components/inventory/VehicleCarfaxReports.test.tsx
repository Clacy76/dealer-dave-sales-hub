import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VehicleCarfaxReports } from "./VehicleCarfaxReports";
import { CARFAX_MAX_BYTES } from "@/lib/inventory/carfax";

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  sign: vi.fn(),
  insert: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: mocks.getUser },
    storage: { from: () => ({ upload: mocks.upload, remove: mocks.remove, createSignedUrl: mocks.sign }) },
    from: () => ({
      insert: mocks.insert,
      select: () => ({ eq: () => ({ order: () => Promise.resolve({ data: [], error: null }) }) }),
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
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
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
