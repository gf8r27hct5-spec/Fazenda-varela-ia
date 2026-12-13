import Link from 'next/link';
import {AppShell,Heading,Card} from '@/components/app-shell';
import {farmContext,date,money} from '@/lib/farm';
export const dynamic='force-dynamic';
type Params={data?:string;valor?:string;fornecedor?:string;bloqueio?:string};
type Candidate={tipo:string;id:string;descricao:string|null;fornecedor:string|null;centavos:number;status:string|null;origem:string;data:string;numero:string|null};
function parseCents(raw:unknown){if(typeof raw!=='string'||!/^\d{1,8}(?:[.,]\d{1,2})?$/.test(raw))return null;const c=Math.round(Number(raw.replace(',','.'))*100);return Number.isSafeInteger(c)&&c>=1&&c<=1000000000?c:null;}
function validDay(v:unknown):v is string{return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;}
export default async function Review({searchParams}:{searchParams:Promise<Params>}){
 const {db,farm,user}=await farmContext(),p=await searchParams;
 const shell=(child:React.ReactNode)=><AppShell farm={farm} active="Registrar"><Heading eyebrow="Central de compras" title="Conferência de duplicidades"/>{child}</AppShell>;
 if(process.env.FISCAL_DOCUMENTS_ENABLED!=='true'||farm.proprietario_id!==user.id)return shell(<Card><p>Conferência fiscal indisponível para esta conta.</p><Link href="/painel/financeiro">Abrir financeiro</Link></Card>);
 let rows:Candidate[]|null=null,error='';
 const attempted=p.data!==undefined||p.valor!==undefined||p.fornecedor!==undefined;
 if(attempted){const cents=parseCents(p.valor);
 if(!validDay(p.data)||cents===null||p.fornecedor!==undefined&&(typeof p.fornecedor!=='string'||p.fornecedor.length>180))error='Confira a data, o valor e o fornecedor.';
 else{const r=await db.rpc('conferir_compra_semelhante',{p_fazenda:farm.id,p_data:p.data,p_total:cents,p_fornecedor:p.fornecedor?.trim()||null});
 if(r.error||!Array.isArray(r.data?.candidatos))error='Não foi possível consultar os registros. Nenhum resultado parcial foi apresentado.';else rows=r.data.candidatos as Candidate[];}}
 return shell(<>
 <Card title="Identificar a compra">{p.bloqueio==='1'&&<p role="alert">O lançamento não foi confirmado. Confira se a compra já está registrada.</p>}
 <p className="section-note">Use a data da compra e o valor total da nota ou de um item. Fornecedor em branco amplia a busca. A consulta não lança, cancela ou vincula despesas.</p>
 <form method="get" className="entry-form"><label>Data da compra<input type="date" name="data" required defaultValue={p.data||''}/></label><label>Valor (R$)<input name="valor" inputMode="decimal" required maxLength={12} defaultValue={p.valor||''}/></label><label>Fornecedor (opcional)<input name="fornecedor" maxLength={180} defaultValue={p.fornecedor||''}/></label><button type="submit">Conferir registros</button></form>
 </Card>
 {error&&<Card><p role="alert">{error}</p></Card>}
 {rows!==null&&<Card title="Registros semelhantes">{rows.length===0?<p>Nenhuma coincidência encontrada com esses critérios. Isso não garante que a compra seja inédita.</p>:rows.map(r=><div className="data-row" key={r.tipo+':'+r.id}><div><strong>{r.descricao||'Compra'} · {r.fornecedor||'Fornecedor não informado'}</strong><small>{date(r.data)} · {r.tipo==='nota'?'Documento fiscal':'Lançamento financeiro'} · {r.origem} · {r.numero||r.status||'Conferir'}</small><small>Identificador: {r.id}</small></div><b>{money(Number(r.centavos)/100)}</b></div>)}</Card>}
 <Card title="Como resolver"><p>Compare os documentos originais e os produtos. Se a compra já existir, não registre novamente. Se forem compras diferentes, mantenha os documentos separados e revise com o responsável pelo financeiro. Ainda não existe liberação excepcional de coincidências pelo sistema.</p><Link className="text-link" href="/painel/notas/historico">Histórico fiscal</Link> · <Link className="text-link" href="/painel/financeiro">Financeiro</Link></Card>
 </>);
}
