/** Contracts, sent to the client to sign, as ss-backend's sales mapper sends them. */

/** A contract in a list. The service_start_* fields are what the client wrote when signing. */
export interface ContractSummary {
  id: number;
  user_id: number;
  client_company_name: string | null;
  client_legal_name: string | null;
  client_representative: string | null;
  client_name: string | null;
  client_email: string | null;
  service_address: string | null;
  total_monthly_price: number | null;
  contract_date: string | null;
  status: string;
  estimate_id: number | null;
  service_start_date: string | null;
  service_start_time: string | null;
  service_days: string | null;
  payment_method: string | null;
  file_url: string | null;
  signed_file_url: string | null;
  shared_at: string | null;
  sent_at: string | null;
  signed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Contract extends ContractSummary {
  signature: string | null;
}
