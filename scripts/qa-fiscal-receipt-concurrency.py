"""Real concurrency of protected fiscal receipt RPCs, on disposable PostgreSQL only."""
import os, subprocess, time, pathlib, json
ROOT=pathlib.Path(__file__).resolve().parents[1]
SQL=ROOT/'scripts/sql'
assert os.environ.get('PGDATABASE')=='fazenda_concurrency_qa'
assert os.environ.get('PGHOST') in ('127.0.0.1','localhost')
PSQL=['psql','-X','-q','-At','-v','ON_ERROR_STOP=1']
def run(q):
    p=subprocess.run(PSQL+['-c',q],capture_output=True,text=True,timeout=20)
    if p.returncode: raise RuntimeError(p.stderr)
    return p.stdout.strip()
def load(path):
    p=subprocess.run(PSQL+['-f',str(SQL/path)],capture_output=True,text=True,timeout=30)
    if p.returncode: raise RuntimeError(f'{path}: {p.stderr}')
def assert_eq(actual,expected):
    if actual!=expected: raise AssertionError((actual,expected))
def uid(n): return 'f0000000-0000-4000-8000-'+str(n).zfill(12)
farm,user,stock,dest=[uid(i) for i in (1,2,3,4)]
def tx(expr):
    statement=expr if expr.lower().startswith("with ") else "select "+expr
    return f"begin;set local role authenticated;set local statement_timeout='15s';select set_config('request.jwt.claim.sub','{user}',true);{statement};"
def call(expr): return run(tx(expr)+'commit;').splitlines()[-1]
def launch(expr,name,hold=False):
    q=tx(expr)+('select pg_sleep(5);' if hold else '')+'commit;'
    return subprocess.Popen(PSQL+['-c',q],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,env={**os.environ,'PGAPPNAME':name})
def wait_for(name,predicate,seconds=8):
    deadline=time.monotonic()+seconds
    while time.monotonic()<deadline:
        if run(f"select exists(select 1 from pg_stat_activity where application_name='{name}' and {predicate})")=='t': return True
        time.sleep(.08)
    return False
def race(first,second,expected_error=None):
    a=launch(first,'qa_first',True)
    b=None
    try:
        if not wait_for('qa_first',"wait_event='PgSleep'"): raise AssertionError('First transaction never held its locks')
        b=launch(second,'qa_second')
        if not wait_for('qa_second',"wait_event_type='Lock'",3): raise AssertionError('Second transaction did not demonstrably block')
        ao,ae=a.communicate(timeout=20);bo,be=b.communicate(timeout=20)
        if a.returncode: raise RuntimeError(ae)
        if expected_error is None:
            if b.returncode: raise RuntimeError(be)
        elif not b.returncode or expected_error not in be: raise AssertionError((bo,be,expected_error))
    finally:
        for p in (a,b):
            if p and p.poll() is None:
                p.kill();p.communicate()

load('qa-concorrencia-bootstrap.sql')
# Minimal fiscal schema needed by the exact receipt functions. Not a full migration.
run("""
alter table public.transacoes add column origem text, add column data_competencia date;
create table public.notas_fiscais(id uuid primary key, fazenda_id uuid not null, origem text not null, data_emissao date not null, unique(fazenda_id,id));
create table public.itens_nota_fiscal(id uuid primary key default gen_random_uuid(),fazenda_id uuid not null,nota_id uuid not null,transacao_id uuid not null unique,descricao text not null,valor_centavos bigint not null,quantidade numeric,unidade text, foreign key(fazenda_id,nota_id) references public.notas_fiscais(fazenda_id,id), foreign key(fazenda_id,transacao_id) references public.transacoes(fazenda_id,id));
""")
load('prototipo-recebimento-fiscal-estoque-nao-aplicar.sql')
load('prototipo-conversoes-embalagem-nao-aplicar.sql')
# Load the unchanged protected receipt RPC definitions, not unrelated trigger/DDL changes.
source=(SQL/'prototipo-protecao-estoque-nao-aplicar.sql').read_text()
marker='-- Trigger existente valida usuário'
assert source.count(marker)==1
run(source.split(marker)[0])
run(f"insert into public.fazendas(id,nome,proprietario_id) values('{farm}','QA descartável','{user}');insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values('{stock}','{farm}','Milho','kg',100,2),('{dest}','{farm}','Milho alternativo','kg',0,0)")
day="(now() at time zone 'America/Belem')::date"
def fixture(n,qty,value,unit='kg',origin='foto',description='Milho'):
    t,note=uid(n),uid(n+100)
    note_origin='xml' if origin=='importacao' else 'foto'
    run(f"insert into public.transacoes(id,fazenda_id,tipo,status,valor,origem,data_competencia) values('{t}','{farm}','despesa','pendente',{value},'{origin}',{day});insert into public.notas_fiscais(id,fazenda_id,origem,data_emissao) values('{note}','{farm}','{note_origin}',{day});insert into public.itens_nota_fiscal(fazenda_id,nota_id,transacao_id,descricao,valor_centavos,quantidade,unidade) values('{farm}','{note}','{t}','{description}',{value*100},{qty},'{unit}')")
    return t
