"""Run actual concurrent payments on the committed, synthetic monthly fixture.
Run only after the report and restore tests, before dropping the disposable database.
"""
import os, subprocess, time, json
assert os.environ.get('PGDATABASE')=='fazenda_mes_integrado_qa'
assert os.environ.get('PGHOST')=='127.0.0.1'
assert os.environ.get('PGUSER')=='postgres'
assert os.environ.get('PGPASSWORD')=='qa_local_only'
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
farm='10000000-0000-4000-8000-000000000001'
user='20000000-0000-4000-8000-000000000001'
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


assert_eq(run("select count(*) from public.fazendas where nome='Fazenda fictícia mensal'"),'1')
assert_eq(run('select count(*) from public.transacoes'),'126')
t=run(f"select id from public.transacoes where fazenda_id='{farm}' and tipo='receita' and status='pendente' and origem='saida' and valor=3960 order by id limit 1")
assert len(t)==36
a,b,c,d,e=[uid(i) for i in range(100,105)]
day="(now() at time zone 'America/Belem')::date"
def pay(op,cents,expected):
    return f"public.registrar_parcela_gerencial('{farm}','{t}','{op}',{cents},{expected},{day})"
def reverse(op,payment):
    return f"public.estornar_parcela_gerencial('{farm}','{payment}','{op}',{day},'Correção concorrente fictícia')"
def state():
    return json.loads(run(f"""select json_build_object(
    'status',t.status,'valor',t.valor,'pago',coalesce(sum(p.valor) filter(where e.id is null),0),
    'saldo',t.valor-coalesce(sum(p.valor) filter(where e.id is null),0),
    'parcelas',count(p.id),'estornos',count(e.id))
    from public.transacoes t left join public.pagamentos_transacao p on p.transacao_id=t.id
    left join public.estornos_pagamento e on e.pagamento_id=p.id
    where t.id='{t}' group by t.id"""))
# Both sessions start from the same displayed amount.
race(pay(a,100000,396000),pay(a,100000,396000))
assert_eq(state(),dict(status='pendente',valor=3960,pago=1000,saldo=2960,parcelas=1,estornos=0))
race(pay(b,100000,296000),pay(c,100000,296000),'Saldo alterado: atualize a conferência')
assert_eq(state(),dict(status='pendente',valor=3960,pago=2000,saldo=1960,parcelas=2,estornos=0))
race(reverse(d,b),reverse(d,b))
assert_eq(state(),dict(status='pendente',valor=3960,pago=1000,saldo=2960,parcelas=2,estornos=1))
# Full payment races a second stale request and must not overpay.
race(pay(e,296000,296000),pay(uid(105),296000,296000),'Compromisso indisponível')
assert_eq(state(),dict(status='pago',valor=3960,pago=3960,saldo=0,parcelas=3,estornos=1))
assert_eq(call(pay(e,296000,296000)),e)
try:
    call(pay(b,100000,296000))
    raise AssertionError('Reenvio de pagamento estornado aceito')
except RuntimeError as exc:
    assert 'Solicitação reutilizada ou estornada' in str(exc)
try:
    call(reverse(uid(106),b))
    raise AssertionError('Estorno duplicado aceito')
except RuntimeError as exc:
    assert 'Pagamento já estornado' in str(exc)
assert_eq(state(),dict(status='pago',valor=3960,pago=3960,saldo=0,parcelas=3,estornos=1))
assert_eq(run('select count(*) from public.transacoes'),'126')
# Access control independent of browser and session flag.
foreign="begin;set local role authenticated;select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);"
try:
    run(foreign+f"select {pay(uid(107),100,100)};commit;")
    raise AssertionError('Pagamento por outra fazenda aceito')
except RuntimeError as exc:
    assert 'Fazenda indisponível' in str(exc)
print('SETTLEMENT_CONCURRENCY_QA PASS four pairs with observed lock waits; one receipt per operation; stale balances, overpayment, reversed replay and foreign owner blocked')
