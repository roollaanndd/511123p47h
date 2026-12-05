// services/agreements.ts — Agent legal agreements + TnC acceptance types.
//
// Defines the SpAgentAgreement interface and AcceptAgreementResult used by
// the Agent Onboarding flow and Admin CMS for managing agent legal documents.

export interface SpAgentAgreement {
  id: string;
  user_id: string;
  agent_id: string;
  tnc_version: string;
  reference_number: string;
  accepted_at: string;
  agreement_url?: string;
  pdf_url?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AcceptAgreementResult {
  rec: SpAgentAgreement | null;
  error: { code: string; message: string } | null;
}
