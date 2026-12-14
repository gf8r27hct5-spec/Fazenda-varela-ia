// A logical data export is not a database backup. No import or database writes.
export const backupTables=["centros_custo","lotes","animais","pesagens","manejos","producao_leite","partos_leite","crias_parto_leite","saidas_corte","estoque","movimentacoes_estoque","funcionarios","piquetes","ocupacoes_piquetes","transacoes","auditoria_financeira","configuracoes_alertas","aplicacoes_adubacao","suplementos","planos_suplementacao","consumos_suplementacao","safras_silagem","colheitas_silagem","custos_silagem","silos","movimentos_silagem","analises_solo","silagem_cabecas_dia","planos_adubacao","historico_lotes_animais","fechamentos_recria","revisoes_destino_alimentacao","notas_fiscais","itens_nota_fiscal","conversoes_embalagem_fiscal","receitas_racao","versoes_receita_racao","ingredientes_receita_racao","fabricacoes_racao","ingredientes_fabricacao_racao","custeios_fabricacao_racao","itens_custeio_fabricacao_racao","saldos_fabricacao_racao","estornos_fabricacao_racao","itens_estorno_fabricacao_racao","estornos_consumo_suplemento","pagamentos_transacao","estornos_pagamento","ajustes_inventario_estoque"] as const;
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function verifyBackupData(value:unknown,expectedFarm?:string){
 if(!object(value)||value.formato!=='fazenda-varela-dados-v2'||!object(value.fazenda)||!uuid(value.fazenda.id)||expectedFarm!==undefined&&value.fazenda.id!==expectedFarm||!object(value.dados)||!object(value.contagens)||!Array.isArray(value.exclusoes)||!value.exclusoes.every(x=>typeof x==='string')||typeof value.exportado_em!=='string'||!Number.isFinite(Date.parse(value.exportado_em)))throw Error('Formato ou fazenda inválida');
 const data=value.dados,counts=value.contagens,farm=value.fazenda.id;
 if(Object.keys(data).length!==backupTables.length||Object.keys(counts).length!==backupTables.length)throw Error('Manifesto incompleto ou desconhecido');
 let total=0;
 for(const table of backupTables){
  if(!Object.hasOwn(data,table)||!Object.hasOwn(counts,table))throw Error('Tabela ausente: '+table);
  const rows=data[table];
  if(!Array.isArray(rows)||counts[table]!==rows.length||!rows.every(r=>object(r)&&r.fazenda_id===farm))throw Error('Contagem ou fazenda divergente: '+table);
  total+=rows.length;
 }
 return {farm,tables:backupTables.length,rows:total};
}
