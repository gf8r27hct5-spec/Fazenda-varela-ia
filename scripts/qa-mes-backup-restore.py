"""Restore the complete synthetic monthly PostgreSQL database, never a Supabase project."""
import hashlib
import json
import os
import subprocess
import tempfile
import sys
from decimal import Decimal
from pathlib import Path

SOURCE = "fazenda_mes_integrado_qa"
TARGET = "fazenda_mes_restore_qa"
assert sys.argv[1:] in ([], ["--extended"]), "invalid QA options"
EXTENDED = sys.argv[1:] == ["--extended"]
assert os.environ.get("PGHOST") == "127.0.0.1", "local service only"
assert os.environ.get("PGUSER") == "postgres", "QA admin only"
assert os.environ.get("PGPASSWORD") == "qa_local_only", "QA credentials only"
def run(*args, capture=True):
    return subprocess.run(args, check=True, text=True, capture_output=capture).stdout
def sql(db, query):
    assert db in (SOURCE, TARGET)
    return run("psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-d", db, "-c", query).strip()
assert sql(SOURCE, "select count(*) from public.fazendas where nome='Fazenda fictícia mensal'") == "1"
assert sql(SOURCE, "select count(*) from public.transacoes") == "126"
def signature(db):
    tables = json.loads(sql(db, """
    select jsonb_agg(jsonb_build_array(n.nspname,c.relname) order by n.nspname,c.relname)
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('public','private','offline_internal','auth') and c.relkind='r'
    """))
    data = {}
    for schema, table in tables:
        ident = '"' + schema.replace('"','""') + '"."' + table.replace('"','""') + '"'
        data[schema+"."+table] = sql(db, "select count(*)||':'||md5(coalesce(string_agg(to_jsonb(t)::text,E'\\n' order by to_jsonb(t)::text),'')) from "+ident+" t")
    return data
def schema_signature(db):
    raw = run("pg_dump", "--schema-only", "--dbname", db)
    # Ignore randomized psql restrict token and version comments, not DDL.
    normalized = "\n".join(line for line in raw.splitlines() if not line.startswith(("\\restrict ", "\\unrestrict ", "--")))
    return hashlib.sha256(normalized.encode()).hexdigest()
before = signature(SOURCE)
assert len(before) >= 25
assert before["offline_internal.notas_recibos"].startswith("1:")
assert before["public.estornos_pagamento"].startswith("2:" if EXTENDED else "1:")
if EXTENDED:
    assert len(before) >= 58
    assert before['public.ajustes_inventario_estoque'].startswith('1:')
    assert before["public.pagamentos_transacao"].startswith("6:")
    assert before["public.estornos_fabricacao_racao"].startswith("1:")
    assert before["public.estornos_consumo_suplemento"].startswith("1:")
