"""Fail closed when the approved QA migration order or exact SQL bytes drift."""
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
manifest = json.loads((ROOT / "scripts/sql/v3-candidate-manifest.json").read_text())
if manifest["format"] != "fv-v3-candidate-manifest-v1" or manifest["status"] != "QA_ONLY_NOT_AUTHORIZED_FOR_PRODUCTION":
    raise SystemExit("Invalid candidate manifest or production authorization marker")
entries = manifest["scripts"]
paths = [item["path"] for item in entries]
if len(paths) != 26 or len(set(paths)) != 26:
    raise SystemExit("Candidate list must contain exactly 26 distinct scripts")
qa = (ROOT / "scripts/sql/qa-baseline-v3-fiscal-financeiro.sql").read_text()
third = qa.split("-- Third rehearsal", 1)[1].split("-- Fourth rehearsal", 1)[0]
actual = ["scripts/sql/" + line[4:] for line in third.splitlines() if line.startswith("\\ir ")]
if actual != paths:
    raise SystemExit("Unified rehearsal order differs from approved manifest")
for item in entries:
    path, expected = item["path"], item["git_blob_sha1"]
    if not re.fullmatch(r"scripts/sql/prototipo-[a-z0-9-]+-nao-aplicar\.sql", path):
        raise SystemExit("Unexpected candidate path: " + path)
    if not re.fullmatch("[0-9a-f]{40}", expected):
        raise SystemExit("Invalid pinned hash: " + path)
    data = (ROOT / path).read_bytes()
    actual = hashlib.sha1(b"blob " + str(len(data)).encode("ascii") + b"\0" + data).hexdigest()
    if actual != expected:
        raise SystemExit("Candidate bytes changed; requalify and review manifest: " + path)
print("V3_CANDIDATE_MANIFEST_QA PASS 26 exact approved SQL blobs and rehearsal order; QA only")
