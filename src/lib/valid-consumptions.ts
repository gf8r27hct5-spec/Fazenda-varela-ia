// Use only on the server. The view is not available in the legacy production schema.
export const validConsumptionTable=()=>process.env.FEED_CONSUMPTION_REVERSAL_ENABLED==='true'?'consumos_suplementacao_validos':'consumos_suplementacao';
