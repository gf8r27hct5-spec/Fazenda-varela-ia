'use client';
import {useState} from 'react';
import {receiveStockPurchase,saveFiscalPackagingRule} from '@/app/actions';
import {receiptQuantity,receiptEstimate,packagingQuantity,packagingUnits,stockUnit,validPackagingFactor,type ReceiptLine,type ReceiptStock,type PackagingRule} from '@/lib/fiscal-stock-receipt';
import {comparableQuantity} from '@/lib/fiscal-purchase-prices';
const money=(n:number,d=2)=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:d});
const qty=(n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:6});
export function FiscalStockReceipt({line,stocks,today,rules=[]}:{line:ReceiptLine;stocks:ReceiptStock[];today:string;rules?:PackagingRule[]}){
 const [selected,setSelected]=useState(''),[ruleId,setRuleId]=useState(''),[confirmed,setConfirmed]=useState(false),[registerStock,setRegisterStock]=useState(''),[factor,setFactor]=useState(''),[registerConfirmed,setRegisterConfirmed]=useState(false);
 const isPackage=packagingUnits.some(u=>u===stockUnit(line.unit));
 const applicable=(s:ReceiptStock)=>rules.filter(r=>packagingQuantity(line,s,r)!==null);
 const compatible=stocks.filter(s=>receiptQuantity(line,s)!==null||applicable(s).length>0),stock=compatible.find(s=>s.id===selected);
 const choices=stock?applicable(stock):[],rule=choices.find(r=>r.id===ruleId);
 const quantity=stock?(isPackage?(rule?packagingQuantity(line,stock,rule):null):receiptQuantity(line,stock)):null,estimate=stock&&quantity!==null?receiptEstimate(line,stock,quantity):null;
 const registerOptions=stocks.filter(s=>comparableQuantity(s.unit,1)!==null),registerItem=registerOptions.find(s=>s.id===registerStock);
 const factorValue=Number(factor);
 const registerQuantity=registerItem?packagingQuantity(line,registerItem,{id:'preview',stockId:registerItem.id,description:stockUnit(line.description),packageUnit:stockUnit(line.unit),stockUnit:stockUnit(registerItem.unit),factor:factorValue}):null;
 return <details className="app-card"><summary><strong>{line.description} · {money(line.value)}</strong></summary>
 <p className="section-note">{line.supplier||'Fornecedor não informado'} · Documento digital · {line.date} · Quantidade original: {line.quantity===null?'não informada':qty(line.quantity)+' '+line.unit}</p>
 {isPackage&&<details><summary>Cadastrar novo tamanho de embalagem</summary><p className="section-note">Confira o rótulo físico. O tamanho ficará vinculado à descrição exata deste item e ao insumo escolhido. Cadastrar não recebe mercadoria nem gera despesa. Tamanhos diferentes podem coexistir; nenhuma regra é selecionada automaticamente.</p>
 <form action={saveFiscalPackagingRule} className="entry-form">
 <input type="hidden" name="transacao_id" value={line.id}/>
 <label>Insumo cadastrado<select name="estoque_id" required value={registerStock} onChange={e=>{setRegisterStock(e.target.value);setRegisterConfirmed(false)}}><option value="">Selecione o insumo</option>{registerOptions.map(s=><option key={s.id} value={s.id}>{s.name} ({s.unit})</option>)}</select></label>
 <label>Quantidade de {registerItem?.unit||'unidades do estoque'} em cada embalagem<input type="number" name="fator" value={factor} min="0.000001" max="1000000" step="0.000001" required onChange={e=>{setFactor(e.target.value);setRegisterConfirmed(false)}}/></label>
 {registerItem&&registerQuantity!==null&&<p className="section-note">{qty(line.quantity!)} {line.unit} × {qty(factorValue)} {registerItem.unit} = {qty(registerQuantity)} {registerItem.unit}. Valor unitário da compra: {money(line.value/registerQuantity,4)}/{registerItem.unit}.</p>}
 <label><input type="checkbox" name="confirmacao" value="sim" checked={registerConfirmed} onChange={e=>setRegisterConfirmed(e.target.checked)} required/> Conferi o produto e o conteúdo indicado em cada embalagem.</label>
 <button type="submit" disabled={!registerItem||!validPackagingFactor(factorValue)||registerQuantity===null||!registerConfirmed}>Salvar tamanho de embalagem</button></form></details>}
 {!compatible.length?<p role="status">Nenhum insumo com unidade compatível ou regra cadastrada. Para embalagem, cadastre o tamanho correto acima. Quantidades ausentes ou entregas parciais não podem ser recebidas por este fluxo.</p>:<form action={receiveStockPurchase} className="entry-form">
 <input type="hidden" name="transacao_id" value={line.id}/><input type="hidden" name="documento_digital" value="sim"/>
 <label>Insumo cadastrado<select name="estoque_id" value={selected} required onChange={e=>{setSelected(e.target.value);setRuleId('');setConfirmed(false)}}><option value="">Selecione e confira o produto</option>{compatible.map(s=><option key={s.id} value={s.id}>{s.name} ({s.unit})</option>)}</select></label>
 {isPackage&&stock&&<label>Tamanho da embalagem<select name="conversao_id" required value={ruleId} onChange={e=>{setRuleId(e.target.value);setConfirmed(false)}}><option value="">Selecione o tamanho confirmado no rótulo</option>{choices.map(r=><option key={r.id} value={r.id}>{qty(r.factor)} {stock.unit} por {line.unit}</option>)}</select></label>}
 {stock&&quantity!==null&&<><label>Quantidade integral recebida ({stock.unit})<input name="quantidade" type="number" value={quantity} readOnly required/></label>
 {estimate?<p className="section-note">Estimativa com o saldo atual: {qty(stock.quantity)} → {qty(estimate.balance)} {stock.unit}; custo médio após entrada: {money(estimate.average,4)}/{stock.unit}. O banco recalcula na confirmação.</p>:<p role="alert">Confira o custo médio do saldo anterior antes de receber.</p>}</>}
 <label>Data de recebimento<input name="data_recebimento" type="date" min={line.date} max={today} defaultValue={today} required onChange={()=>setConfirmed(false)}/></label>
 <label><input type="checkbox" name="confirmacao" value="sim" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required/> Confirmei a identidade do produto, a unidade, o tamanho da embalagem (quando aplicável) e a chegada integral da mercadoria.</label>
 <button type="submit" disabled={!stock||quantity===null||!estimate||!confirmed}>Receber no estoque sem nova despesa</button></form>}
 </details>
}
