import type {createClient} from '@/lib/supabase/server';
import {settlementProjection} from './settlement-projection';
type Db=Awaited<ReturnType<typeof createClient>>;
export type SettlementLedger=ReturnType<typeof settlementProjection>;
// No fallback to raw totals when the candidate ledger is enabled.
export async function readSettlementLedger(db:Db,farmId:string):Promise<SettlementLedger>{
 const {data,error}=await db.rpc('conferir_saldos_financeiros',{p_fazenda:farmId});
 if(error||!data||!['entries','payments','reversals'].every(k=>Array.isArray(data[k])))throw Error('Conciliação financeira indisponível.');
 for(const k of ['entries','payments','reversals'])if(data[k].some((r:Record<string,unknown>)=>!r||r.fazenda_id!==farmId))throw Error('Registros financeiros de outra fazenda.');
 return settlementProjection(data.entries,data.payments,data.reversals);
}
