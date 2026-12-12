"""Concurrent real PostgreSQL sessions; use ONLY the disposable QA database."""
import concurrent.futures
import json
import os
from pathlib import Path
import subprocess
import threading

if os.environ.get("PGDATABASE") != "fazenda_offline_qa" or os.environ.get("PGHOST") not in ("127.0.0.1", "localhost"):
    raise SystemExit("Refusing to run outside disposable local QA database")

def psql(sql):
    p = subprocess.run(["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1"], input=sql,
                       text=True, capture_output=True, timeout=25, check=False)
    if p.returncode:
        raise RuntimeError(p.stderr)
    return p.stdout.strip()

# Share the same fixtures and actual SQL prototype as the sequential regression.
setup = Path("scripts/sql/qa-sync-pesagem-offline.sql").read_text().split("set local role authenticated;", 1)[0]
setup = setup.replace(r"\ir prototipo-sync-pesagem-offline-nao-aplicar.sql",
                      r"\i scripts/sql/prototipo-sync-pesagem-offline-nao-aplicar.sql")
psql(setup + "\ncommit;")
farm = "10000000-0000-4000-8000-000000000001"
owner = "20000000-0000-4000-8000-000000000001"
animal = "30000000-0000-4000-8000-000000000001"
lot = "40000000-0000-4000-8000-000000000001"

def race(ids, days, weights):
    gate = threading.Barrier(2)
    def submit(i):
        gate.wait(timeout=5)
        output = psql(f"""
begin;
set local statement_timeout='12s';
set local role authenticated;
select set_config('request.jwt.claim.sub','{owner}',true);
select public.sincronizar_pesagem_offline('{farm}','{ids[i]}','{animal}','{lot}',
(now() at time zone 'America/Belem')::date-{days[i]}, {weights[i]}, 'QA simultânea');
select pg_sleep(0.8);
commit;
""")
        records = [json.loads(line) for line in output.splitlines() if line.startswith("{")]
        assert len(records) == 1, output
        return records[0]
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        return list(pool.map(submit, range(2)))

op1 = "50000000-0000-4000-8000-000000000011"
result = race([op1, op1], [1, 1], [423.25, 423.25])
assert all(r["status"] == "confirmado" and r["id"] == op1 for r in result), result
assert sorted(r["reenvio"] for r in result) == [False, True], result
print("OFFLINE_SYNC_RACE PASS two concurrent retries, one insert")

result = race(["50000000-0000-4000-8000-000000000012",
               "50000000-0000-4000-8000-000000000013"], [2, 2], [395, 396])
assert sorted(r["status"] for r in result) == ["confirmado", "conflito"], result
assert next(r for r in result if r["status"] == "conflito")["motivo"] == "pesagem_na_data", result
assert psql("select count(*) from public.pesagens;") == "2"
assert psql("select count(*) from private.pesagens_offline_recibos;") == "2"
assert psql(f"select peso_atual from public.animais where id='{animal}';") == "423.25"
print("OFFLINE_SYNC_RACE PASS distinct IDs same animal/date; history preserved, latest weight unchanged")