def receive(t,qty,destination=stock,conversion=None):
    if conversion:
        return f"public.receber_compra_estoque_embalagem('{farm}','{t}','{destination}',{qty},{day},'{conversion}')"
    return f"public.receber_compra_estoque('{farm}','{t}','{destination}',{qty},{day})"
def balances():
    return json.loads(run(f"""select json_build_object('saldo',(select quantidade_atual from public.estoque where id='{stock}'),'alternativo',(select quantidade_atual from public.estoque where id='{dest}'),'custo',(select custo_medio from public.estoque where id='{stock}'),'movimentos',(select count(*) from public.movimentacoes_estoque),'despesas',(select count(*) from public.transacoes),'valor',(select sum(valor) from public.transacoes),'valor_movimentos',(select sum(valor_total) from public.movimentacoes_estoque))"""))
# Two simultaneous receipts for the same purchase, even targeting different stocks.
a=fixture(30,100,170)
race(receive(a,100),receive(a,100,dest),'Compra já recebida no estoque')
assert_eq(balances(),dict(saldo=200,alternativo=0,custo=1.85,movimentos=1,despesas=1,valor=170,valor_movimentos=170))
# Different fiscal documents (photo and XML) share the same stock row.
b,c=fixture(31,50,90),fixture(32,50,110,origin='importacao')
race(receive(b,50),receive(c,50))
assert_eq(balances(),dict(saldo=300,alternativo=0,custo=1.9,movimentos=3,despesas=3,valor=370,valor_movimentos=370))
# Explicit conversion of two 25 kg bags races with a 50 kg receipt.
d,e=fixture(33,2,100,unit='sc',description='Milho saco'),fixture(34,50,100)
conv=uid(80)
run(f"insert into public.conversoes_embalagem_fiscal(id,fazenda_id,estoque_id,descricao_fiscal,unidade_embalagem,unidade_estoque,fator,criado_por) values('{conv}','{farm}','{stock}','milho saco','sc','kg',25,'{user}')")
race(receive(d,50,conversion=conv),receive(e,50))
# Per-receipt rounding to four decimal places is intentional.
assert_eq(balances(),dict(saldo=400,alternativo=0,custo=1.925,movimentos=5,despesas=5,valor=570,valor_movimentos=570))
assert_eq(run(f"select count(*) from public.movimentacoes_estoque where conversao_embalagem_id='{conv}'"),'1')
print('FISCAL_CONCURRENCY_QA: PASS (3 pairs, 6 concurrent calls, observed lock waits, no duplicated expense or receipt)')

