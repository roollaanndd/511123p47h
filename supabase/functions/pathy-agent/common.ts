// pathy-agent/common.ts — konstanta dan tipe bersama untuk Pathy.

export const DOCUMENT_TYPES = [
  'STNK', 'KTP', 'SIM', 'POLIS', 'INVOICE', 'DOC',
] as const;

export type PathyDocumentType = (typeof DOCUMENT_TYPES)[number];

export interface PathyDocument {
  type: PathyDocumentType;
  label?: string | null;
  fields: Record<string, unknown>;
  confidence?: number | null;
}

export interface PathyCard {
  type: string;
  data: any;
}

export interface PathyCaller {
  authId: string;
  ownerId: string;
  ownerIds: string[];
  role: string;
  name: string;
  email: string;
  phone?: string;
  agentCode?: string;
}

export interface ToolContext {
  db: any;
  caller: PathyCaller;
  rateSet: any;
  documents: PathyDocument[];
}

export interface ToolResult {
  card?: PathyCard;
  result: any;
}
