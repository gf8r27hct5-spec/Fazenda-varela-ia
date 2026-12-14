"""Restore the migrated captured DDL in the disposable PostgreSQL 17 CI service."""
import hashlib
import json
import os
import re
import subprocess

SOURCE = "fazenda_baseline_v3_qa"
TARGET = "fazenda_baseline_v3_restore_qa"
assert os.environ.get("PGHOST") == "127.0.0.1"
assert os.environ.get("PGUSER") == "postgres"
assert os.environ.get("PGPASSWORD") == "qa_local_only"
assert os.environ.get("PGDATABASE") == SOURCE
container = os.environ["QA_POSTGRES_CONTAINER"]
assert re.fullmatch(r"[a-f0-9]{12,64}", container)

def command(*args, data=None):
    return subprocess.run(["docker", "exec", "-i", container, *args],
                          input=data, stdout=subprocess.PIPE, check=True,
                          timeout=120).stdout

def sql(db, query):
    assert db in (SOURCE, TARGET)
    return command("psql", "-U", "postgres", "-XqAt", "-v", "ON_ERROR_STOP=1",
                   "-d", db, "-c", query).decode().strip()

assert sql(SOURCE, "select current_setting('server_version_num')::int/10000") == "17"
assert sql(SOURCE, "select string_agg(nome,',' order by nome) from public.fazendas") == "Fazenda QA A,Fazenda QA B"
assert sql(SOURCE, "select count(*) from public.transacoes") == "2"

def identifier(value):
    return '"' + value.replace('"', '""') + '"'

def literal(value):
    return "NULL" if value is None else "'" + str(value).replace("'", "''") + "'"

def data_signature(db):
    tables = json.loads(sql(db, """
    select jsonb_agg(jsonb_build_array(n.nspname,c.relname) order by n.nspname,c.relname)
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('public','private','offline_internal','auth') and c.relkind='r'
    """))
    return {schema+"."+table: sql(db, "select count(*)||':'||md5(coalesce(string_agg(to_jsonb(t)::text,E'\\n' order by to_jsonb(t)::text),'')) from "+identifier(schema)+"."+identifier(table)+" t") for schema,table in tables}

def ddl_signature(db):
    raw = command("pg_dump", "-U", "postgres", "--schema-only", "-d", db).decode()
    normalized = "\n".join(line for line in raw.splitlines() if not line.startswith(("\\restrict ", "\\unrestrict ", "--")))
    return hashlib.sha256(normalized.encode()).hexdigest()

def owner_call(db, user, expression):
    return sql(db, "begin; set local role authenticated; do $$ begin perform set_config('request.jwt.claim.sub',"+literal(user)+",true);end $$; select "+expression+"; commit;")

before = data_signature(SOURCE)
assert len(before) >= 58
receipts = [
    ("private.pesagens_offline_recibos", "pesagem", ["animal_id","lote_id","data_pesagem","peso_kg","observacoes"]),
    ("private.leite_offline_recibos", "leite", ["data_producao","litros","preco_litro"]),
    ("offline_internal.consumos_recibos", "consumo", ["plano_id","lote_id","estoque_id","data_consumo","quantidade_gramas","cabecas","observacoes","destino_custo_venda"]),
    ("offline_internal.silagem_recibos", "silagem", ["silo_id","lote_id","data_movimento","quantidade_gramas","cabecas","observacoes","destino_custo_venda"]),
    ("offline_internal.despesas_recibos", "despesa", None),
    ("offline_internal.notas_recibos", "nota", None),
]
for table, _, _ in receipts:
    assert before[table].startswith("1:"), table

# Create a new disposable database, never overwrite one.
command("createdb", "-U", "postgres", TARGET)
try:
    archive = command("pg_dump", "-U", "postgres", "--format=custom", "-d", SOURCE)
    assert archive.startswith(b"PGDMP")
    command("pg_restore", "-U", "postgres", "--exit-on-error", "--single-transaction", "-d", TARGET, data=archive)
    assert data_signature(TARGET) == before, "restored data mismatch"
    assert ddl_signature(TARGET) == ddl_signature(SOURCE), "restored DDL/ACL/RLS mismatch"
    for table, mode, fields in receipts:
        row = json.loads(sql(TARGET, "select to_jsonb(t) from "+table+" t"))
        payload = row.get("payload", row)
        args = [literal(row["fazenda_id"]), literal(row["operacao_id"])]
        if fields is None:
            if mode == "despesa":
                payload = dict(payload, tipo="despesa")
            args.append(literal(json.dumps(payload, ensure_ascii=False))+"::jsonb")
        else:
            args.extend(literal(payload[k]) for k in fields)
        ack = json.loads(owner_call(TARGET, row["usuario_id"], "public.sincronizar_"+mode+"_offline("+",".join(args)+")"))
        assert ack["status"] == "confirmado" and ack["reenvio"] is True, (mode, ack)
        # Both roles must be denied direct receipt access after restore.
        for role in ("anon", "authenticated"):
            assert sql(TARGET, "select has_table_privilege('"+role+"','"+table+"','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,MAINTAIN')") == "f"
    for farm, owner in (("10000000-0000-4000-8000-000000000001","20000000-0000-4000-8000-000000000001"),("10000000-0000-4000-8000-000000000002","20000000-0000-4000-8000-000000000002")):
        expression = "public.exportar_dados_fazenda_v2("+literal(farm)+")"
        a = json.loads(owner_call(SOURCE, owner, expression))
        b = json.loads(owner_call(TARGET, owner, expression))
        assert len(b["dados"]) == 49
        for field in ("formato","fazenda","dados","contagens","exclusoes"):
            assert a[field] == b[field], field
    assert data_signature(TARGET) == before, "committed replays changed recovered data"
    assert data_signature(SOURCE) == before, "source data changed"
    print(f"V3_BASELINE_RESTORE_QA PASS {len(before)} tables, DDL/ACL/RLS, two 49-table exports, six committed offline replays")
finally:
    command("dropdb", "-U", "postgres", TARGET)
