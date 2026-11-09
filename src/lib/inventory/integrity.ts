/** Advisory only: checksum agreement is not proof of VIN issuance or decoded attributes. */
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
const LETTERS: Record<string, number> = { A:1,B:2,C:3,D:4,E:5,F:6,G:7,H:8,J:1,K:2,L:3,M:4,N:5,P:7,R:9,S:2,T:3,U:4,V:5,W:6,X:7,Y:8,Z:9 };
export function vinIntegrity(raw: string, year?: number | null) {
  const vin = raw.toUpperCase().trim();
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return { format: false, checksum: false, yearMismatch: false };
  const sum = [...vin].reduce((n, c, i) => n + (LETTERS[c] ?? Number(c)) * (WEIGHTS[i] ?? 0), 0);
  const remainder = sum % 11;
  const expected = remainder === 10 ? "X" : String(remainder);
  const codes = "ABCDEFGHJKLMNPRSTVWXY123456789";
  const code = year != null && year >= 1980 ? codes[(year - 1980) % 30] : undefined;
  return { format: true, checksum: vin[8] === expected, yearMismatch: code !== undefined && vin[9] !== code };
}
export function inventoryAdvisories(rows: { row_number: number; data: { vin?: string | number; year?: string | number } }[]) {
  return rows.flatMap(r => {
    if (!r.data.vin) return [];
    const c = vinIntegrity(String(r.data.vin), r.data.year == null ? null : Number(r.data.year));
    return [!c.checksum ? { row: r.row_number, message: "VIN check digit does not match; verify the source or keep this labeled TEST data." } : null,
      c.yearMismatch ? { row: r.row_number, message: "VIN model-year code differs from the supplied Year; do not treat the attributes as verified." } : null].filter((x): x is { row: number; message: string } => x !== null);
  });
}