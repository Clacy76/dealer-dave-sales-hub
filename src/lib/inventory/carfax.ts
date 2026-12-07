export const CARFAX_MAX_BYTES = 20 * 1024 * 1024;
export const CARFAX_MIME = "application/pdf";

export type CarfaxCondition = "new" | "used" | "cpo" | string;

export function canAttachCarfax(condition: CarfaxCondition): boolean {
  return condition === "used" || condition === "cpo";
}

export function carfaxStoragePath(dealershipId: string, vehicleId: string, reportId: string): string {
  return `${dealershipId}/${vehicleId}/${reportId}.pdf`;
}

export function carfaxFileError(file: Pick<File, "name" | "size" | "type">): string | null {
  if (!file.name.toLowerCase().endsWith(".pdf")) return "Choose a CARFAX PDF file.";
  if (file.type && file.type !== CARFAX_MIME) return "CARFAX reports must be PDF files.";
  if (file.size < 1) return "This PDF is empty.";
  if (file.size > CARFAX_MAX_BYTES) return "CARFAX PDFs must be 20 MB or smaller.";
  return null;
}

export function hasPdfSignature(bytes: Uint8Array): boolean {
  const signature = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
  return signature.every((byte, index) => bytes[index] === byte);
}

export async function isPdfFile(file: File): Promise<boolean> {
  return hasPdfSignature(new Uint8Array(await file.slice(0, 5).arrayBuffer()));
}
