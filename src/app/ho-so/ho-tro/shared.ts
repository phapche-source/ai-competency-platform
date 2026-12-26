export type Support = { extra_percent?: number; large_text?: boolean; read_aloud?: boolean; captions?: boolean; venue_note?: string };
export type SupportRequest = {
  id: string; status: "REQUESTED" | "APPROVED" | "REJECTED" | "WITHDRAWN" | "REPLACED"; supports: Support; details: string | null; has_document: boolean; granted: Support | null;
  note: string | null; valid_until: string | null; created_at: string; decided_at: string | null;
};
