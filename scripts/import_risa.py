"""Convert the supplied RISA sponsor workbook to data/risa-raw.json, rows untouched (duplicates kept).
Usage: python scripts/import_risa.py "path/to/Sponsor Dataset.xlsx"  (needs openpyxl)"""
import datetime, hashlib, json, pathlib, sys
import openpyxl

src = pathlib.Path(sys.argv[1])
SHEETS = {"Event": "event", "Targets": "targets", "Brands": "brands", "Sponsor contacts": "contacts",
          "Sponsor campaigns": "campaigns", "Sponsor interactions": "interactions",
          "Brand qualification": "qualifications", "Partner opportunities": "opportunities",
          "Opportunity history": "opportunity_history", "Sponsor activations": "activations",
          "Read me": "readme", "Field guide": "field_guide"}

def cell(v):
    if isinstance(v, datetime.datetime):
        return v.strftime("%Y-%m-%dT%H:%M:%S+05:30")  # source timestamps are IST
    return int(v) if isinstance(v, float) and v.is_integer() else v

wb = openpyxl.load_workbook(src, data_only=True)
out = {"provenance": {"source_file": src.name, "sha256": hashlib.sha256(src.read_bytes()).hexdigest(),
                      "note": "Rows copied unchanged from the supplied workbook, including import-retry duplicates."},
       "tables": {}}
for sheet, name in SHEETS.items():
    rows = [r for r in wb[sheet].iter_rows(values_only=True) if any(v is not None for v in r)]
    out["tables"][name] = [{k: cell(v) for k, v in zip(rows[0], r) if k} for r in rows[1:]]
pathlib.Path("data/risa-raw.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print({k: len(v) for k, v in out["tables"].items()})