# Add only the synthetic table contracts required by the exact consumption trigger.
run("""
create table public.lotes(id uuid primary key,fazenda_id uuid not null,ativo boolean not null default true);
create table public.receitas_racao(id uuid primary key,fazenda_id uuid not null,unique(fazenda_id,id));
create table public.versoes_receita_racao(id uuid primary key,fazenda_id uuid not null,receita_id uuid not null);
create table public.fabricacoes_racao(id uuid primary key,fazenda_id uuid not null,versao_id uuid not null,estoque_saida_id uuid not null);
create table public.planos_suplementacao(id uuid primary key,fazenda_id uuid not null,lote_id uuid not null,inicio date not null,dias integer not null,produto_snapshot jsonb not null);
create table public.consumos_suplementacao(id uuid primary key,fazenda_id uuid not null,plano_id uuid not null,usuario_id uuid not null default auth.uid(),data_consumo date not null,quantidade_kg numeric(14,3) not null,cabecas integer not null,destino_custo_venda text not null,estoque_id uuid,lote_id uuid,custo_kg numeric(14,4),custo_total numeric(14,2),movimentacao_id uuid,unique(fazenda_id,plano_id,data_consumo));
grant insert,select on public.consumos_suplementacao to authenticated;
""")
load('prototipo-distribuicao-racao-nao-aplicar.sql')
run("""
alter function private.registrar_consumo_suplemento() security definer;
revoke all on function private.registrar_consumo_suplemento() from public,anon,authenticated;
create trigger qa_consume before insert on public.consumos_suplementacao for each row execute function private.registrar_consumo_suplemento();
""")
feed,recipe,version,batch,lot1,lot2=[uid(i) for i in range(200,206)]
plans=[uid(i) for i in range(210,214)]
run(f"""insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values('{feed}','{farm}','Concentrado QA','kg',100,2.5);
insert into public.lotes(id,fazenda_id) values('{lot1}','{farm}'),('{lot2}','{farm}');
insert into public.receitas_racao(id,fazenda_id) values('{recipe}','{farm}');
insert into public.versoes_receita_racao(id,fazenda_id,receita_id) values('{version}','{farm}','{recipe}');
insert into public.fabricacoes_racao(id,fazenda_id,versao_id,estoque_saida_id) values('{batch}','{farm}','{version}','{feed}');
""")
for i,p in enumerate(plans):
    lot=lot1 if i%2==0 else lot2
    snapshot=json.dumps({'estoque_id':feed})
    run(f"insert into public.planos_suplementacao(id,fazenda_id,lote_id,inicio,dias,produto_snapshot) values('{p}','{farm}','{lot}',{day}-1,30,'{snapshot}'::jsonb)")
def consume(n,plan,qty,destination='venda'):
    return f"with c as (insert into public.consumos_suplementacao(id,fazenda_id,plano_id,data_consumo,quantidade_kg,cabecas,destino_custo_venda) values('{uid(n)}','{farm}','{plan}',{day},{qty},20,'{destination}') returning id) select id from c"
def consumption_snapshot():
    return json.loads(run(f"""select json_build_object('saldo',(select quantidade_atual from public.estoque where id='{feed}'),'custo',(select custo_medio from public.estoque where id='{feed}'),'consumos',(select count(*) from public.consumos_suplementacao),'movimentos',(select count(*) from public.movimentacoes_estoque where estoque_id='{feed}'),'custo_consumo',(select sum(custo_total) from public.consumos_suplementacao),'despesas',(select count(*) from public.transacoes),'receita_vinculada',(select count(*) from public.consumos_suplementacao where receita_racao_id='{recipe}'))"""))
# Separate lots cannot jointly consume more than the available 100 kg.
race(consume(220,plans[0],60),consume(221,plans[1],60,'outra_receita'),'Estoque insuficiente')
assert_eq(consumption_snapshot(),dict(saldo=40,custo=2.5,consumos=1,movimentos=1,custo_consumo=150,despesas=5,receita_vinculada=1))
# Same plan/date with distinct IDs: uniqueness violation rolls back the trigger's debit.
race(consume(222,plans[2],10),consume(223,plans[2],10),'duplicate key value')
assert_eq(consumption_snapshot(),dict(saldo=30,custo=2.5,consumos=2,movimentos=2,custo_consumo=175,despesas=5,receita_vinculada=2))
# Receipt locks the shared stock first; the waiting consumption uses the new weighted cost.
f=fixture(35,70,210,origin='importacao')
race(receive(f,70,feed),consume(224,plans[3],20,'outra_receita'))
assert_eq(consumption_snapshot(),dict(saldo=80,custo=2.85,consumos=3,movimentos=4,custo_consumo=232,despesas=6,receita_vinculada=3))
assert_eq(run("select sum(custo_total) from public.consumos_suplementacao where destino_custo_venda='venda'"),'175.00')
assert_eq(run("select sum(custo_total) from public.consumos_suplementacao where destino_custo_venda='outra_receita'"),'57.00')
print('CONSUMPTION_CONCURRENCY_QA: PASS (3 pairs, 6 concurrent calls, observed lock waits, correct cost allocation)')

