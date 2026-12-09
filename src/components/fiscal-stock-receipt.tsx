'use client';
import {useState} from 'react';
import {receiveStockPurchase} from '@/app/actions';
import {receiptQuantity,receiptEstimate,type ReceiptLine,type ReceiptStock} from '@/lib/fiscal-stock-receipt';
const money=(n:number,d=2)=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:d});
const qty=(n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:6});
export function FiscalStockReceipt({line,stocks,today}:{line:ReceiptLine;stocks:ReceiptStock[];today:string}){
 const [selected,setSelected]=useState(''),[confirmed,setConfirmed]=useState(false);
 const compatible=stocks.filter(s=>receiptQuantity(line,s)!==null),stock=compatible.find(s=>s.id===selected);
 const quantity=stock?receiptQuantity(line,stock):null,estimate=stock&&quantity!==null?receiptEstimate(line,stock,quantity):null;
 return <details className="app-card"><summary><strong>{line.description} · {money(line.value)}</strong></summary>
 <p className="section-note">{line.supplier||'Fornecedor não informado'} · Documento digital · {line.date} · Quantidade original: {line.quantity===null?'não informada':qty(line.quantity)+' '+line.unit}</p>
 {!compatible.length?<p role="status">Nenhum insumo ativo com unidade compatível. Confira a unidade original; embalagens sem conversão cadastrada e quantidades ausentes não podem ser recebidas automaticamente.</p>:<form action={receiveStockPurchase} className="entry-form">
 <input type="hidden" name="transacao_id" value={line.id}/><input type="hidden" name="documento_digital" value="sim"/>
 <label>Insumo cadastrado<select name="estoque_id" value={selected} required onChange={e=>{setSelected(e.target.value);setConfirmed(false)}}><option value="">Selecione e confira o produto</option>{compatible.map(s=><option key={s.id} value={s.id}>{s.name} ({s.unit})</option>)}</select></label>
 {stock&&quantity!==null&&<><label>Quantidade integral recebida ({stock.unit})<input name="quantidade" type="number" value={quantity} readOnly required/></label>
 {estimate?<><p className="section-note">Estimativa com o saldo atual: {qty(stock.quantity)} → {qty(estimate.balance)} {stock.unit}; custo médio após entrada: {money(estimate.average,4)}/{stock.unit}. O banco recalcula no momento da confirmação.</p></>:<p role="alert">Confira o custo médio do saldo anterior antes de receber.</p>}</>}
 <label>Data de recebimento<input name="data_recebimento" type="date" min={line.date} max={today} defaultValue={today} required onChange={()=>setConfirmed(false)}/></label>
 <label><input type="checkbox" name="confirmacao" value="sim" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required/> Confirmei a identidade do produto, a unidade e a chegada integral da mercadoria.</label>
 <button type="submit" disabled={!stock||quantity===null||!estimate||!confirmed}>Receber no estoque sem nova despesa</button></form>}
 </details>
}
