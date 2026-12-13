"""Test real concurrent transactions on a disposable PostgreSQL database.
Uses the exact recipe, manufacturing, overhead and reversal SQL prototypes, not Supabase credentials.
Minimal synthetic schema: not a full database migration or end-to-end app test.
"""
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
def tx(expr): return f"begin;set local role authenticated;set local statement_timeout='15s';select set_config('request.jwt.claim.sub','{user}',true);select {expr};"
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
def snapshot():
    return json.loads(run(f"""select json_build_object('ingredient',(select quantidade_atual from public.estoque where id='{stock}'),'product',(select quantidade_atual from public.estoque where id='{dest}'),'batches',(select count(*) from public.fabricacoes_racao),'movements',(select count(*) from public.movimentacoes_estoque),'reversals',(select count(*) from public.estornos_fabricacao_racao),'expenses',(select count(*) from public.transacoes))"""))
load('qa-concorrencia-bootstrap.sql')
for name in ('receitas-racao','fabricacao-racao','custeio-fabricacao','estorno-fabricacao'):
    load(f'prototipo-{name}-nao-aplicar.sql')
run(f"insert into public.fazendas(id,nome,proprietario_id) values('{farm}','QA descartável','{user}');insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values('{stock}','{farm}','Milho','kg',150,2),('{dest}','{farm}','Produto','kg',0,0)")
version=call(f"public.salvar_versao_receita_racao('{farm}',null,'Receita QA',0,'Cadastro inicial','[{{\"estoque_id\":\"{stock}\",\"quantidade_kg\":100}}]'::jsonb)")
assert len(version)==36,version
day="(now() at time zone 'America/Belem')::date"
def fab(id,kg): return f"public.fabricar_racao('{farm}','{id}','{version}','{dest}',{kg},{kg},{day},'')"
def reverse(id,batch): return f"public.estornar_fabricacao_racao('{farm}','{id}','{batch}','Registro equivocado de QA')"
a,b,c,d,e,f=[uid(i) for i in range(10,16)]
# Same id, two actual sessions: exactly one batch and debit.
race(fab(a,50),fab(a,50))
assert_eq(snapshot(),dict(ingredient=100,product=50,batches=1,movements=2,reversals=0,expenses=0))
# Different ids compete for the same 100 kg balance; 80+80 is impossible.
race(fab(b,80),fab(c,80),'Saldo ou custo de ingrediente insuficiente')
assert_eq(snapshot(),dict(ingredient=20,product=130,batches=2,movements=4,reversals=0,expenses=0))
# Idempotent concurrent reversal of latest untouched batch.
race(reverse(d,b),reverse(d,b))
assert_eq(snapshot(),dict(ingredient=100,product=50,batches=2,movements=6,reversals=1,expenses=0))
# New production changes token; concurrent reversal of the preceding production must fail.
call(fab(e,30))
race(fab(f,20),reverse(uid(16),e),'Estoque movimentado ou alterado após fabricação')
assert_eq(snapshot(),dict(ingredient=50,product=100,batches=4,movements=10,reversals=1,expenses=0))
assert_eq(run(f"select custo_medio from public.estoque where id='{dest}'"),'2.0000')
print('STOCK_CONCURRENCY_QA: PASS (4 pairs, 8 concurrent calls, actual lock waits, no double debit or expense)')


# Exercise consumption reversal and offline synchronization together with the exact
# recipe/manufacturing reversal schema already loaded above. Minimal fixtures for
# related modules; no production DB and no claim of full RLS in fixture tables.
run("""
create table public.lotes(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),ativo boolean not null);
create table public.planos_suplementacao(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),lote_id uuid not null references public.lotes(id),inicio date not null,dias integer not null,produto_snapshot jsonb not null);
create table public.revisoes_destino_alimentacao(fazenda_id uuid not null,consumo_id uuid);
create table public.fechamentos_recria(fazenda_id uuid not null,lote_id uuid not null,data_saida date not null);
""")
load('consumos-suplementacao.sql')
run("""
alter table public.consumos_suplementacao add constraint qa_consumo_fazenda_id unique(fazenda_id,id);
alter table public.consumos_suplementacao add column receita_racao_id uuid,add column destino_custo_venda text not null default 'revisar';
""")
source=(SQL/'prototipo-estorno-consumo-nao-aplicar.sql').read_text()
marker='CREATE OR REPLACE FUNCTION public.exportar_dados_fazenda'
assert source.count(marker)==1
# Keep production reversal and trigger definitions unchanged; export function is
# separately tested and needs tables outside this concurrency fixture.
run(source.split(marker)[0])
load('prototipo-sync-consumo-offline-nao-aplicar.sql')
lot1,lot2,plan1,plan2,old,new,other,rev1,rev2=[uid(i) for i in range(30,39)]
run(f"""insert into public.lotes values('{lot1}','{farm}',true),('{lot2}','{farm}',true);
insert into public.planos_suplementacao values('{plan1}','{farm}','{lot1}',{day},30,'{{"estoque_id":"{dest}"}}'),('{plan2}','{farm}','{lot2}',{day},30,'{{"estoque_id":"{dest}"}}');""")
def consume(op,plan,lot,grams):
    return f"public.sincronizar_consumo_offline('{farm}','{op}','{plan}','{lot}','{dest}',{day},{grams},10,'QA','venda')"
def undo(op,consumption):
    return f"public.estornar_consumo_suplemento('{farm}','{op}','{consumption}','Correção de registro de QA')"
