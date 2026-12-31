import { callGateway } from '../../../../services/db';

export interface AsuransiPilihan { id: string; name: string }
export async function mintaAsuransi(): Promise<AsuransiPilihan[]> {
  const { data } = await callGateway('list_active_insurers', {});
  return ((data ?? []) as Array<AsuransiPilihan & { is_active?: boolean }>).filter((a) => a.is_active !== false).map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}