assert before["private.leite_offline_recibos"].startswith("30:")
# No --clean or drop of an existing target. Fail if target already exists.
run("createdb", TARGET)
try:
    with tempfile.TemporaryDirectory(prefix="fv-month-restore-") as work:
        archive = str(Path(work)/"monthly.dump")
        run("pg_dump", "--format=custom", "--file", archive, "--dbname", SOURCE)
        run("pg_restore", "--exit-on-error", "--single-transaction", "--dbname", TARGET, archive)
        assert signature(TARGET) == before, "table data/count mismatch"
        assert schema_signature(TARGET) == schema_signature(SOURCE), "DDL/ACL/RLS mismatch"
    note = json.loads(sql(TARGET,"select to_jsonb(r) from offline_internal.notas_recibos r limit 1"))
    def literal(value):
        return "'" + str(value).replace("'","''") + "'"
    payload = literal(json.dumps(note["payload"], ensure_ascii=False, separators=(",",":")))
    op = literal(note["operacao_id"])
    farm = literal(note["fazenda_id"])
    owner = literal(note["usuario_id"])
    replay = sql(TARGET, f"""
    begin;
    set local role authenticated;
    do $$ begin perform set_config('request.jwt.claim.sub',{owner},true);end $$;
    select public.sincronizar_nota_offline({farm},{op},{payload}::jsonb);
    rollback;
    """)
    ack = json.loads(replay)
    assert ack["status"] == "confirmado" and ack["reenvio"] is True, ack
    assert signature(TARGET) == before, "replay changed recovered data"
    # The simulated blocked sale was subsequently cancelled. A recovered
    # draft must not become executable again after disaster recovery.
    draft = json.loads(sql(TARGET,"select to_jsonb(r) from public.registros_ia r where estado='cancelado' and resultado->>'tipo'='venda' limit 1"))
    assert draft["confirmado"] is False and draft["operacao_id"] is None
    denied = subprocess.run(["psql","-XqAt","-v","ON_ERROR_STOP=1","-d",TARGET,"-c",
        f"begin; set local role authenticated; select set_config('request.jwt.claim.sub',{literal(draft['usuario_id'])},true); select public.finalizar_registro_ia({literal(draft['id'])},'confirmar',{literal(json.dumps(draft['resultado']))}::jsonb); commit;"],
        capture_output=True,text=True,timeout=20)
    assert denied.returncode != 0 and "Rascunho expirado ou já finalizado" in denied.stderr
    assert signature(TARGET) == before, "cancelled AI draft changed recovered data"
    # Restored grants still prevent private receipt reads from authenticated.
    blocked = subprocess.run(["psql","-XqAt","-v","ON_ERROR_STOP=1","-d",TARGET,"-c",
        "set role authenticated; select * from offline_internal.notas_recibos;"],capture_output=True,text=True)
    assert blocked.returncode != 0 and "permission denied" in blocked.stderr
    assert Decimal(sql(TARGET,"select sum(quantidade_atual) from public.estoque")) == Decimal(299 if EXTENDED else 200)
    if EXTENDED:
        def owner_call(db, expression, user=owner):
            # Commit the replay, then compare durable state. A rollback alone
            # could conceal an unintended duplicate write.
            return sql(db, f"begin; set local role authenticated; do $$ begin perform set_config('request.jwt.claim.sub',{user},true);end $$; select {expression}; commit;")
        source_export = json.loads(owner_call(SOURCE, f"public.exportar_dados_fazenda_v2({farm})"))
        recovered_export = json.loads(owner_call(TARGET, f"public.exportar_dados_fazenda_v2({farm})"))
        for field in ("formato", "fazenda", "dados", "contagens", "exclusoes"):
            assert source_export[field] == recovered_export[field], field
        assert len(recovered_export["dados"]) == 49
        assert sum(recovered_export["contagens"].values()) == 876
        assert json.loads(owner_call(TARGET, f"public.sincronizar_nota_offline({farm},{op},{payload}::jsonb)"))["reenvio"] is True
        for table, rpc, linked in (
            ("estornos_fabricacao_racao","estornar_fabricacao_racao","fabricacao_id"),
            ("estornos_consumo_suplemento","estornar_consumo_suplemento","consumo_id"),
        ):
            row = json.loads(sql(TARGET, f"select to_jsonb(e) from public.{table} e"))
            args = ",".join(literal(row[k]) for k in ("fazenda_id","id",linked,"motivo"))
            assert owner_call(TARGET, f"public.{rpc}({args})") == row["id"]
        for row in recovered_export["dados"]["estornos_pagamento"]:
            args = ",".join(literal(row[k]) for k in ("fazenda_id","pagamento_id","id","data_estorno","motivo"))
            assert owner_call(TARGET, f"public.estornar_parcela_gerencial({args})") == row["id"]
        reversed_ids = {row["pagamento_id"] for row in recovered_export["dados"]["estornos_pagamento"]}
        for row in recovered_export["dados"]["pagamentos_transacao"]:
            if row["id"] in reversed_ids:
                continue
            cents = int(Decimal(str(row["valor"])) * 100)
            args = ",".join(literal(row[k]) for k in ("fazenda_id","transacao_id","chave_requisicao"))
            assert owner_call(TARGET, f"public.registrar_parcela_gerencial({args},{cents},{cents},{literal(row['data_pagamento'])})") == row["id"]
        adjustment = recovered_export["dados"]["ajustes_inventario_estoque"][0]
        args = ",".join(literal(adjustment[k]) for k in ("fazenda_id","id","estoque_id"))
        numeric = ",".join(str(Decimal(str(adjustment[k]))) for k in ("saldo_anterior","custo_unitario","saldo_contado"))
        assert owner_call(TARGET, f"public.ajustar_inventario_estoque({args},{numeric},{literal(adjustment['motivo'])})") == adjustment["id"]
        assert signature(TARGET) == before, "committed replays changed recovered state"
        print(f"EXTENDED_BACKUP_RESTORE_QA PASS {len(before)} tables, exact data and schema, 49-table logical export and committed idempotent fiscal/payment/manufacturing/consumption/inventory replays")
    else:
        print(f"MONTH_BACKUP_RESTORE_QA PASS {len(before)} tables, exact data, DDL/ACL/RLS, private receipts and idempotent fiscal replay")
finally:
    run("dropdb", TARGET)
