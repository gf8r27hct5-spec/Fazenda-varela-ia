// Shared, credential-free UI assertions; also exercised against authenticated routes.
import assert from 'node:assert/strict';
export async function verifyAgronomyUI(page,{visible,layout,stage}){
     const calculator=page.locator('#calculadora-agronomica');const fill=async(label,value,scope=calculator)=>{stage('campo '+label);const field=scope.getByLabel(label,{exact:true});await visible(field);await field.fill(value);};
     await fill('Área (ha)','13');await fill('CTC a pH 7 (cmolc/dm³)','4');await fill('V atual (%)','20');await fill('V alvo (%)','50');await fill('PRNT (%)','80');
     stage('calagem: 1,5 t/ha e 19,5 t total');await visible(calculator.getByText('1,5 t/ha · 19,5 t na área',{exact:true}));await layout(page);
     await fill('PRNT (%)','0');assert.equal(await page.getByText('1,5 t/ha · 19,5 t na área',{exact:true}).count(),0);await fill('PRNT (%)','80');
     await fill('K atual (mg/dm³)','5');await fill('K alvo (mg/dm³)','10');await visible(page.getByText(/5 mg\/dm³ de diferença = 12,05 kg de K₂O\/ha equivalentes/));
     const individual=page.locator('#adubo-individual');await visible(individual);
     await fill('Meta do nutriente (kg/ha)','90',individual);assert.equal(await individual.getByLabel('Meta do nutriente (kg/ha)',{exact:true}).inputValue(),'90');stage('campo preço por saco, identificador estável');const priceField=individual.getByTestId('adubo-preco-saco');assert.equal(await priceField.count(),1);await visible(priceField);await priceField.fill('150');assert.equal(await priceField.inputValue(),'150');
     const metric=async(id,expected)=>{stage('resultado '+id);const stat=individual.getByTestId('adubo-'+id);await visible(stat);assert.equal(await stat.count(),1);const actual=(await stat.innerText()).replace(/\s+/g,' ').trim();assert.equal(actual,expected,'Resultado incorreto: '+id);};
     stage('ureia: 200 kg/ha, 2600 kg, 52 sacos, R$ 7800');await metric('kg-ha','200 kg');await metric('kg-total','2.600 kg');await metric('sacos','52');await metric('primeira','1.560 kg');await metric('segunda','1.040 kg');
     await metric('custo-compra','R$ 7.800,00');await metric('custo-consumo','R$ 7.800,00');await metric('custo-ha','R$ 600,00');
     await priceField.fill('');assert.equal(await priceField.inputValue(),'');await metric('custo-compra','Não informado');
     stage('selecionar cloreto de potássio');await individual.getByRole('combobox',{name:'Produto',exact:true}).selectOption('kcl');assert.equal(await individual.getByRole('combobox',{name:'Produto',exact:true}).inputValue(),'kcl');await fill('Meta do nutriente (kg/ha)','100',individual);await fill('Nutriente já fornecido (kg/ha)','40',individual);await metric('kg-ha','100 kg');await metric('kg-total','1.300 kg');
     await fill('N alvo (kg/ha)','100');await fill('P₂O₅ alvo (kg/ha)','60');await fill('K₂O alvo (kg/ha)','100');await fill('NPK dose (kg/ha)','200');await fill('NPK N (%)','4');await fill('NPK P₂O₅ (%)','30');await fill('NPK K₂O (%)','10');await fill('Ureia N (%)','46');
     await visible(page.getByText('Ureia: 200 kg/ha · 2.600 kg total',{exact:true}));await visible(page.getByText('Fonte fosfatada sem N/K: 0 kg/ha · 0 kg total',{exact:true}));await visible(calculator.getByText(/Custo de consumo total: Incompleto/));await layout(page);
     stage('referência de pastagem e reinicialização de metas');await fill('Argila (%)','20');stage('selecionar classe P');await calculator.getByRole('combobox',{name:'Classe P (Mehlich-1)',exact:true}).selectOption('baixa');stage('selecionar classe K');await calculator.getByRole('combobox',{name:'Classe K (Mehlich-1)',exact:true}).selectOption('baixa');stage('aplicar referência de pastagem');await calculator.getByRole('button',{name:'Usar doses de referência na simulação'}).click();assert.equal(await calculator.getByLabel('N alvo (kg/ha)',{exact:true}).inputValue(),'60');assert.equal(await calculator.getByLabel('P₂O₅ alvo (kg/ha)',{exact:true}).inputValue(),'30');assert.equal(await calculator.getByLabel('K₂O alvo (kg/ha)',{exact:true}).inputValue(),'100');stage('trocar fase');await calculator.getByRole('combobox',{name:'Fase',exact:true}).selectOption('formacao');assert.equal(await calculator.getByLabel('N alvo (kg/ha)',{exact:true}).inputValue(),'');assert.equal(await calculator.getByLabel('P₂O₅ alvo (kg/ha)',{exact:true}).inputValue(),'');
}
export async function verifySoilImportUI(page,{visible,layout,stage}){
 const section=page.locator('#importar-laudo');await visible(section.getByRole('heading',{name:'Anexar análise de solo',exact:true}));
     const baseDraft={laboratorio:'LAB QA',cultura:'Mombaça',coleta:'2026-12-01',entrada_lab:'',emissao:'',avisos:[]};
     const results=(value)=>[{analyte:'k',unit:'mg/dm³',method:'Mehlich 1',status:'measured',value}];
     let calls=0;
     await page.route('**/api/ai/soil',async route=>{calls++;assert.equal(route.request().method(),'POST');await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({drafts:[{...baseDraft,amostra:'QA-A',inicio:0,fim:20,resultados:results(11.75)},{...baseDraft,amostra:'QA-B',inicio:20,fim:40,resultados:results(42)}]})})});
     try{
      assert.ok(await section.getByRole('button',{name:'Ler com IA',exact:true}).isDisabled());
      await section.locator('input[type="file"]').setInputFiles({name:'qa-ficticio.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nQA fixture: mocked response only\n%%EOF')});
      await section.getByRole('button',{name:'Ler com IA',exact:true}).click();
      stage('primeira amostra');await visible(section.getByRole('combobox',{name:'Amostra extraída',exact:true}));assert.equal(await section.locator('[name="amostra"]').inputValue(),'QA-A');assert.equal(await section.locator('[name="k_value"]').inputValue(),'11.75');assert.equal(await section.locator('[name="k_unit"]').inputValue(),'mg/dm³');
      await section.locator('[name="k_value"]').fill('12.5');await section.getByRole('combobox',{name:'Amostra extraída',exact:true}).selectOption('1');
      stage('segunda amostra');assert.equal(await section.locator('[name="inicio"]').inputValue(),'20');assert.equal(await section.locator('[name="fim"]').inputValue(),'40');assert.equal(await section.locator('[name="k_value"]').inputValue(),'42');
      await section.getByRole('combobox',{name:'Amostra extraída',exact:true}).selectOption('0');assert.equal(await section.locator('[name="k_value"]').inputValue(),'12.5');assert.equal(await section.locator('[name="inicio"]').inputValue(),'0');
      assert.equal(await section.locator('[name="confirmacao"]').isChecked(),false);assert.equal(calls,1);await layout(page);
      // Deliberately never submit the server action or mutate the dedicated QA farm.
     }finally{await page.unroute('**/api/ai/soil');}
}
