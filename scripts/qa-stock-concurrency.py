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
