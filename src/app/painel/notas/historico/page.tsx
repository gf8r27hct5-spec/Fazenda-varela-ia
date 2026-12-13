import Link from 'next/link';
import {AppShell,Heading,Card,Stat,Empty} from '@/components/app-shell';
import {farmContext,date,money} from '@/lib/farm';
import {fiscalHistory,fiscalHistoryFilters,fiscalHistoryTotals,fiscalStatusLabels} from '@/lib/fiscal-history';
import {fiscalPurchasePrices} from '@/lib/fiscal-purchase-prices';
import {FiscalPurchasePrices} from '@/components/fiscal-purchase-prices';
import {destinationLabels,type SaleDestination} from '@/lib/sale-cost-classification';
export const dynamic='force-dynamic';
const brl=(n:number|null)=>money(n===null?null:n/100);
type Params={inicio?:string;fim?:string;fornecedor?:string;produto?:string;referencia?:string;origem?:string;situacao?:string;pagina?:string;precos?:string};
export default async function History({searchParams}:{searchParams:Promise<Params>}){
 const {db,farm,user}=await farmContext(),raw=await searchParams;
 const shell=(child:React.ReactNode)=><AppShell farm={farm} active="Registrar"><Heading eyebrow="Central de compras" title="Histórico de notas" aside={<Link className="text-link" href="/painel/notas">Inserir nota</Link>}/>{child}</AppShell>;
 if(process.env.FISCAL_DOCUMENTS_ENABLED!=='true')return shell(<Card><Empty title="Central fiscal ainda indisponível" description="Os lançamentos existentes continuam acessíveis no financeiro." href="/painel/financeiro" label="Abrir financeiro"/></Card>);
 if(farm.proprietario_id!==user.id)return shell(<Card><Empty title="Acesso restrito" description="Somente o proprietário pode consultar os documentos fiscais."/></Card>);
 let filter;try{filter=fiscalHistoryFilters(raw)}catch{return shell(<Card><p role="alert">Período inválido. Confira as datas.</p><Link href="/painel/notas/historico">Limpar filtros</Link></Card>)}
 const load=async(table:string,select:string,ids?:string[],key='id')=>{
  const all:Record<string,unknown>[]=[];
  const batches=ids?Array.from({length:Math.ceil(ids.length/100)},(_,i)=>ids.slice(i*100,i*100+100)):[undefined];
  for(const batch of batches){
   for(let offset=0;offset<20000;offset+=500){
    let q=db.from(table).select(select).eq('fazenda_id',farm.id);
    if(batch)q=q.in(key,batch);
    if(table==='notas_fiscais'){if(filter.start)q=q.gte('data_emissao',filter.start);if(filter.end)q=q.lte('data_emissao',filter.end)}
    const r=await q.order('id',{ascending:true}).range(offset,offset+499);
    if(r.error)throw Error('Consulta indisponível');
    const rows=(r.data||[]) as unknown as Record<string,unknown>[];all.push(...rows);
    if(all.length>20000)throw Error('Volume excedido');if(rows.length<500)break;
    if(offset===19500)throw Error('Volume excedido');
   }
  }
  return all;
 };
 let history:ReturnType<typeof fiscalHistory>;
 try{
  const headers=await load('notas_fiscais','id,fazenda_id,chave_fiscal,fornecedor,numero_documento,data_emissao,total_centavos,origem');
  const items=await load('itens_nota_fiscal','id,fazenda_id,nota_id,transacao_id,ordem,descricao,categoria,quantidade,unidade,valor_centavos,destino_original',headers.map(h=>String(h.id)),'nota_id');
  const tx=await load('transacoes','id,fazenda_id,tipo,status,valor,data_vencimento,data_pagamento',items.map(i=>String(i.transacao_id)));
  history=fiscalHistory(farm.id,headers,items,tx,filter);
 }catch{return shell(<Card><p role="alert">Não foi possível carregar o histórico completo. Reduza o período e tente novamente. Nenhum total parcial foi apresentado.</p><Link href="/painel/notas/historico">Limpar filtros</Link></Card>)}
 const totals=fiscalHistoryTotals(history),pageSize=20,maxPage=Math.max(1,Math.ceil(history.length/pageSize)),page=Math.min(maxPage,Math.max(1,/^\d{1,6}$/.test(raw.pagina||'')?Number(raw.pagina):1));
 const priceData=fiscalPurchasePrices(history,filter.product),pricePages=Math.max(1,Math.ceil(priceData.products.length/15)),pricePage=Math.min(pricePages,Math.max(1,/^\d{1,6}$/.test(raw.precos||'')?Number(raw.precos):1));
 const pageLink=(p:number,pp=pricePage)=>{const query=new URLSearchParams();for(const k of ['inicio','fim','fornecedor','produto','referencia','origem','situacao'] as const)if(typeof raw[k]==='string'&&raw[k])query.set(k,raw[k]);query.set('pagina',String(p));query.set('precos',String(pp));return '/painel/notas/historico?'+query.toString()};
 return shell(<>
 <Card title="Conferir possíveis duplicidades"><p className="section-note">Compare uma compra bloqueada com as notas e despesas já registradas. A coincidência não prova duplicidade e nenhuma alteração é automática.</p><Link className="text-link" href="/painel/notas/conferir">Abrir conferência de compras</Link></Card>
 <Card title="Pesquisar documentos"><form className="entry-form" method="get">
 <label>Fornecedor<input name="fornecedor" maxLength={180} defaultValue={raw.fornecedor||''}/></label><label>Produto<input name="produto" maxLength={180} defaultValue={raw.produto||''}/></label><label>Número ou chave fiscal<input name="referencia" maxLength={80} defaultValue={raw.referencia||''}/></label>
 <label>Emissão a partir de<input type="date" name="inicio" defaultValue={filter.start}/></label><label>Emissão até<input type="date" name="fim" defaultValue={filter.end}/></label>
 <label>Origem<select name="origem" defaultValue={filter.origin}><option value="">Todas</option><option value="foto">Fotografia</option><option value="xml">XML</option><option value="offline">Registro offline</option><option value="sem_chave">Sem chave registrada</option></select></label><label>Situação financeira<select name="situacao" defaultValue={filter.status}><option value="">Todas</option>{Object.entries(fiscalStatusLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <button type="submit">Filtrar compras</button><Link className="text-link" href="/painel/notas/historico">Limpar filtros</Link></form></Card>
 <Card title="Resumo dos documentos encontrados"><div className="stats-grid"><Stat label="Documentos" value={totals.count}/><Stat label="Valor original" value={brl(totals.originalCents)}/><Stat label="Pago (conciliado)" value={brl(totals.paidCents)}/><Stat label="Em aberto (conciliado)" value={brl(totals.pendingCents)}/><Stat label="Cancelado (conciliado)" value={brl(totals.canceledCents)}/></div><p className="section-note">O filtro de produto seleciona documentos completos; seus totais não representam apenas o produto pesquisado. O histórico contém somente documentos digitais vinculados. Lançamentos antigos sem vínculo permanecem no financeiro.</p>{totals.unreconciled>0&&<p role="alert">{totals.unreconciled} documento(s) com divergência ou cancelamento parcial: confira os vínculos antes de usar os saldos.</p>}</Card>
 <FiscalPurchasePrices data={priceData} page={pricePage}/>
 {pricePages>1&&<Card><div className="data-row"><span>Preços: página {pricePage} de {pricePages}</span><span>{pricePage>1&&<Link className="text-link" href={pageLink(page,pricePage-1)}>Anterior </Link>}{pricePage<pricePages&&<Link className="text-link" href={pageLink(page,pricePage+1)}>Próxima</Link>}</span></div></Card>}
 {!history.length&&<Card><Empty title="Nenhuma nota encontrada" description="Altere os filtros ou registre uma nova compra." href="/painel/notas" label="Inserir nota"/></Card>}
 {history.slice((page-1)*pageSize,page*pageSize).map(n=><Card key={n.id}><details><summary><strong>{n.supplier}</strong> — {brl(n.totalCents)} · {fiscalStatusLabels[n.status]}<p className="section-note">{date(n.emission)} · {n.number||'Sem número'} · {n.origin==='xml'?'XML':n.origin==='offline'?'Registro offline':'Fotografia'} · {n.items.length} item(ns)</p></summary>
 <p className="section-note">{n.key?'Chave fiscal registrada (autorização não consultada).':'Documento sem chave registrada.'}</p>{n.key&&<label>Chave de acesso<input readOnly value={n.key}/></label>}
 <div className="data-row"><span>Pago</span><b>{brl(n.paidCents)}</b></div><div className="data-row"><span>Em aberto</span><b>{brl(n.pendingCents)}</b></div>{n.nextDue&&<div className="data-row"><span>Próximo vencimento em aberto</span><b>{date(n.nextDue)}</b></div>}
 {n.items.map(i=><section className="app-card" key={i.id}><h3>{i.description}</h3><div className="data-row"><span>Quantidade original</span><b>{i.quantity===null?'Não informada':i.quantity.toLocaleString('pt-BR',{maximumFractionDigits:6})+' '+i.unit}</b></div><div className="data-row"><span>Valor original</span><b>{brl(i.originalCents)}</b></div><div className="data-row"><span>Preço por unidade informada</span><b>{i.unitPrice===null?'Não calculado':i.unitPrice.toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:4})+' / '+i.unit}</b></div><p className="section-note">{i.category} · {destinationLabels[i.destination as SaleDestination]||'A classificar'} · {fiscalStatusLabels[i.status as keyof typeof fiscalStatusLabels]||'Revisar'}</p></section>)}
 <Link className="text-link" href="/painel/financeiro">Consultar financeiro</Link></details></Card>)}
 {history.length>0&&<Card><div className="data-row"><span>Página {page} de {maxPage}</span><span>{page>1&&<Link className="text-link" href={pageLink(page-1)}>Anterior </Link>}{page<maxPage&&<Link className="text-link" href={pageLink(page+1)}>Próxima</Link>}</span></div></Card>}
 </>);
}