# Exercise the metadata-only grant with a synthetic owner policy. Not full production RLS.
run("""
alter table public.estoque add column categoria text, add column estoque_minimo numeric, add column consumo_medio_dia numeric;
alter table public.estoque enable row level security;
create policy qa_owner_read on public.estoque for select to authenticated using(exists(select 1 from public.fazendas f where f.id=estoque.fazenda_id and f.proprietario_id=auth.uid()));
create policy qa_owner_update on public.estoque for update to authenticated using(exists(select 1 from public.fazendas f where f.id=estoque.fazenda_id and f.proprietario_id=auth.uid())) with check(exists(select 1 from public.fazendas f where f.id=estoque.fazenda_id and f.proprietario_id=auth.uid()));
revoke update on public.estoque from public,anon,authenticated;
""")
load('prototipo-metadados-estoque-nao-aplicar.sql')
before=consumption_snapshot()
call(f"with u as (update public.estoque set nome='Concentrado revisado',categoria='Ração',estoque_minimo=10,consumo_medio_dia=5 where id='{feed}' returning id) select id from u")
assert_eq(run(f"select nome from public.estoque where id='{feed}'"),'Concentrado revisado')
for col,value in [('quantidade_atual','999'),('custo_medio','0'),('unidade',"'g'")]:
    try:
        call(f"with u as (update public.estoque set {col}={value} where id='{feed}' returning id) select id from u")
    except RuntimeError as exc:
        assert 'permission denied' in str(exc),str(exc)
    else:
        raise AssertionError('protected column was writable: '+col)
other=uid(299)
run(f"insert into public.fazendas(id,nome,proprietario_id) values('{other}','Outra QA','{other}');insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values('{other}','{other}','Externo','kg',0,0)")
call(f"with u as (update public.estoque set nome='Invadido' where id='{other}' returning id) select count(*) from u")
assert_eq(run(f"select nome from public.estoque where id='{other}'"),'Externo')
assert_eq(consumption_snapshot(),before)
print('STOCK_METADATA_QA: PASS (metadata allowed, three protected columns denied, external row unchanged)')

# Count correction is auditable and does not invent another financial transaction.
load('prototipo-ajuste-inventario-estoque-nao-aplicar.sql')
def adjust(n,expected,counted,cost=2.85,stockid=feed,farmid=farm):
    return f"public.ajustar_inventario_estoque('{farmid}','{uid(n)}','{stockid}',{expected},{cost},{counted},'Conferência física de estoque QA')"
race(adjust(310,80,75),adjust(310,80,75))
assert_eq(run("select count(*) from public.ajustes_inventario_estoque"),'1')
race(adjust(311,75,82),adjust(312,75,85),'Saldo ou custo mudou')
assert_eq(run("select count(*) from public.ajustes_inventario_estoque"),'2')
assert_eq(consumption_snapshot(),dict(saldo=82,custo=2.85,consumos=3,movimentos=6,custo_consumo=232,despesas=6,receita_vinculada=3))
assert_eq(run("select sum(valor_total) from public.movimentacoes_estoque where motivo='Ajuste de inventário físico'"),'34.20')
for expr,error in [(adjust(313,82,82),'Nenhuma diferença'),(adjust(314,82,-1),'Contagem ou justificativa'),(adjust(315,82,81,9),'Saldo ou custo mudou'),(adjust(316,0,1,1,other,other),'Fazenda indisponível'),(adjust(310,80,74),'Identificador de ajuste')]:
    try:
        call(expr)
    except RuntimeError as exc:
        assert error in str(exc),str(exc)
    else:
        raise AssertionError('invalid adjustment accepted')
assert_eq(run("select count(*) from public.ajustes_inventario_estoque"),'2')
print('STOCK_ADJUSTMENT_QA: PASS (two real concurrency pairs, five invalid requests blocked, two audit records, no new expense)')