def feed_state():
    return json.loads(run(f"""select json_build_object('saldo',(select quantidade_atual from public.estoque where id='{dest}'),'custo',(select custo_medio from public.estoque where id='{dest}'),'originais',(select count(*) from public.consumos_suplementacao),'validos',(select count(*) from public.consumos_suplementacao_validos),'kg_validos',(select coalesce(sum(quantidade_kg),0) from public.consumos_suplementacao_validos),'estornos',(select count(*) from public.estornos_consumo_suplemento),'recibos',(select count(*) from offline_internal.consumos_recibos),'movimentos',(select count(*) from public.movimentacoes_estoque),'despesas',(select count(*) from public.transacoes))"""))
# Two concurrent identical offline submissions, then two identical reversal requests.
race(consume(old,plan1,lot1,15000),consume(old,plan1,lot1,15000))
assert_eq(feed_state(),dict(saldo=85,custo=2,originais=1,validos=1,kg_validos=15,estornos=0,recibos=1,movimentos=11,despesas=0))
race(undo(rev1,old),undo(rev1,old))
assert_eq(feed_state(),dict(saldo=100,custo=2,originais=1,validos=0,kg_validos=0,estornos=1,recibos=1,movimentos=12,despesas=0))
ack=json.loads(call(consume(old,plan1,lot1,15000)))
assert_eq(ack['motivo'],'registro_alterado_ou_excluido')
assert_eq(json.loads(call(consume(new,plan1,lot1,12000)))['status'],'confirmado')
assert_eq(feed_state(),dict(saldo=88,custo=2,originais=2,validos=1,kg_validos=12,estornos=1,recibos=2,movimentos=13,despesas=0))
# Later consumption wins stock lock; reversing the earlier corrected record
# must fail rather than resurrecting obsolete quantity/cost.
race(consume(other,plan2,lot2,10000),undo(rev2,new),'Estoque alterado após consumo')
assert_eq(feed_state(),dict(saldo=78,custo=2,originais=3,validos=2,kg_validos=22,estornos=1,recibos=3,movimentos=14,despesas=0))
assert_eq(call(undo(rev1,old)),rev1)
assert_eq(feed_state(),dict(saldo=78,custo=2,originais=3,validos=2,kg_validos=22,estornos=1,recibos=3,movimentos=14,despesas=0))
print('OFFLINE_CONSUMPTION_REVERSAL_CONCURRENCY_QA PASS 3 additional lock races; original history retained; stale replay rejected; corrected 12 kg + 10 kg; no expense')


# Separate physical recovery of this synthetic database, including manufacturing
# and consumption compensation history not present in the monthly fixture.
import tempfile, hashlib
assert os.environ.get('PGPASSWORD')=='qa_local_only'
source_db='fazenda_concurrency_qa'
target_db='fazenda_stock_restore_qa'
def command(*args):
    p=subprocess.run(args,capture_output=True,text=True,timeout=60,check=True)
    return p.stdout
def fingerprint():
    tables=json.loads(run("""select jsonb_agg(jsonb_build_array(n.nspname,c.relname) order by n.nspname,c.relname)
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('public','private','offline_internal','auth') and c.relkind='r'"""))
    result={}
    for schema,table in tables:
        ident='"'+schema.replace('"','""')+'"."'+table.replace('"','""')+'"'
        result[schema+'.'+table]=run("select count(*)||':'||md5(coalesce(string_agg(to_jsonb(t)::text,E'\\n' order by to_jsonb(t)::text),'')) from "+ident+" t")
    ddl=command('pg_dump','--schema-only','--dbname',os.environ['PGDATABASE'])
    ddl='\n'.join(line for line in ddl.splitlines() if not line.startswith(('\\restrict ','\\unrestrict ','--')))
    return result,hashlib.sha256(ddl.encode()).hexdigest()
before=fingerprint()
assert before[0]['public.estornos_fabricacao_racao'].startswith('1:')
assert before[0]['public.estornos_consumo_suplemento'].startswith('1:')
assert before[0]['offline_internal.consumos_recibos'].startswith('3:')
expected_feed=feed_state()
expected_stock=snapshot()
# createdb fails if target already exists. Never clean/drop a preexisting DB.
command('createdb',target_db)
try:
    with tempfile.TemporaryDirectory(prefix='fv-stock-restore-') as work:
        archive=str(pathlib.Path(work)/'stock.dump')
        command('pg_dump','--format=custom','--file',archive,'--dbname',source_db)
        command('pg_restore','--exit-on-error','--single-transaction','--dbname',target_db,archive)
        os.environ['PGDATABASE']=target_db
        assert_eq(fingerprint(),before)
        assert_eq(feed_state(),expected_feed)
        assert_eq(snapshot(),expected_stock)
        # Replay the already reversed original, the valid correction, and
        # both recorded compensation operations; commit each on restored QA.
        assert_eq(json.loads(call(consume(old,plan1,lot1,15000)))['motivo'],'registro_alterado_ou_excluido')
        ack=json.loads(call(consume(new,plan1,lot1,12000)))
        assert_eq(ack['status'],'confirmado')
        assert_eq(ack['reenvio'],True)
        assert_eq(call(undo(rev1,old)),rev1)
        assert_eq(call(reverse(d,b)),d)
        assert_eq(fingerprint(),before)
        blocked=subprocess.run(PSQL+['-c','set role authenticated; select * from offline_internal.consumos_recibos'],capture_output=True,text=True,timeout=20)
        assert blocked.returncode!=0 and 'permission denied' in blocked.stderr
        print(f'STOCK_BACKUP_RESTORE_QA PASS {len(before[0])} tables, exact rows and schema, manufacture/consumption reversals and offline replays')
finally:
    os.environ['PGDATABASE']=source_db
    command('dropdb',target_db)
