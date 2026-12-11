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
