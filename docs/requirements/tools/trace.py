#!/usr/bin/env python3
"""Check the requirements catalogue and regenerate the documents built from it.

requirements.yml is the single source of truth. This script:

  * validates it (unique ids, required fields, MoSCoW priority, status,
    dependencies that exist and contain no cycle, use cases that exist);
  * writes docs/requirements/traceability.md;
  * rewrites the generated requirements section of docs/requirements/srs.md.

Usage:
  python docs/requirements/tools/trace.py           # validate and regenerate
  python docs/requirements/tools/trace.py --check   # validate; fail if generated files are stale

Needs Python 3.9+ and PyYAML.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
REQ_DIR = HERE.parent
CATALOGUE = REQ_DIR / "requirements.yml"
USE_CASES = REQ_DIR / "use-cases.md"
TRACE = REQ_DIR / "traceability.md"
SRS = REQ_DIR / "srs.md"

BEGIN = "<!-- BEGIN GENERATED: requirements (edit requirements.yml, then run tools/trace.py) -->"
END = "<!-- END GENERATED: requirements -->"

ID_RE = re.compile(r"^(FR|NFR)\d{2}$")
REQUIRED = ["id", "title", "kind", "category", "priority", "source", "user", "system",
            "rationale", "fit", "depends", "release", "use_cases", "design", "tests", "status"]
PRIORITIES = ["must", "should", "could", "wont"]
STATUSES = ["proposed", "baselined", "changed", "implemented", "verified"]
RELEASE_RE = re.compile(r"^v\d+\.\d+\.\d+$")
NON_UC = {"all", "none (process)", "none (deployment)"}


def load() -> tuple[dict, list[dict]]:
    data = yaml.safe_load(CATALOGUE.read_text(encoding="utf-8"))
    return data, data["requirements"]


def use_case_ids() -> dict[str, str]:
    found = {}
    for m in re.finditer(r"^### (UC-\d{2}) (.+)$", USE_CASES.read_text(encoding="utf-8"), re.M):
        found[m.group(1)] = m.group(2).strip()
    return found


def validate(reqs: list[dict], ucs: dict[str, str]) -> list[str]:
    errors: list[str] = []
    ids = [r.get("id") for r in reqs]
    seen = set()
    for i in ids:
        if i in seen:
            errors.append(f"duplicate id {i}")
        seen.add(i)
    by_id = {r["id"]: r for r in reqs if "id" in r}
    for r in reqs:
        rid = r.get("id", "?")
        for f in REQUIRED:
            if f not in r or r[f] in (None, ""):
                errors.append(f"{rid}: missing field '{f}'")
        if not ID_RE.match(str(rid)):
            errors.append(f"{rid}: id must look like FR01 or NFR01")
        kind = r.get("kind")
        if kind == "functional" and not str(rid).startswith("FR"):
            errors.append(f"{rid}: functional requirement ids start with FR")
        if kind == "non-functional" and not str(rid).startswith("NFR"):
            errors.append(f"{rid}: non-functional requirement ids start with NFR")
        if r.get("priority") not in PRIORITIES:
            errors.append(f"{rid}: priority must be one of {PRIORITIES}")
        if r.get("status") not in STATUSES:
            errors.append(f"{rid}: status must be one of {STATUSES}")
        if not RELEASE_RE.match(str(r.get("release", ""))):
            errors.append(f"{rid}: release must look like v1.2.3")
        if not r.get("fit"):
            errors.append(f"{rid}: needs at least one fit criterion")
        if "shall" not in str(r.get("system", "")):
            errors.append(f"{rid}: system requirement must use 'shall'")
        for d in r.get("depends") or []:
            if d not in by_id:
                errors.append(f"{rid}: depends on unknown requirement {d}")
        for u in r.get("use_cases") or []:
            if u not in ucs and u not in NON_UC:
                errors.append(f"{rid}: unknown use case {u}")
    # cycles
    state: dict[str, int] = {}

    def visit(n: str, path: list[str]) -> None:
        state[n] = 1
        for d in by_id[n].get("depends") or []:
            if d not in by_id:
                continue
            if state.get(d) == 1:
                errors.append("dependency cycle: " + " -> ".join(path + [n, d]))
            elif state.get(d) is None:
                visit(d, path + [n])
        state[n] = 2

    for n in by_id:
        if state.get(n) is None:
            visit(n, [])
    used = {u for r in reqs for u in (r.get("use_cases") or [])}
    for u in ucs:
        if u not in used:
            errors.append(f"{u} is not linked to any requirement")
    return errors


def cell(items) -> str:
    if not items:
        return "-"
    if isinstance(items, list):
        return ", ".join(str(x) for x in items)
    return str(items)


def issue_cell(r: dict) -> str:
    n = r.get("issue")
    return f"[#{n}](https://github.com/faryaan-khan/foodorder-system-requirements/issues/{n})" if n else "to open"


def anchor(rid: str) -> str:
    return rid.lower()


def build_trace(data: dict, reqs: list[dict], ucs: dict[str, str]) -> str:
    out = []
    out.append("# Traceability matrix\n")
    out.append("Part of the [Food Ordering System requirements](README.md). Generated from "
               "[`requirements.yml`](requirements.yml) by [`tools/trace.py`](tools/trace.py); "
               "do not edit by hand. Catalogue version "
               f"{data['version']}, baseline {data['baseline_date']}.\n")
    out.append("Traceability links each requirement back to where it came from and forward to the "
               "use cases, GitHub issues, design elements and tests that realise and verify it "
               "(Sommerville, *Software Engineering*, 10th ed., §4.6.2). Design elements and test "
               "identifiers are defined in `docs/design/` and `docs/testing/`.\n")
    out.append("## 1. Forward traceability\n")
    out.append("| Requirement | Title | Priority | Source | Use cases | Issue | Design | Tests | Release | Status |")
    out.append("|---|---|---|---|---|---|---|---|---|---|")
    for r in reqs:
        out.append(f"| [{r['id']}](srs.md#{anchor(r['id'])}) | {r['title']} | {r['priority']} | "
                   f"{r['source']} | {cell(r['use_cases'])} | {issue_cell(r)} | {cell(r['design'])} | "
                   f"{cell(r['tests'])} | {r['release']} | {r['status']} |")
    out.append("")
    out.append("## 2. Use cases to requirements\n")
    out.append("| Use case | Requirements |")
    out.append("|---|---|")
    for u, name in ucs.items():
        linked = [r["id"] for r in reqs if u in (r.get("use_cases") or [])]
        out.append(f"| [{u} {name}](use-cases.md#{u.lower()}-{re.sub(r'[^a-z0-9 -]', '', name.lower()).replace(' ', '-')}) | {cell(linked)} |")
    everywhere = [r["id"] for r in reqs if "all" in (r.get("use_cases") or [])]
    if everywhere:
        out.append(f"| Every use case | {cell(everywhere)} |")
    out.append("")
    out.append("## 3. Requirement dependencies\n")
    out.append("A row depends on each column marked **D**. Read across to see what a requirement needs; "
               "read down to see what a change would affect.\n")
    deps = [r for r in reqs if r.get("depends")]
    targets = sorted({d for r in deps for d in r["depends"]}, key=lambda x: (x.startswith("N"), x))
    out.append("| | " + " | ".join(targets) + " |")
    out.append("|---|" + "---|" * len(targets))
    for r in deps:
        out.append(f"| {r['id']} | " + " | ".join("D" if t in r["depends"] else "" for t in targets) + " |")
    out.append("")
    out.append("## 4. Coverage\n")
    total = len(reqs)
    with_issue = sum(1 for r in reqs if r.get("issue"))
    with_tests = sum(1 for r in reqs if r.get("tests"))
    with_uc = sum(1 for r in reqs if r.get("use_cases"))
    by_pri = {p: sum(1 for r in reqs if r["priority"] == p) for p in PRIORITIES}
    by_rel: dict[str, int] = {}
    for r in reqs:
        by_rel[r["release"]] = by_rel.get(r["release"], 0) + 1
    out.append("| Measure | Value |")
    out.append("|---|---|")
    out.append(f"| Requirements | {total} ({sum(r['kind'] == 'functional' for r in reqs)} functional, "
               f"{sum(r['kind'] != 'functional' for r in reqs)} non-functional) |")
    out.append("| MoSCoW | " + ", ".join(f"{k} {v}" for k, v in by_pri.items()) + " |")
    out.append(f"| Linked to a use case | {with_uc} of {total} |")
    out.append(f"| Linked to a GitHub issue | {with_issue} of {total} |")
    out.append(f"| Linked to at least one test | {with_tests} of {total} |")
    out.append("| Per release | " + ", ".join(f"{k} {v}" for k, v in sorted(by_rel.items())) + " |")
    out.append("")
    return "\n".join(out)


def build_srs_block(reqs: list[dict]) -> str:
    out = [BEGIN, ""]
    for kind, heading in (("functional", "### 6.1 Functional requirements"),
                          ("non-functional", "### 6.2 Non-functional requirements")):
        out.append(heading)
        out.append("")
        for r in (x for x in reqs if x["kind"] == kind):
            out.append(f'<a id="{anchor(r["id"])}"></a>')
            out.append("")
            out.append(f"#### {r['id']} {r['title']}")
            out.append("")
            out.append(f"**User requirement.** {r['user']}")
            out.append("")
            out.append(f"**System requirement.** {r['system']}")
            out.append("")
            out.append(f"**Rationale.** {r['rationale']}")
            out.append("")
            out.append("**Fit criteria.**")
            out.append("")
            out += [f"- {f}" for f in r["fit"]]
            out.append("")
            out.append("| Category | Priority | Source | Depends on | Use cases | Release | Status |")
            out.append("|---|---|---|---|---|---|---|")
            out.append(f"| {r['category']} | {r['priority']} | {r['source']} | {cell(r['depends'])} | "
                       f"{cell(r['use_cases'])} | {r['release']} | {r['status']} |")
            out.append("")
    out.append(END)
    return "\n".join(out)


def render() -> tuple[str, str]:
    data, reqs = load()
    ucs = use_case_ids()
    errors = validate(reqs, ucs)
    if errors:
        print("requirements.yml has problems:", file=sys.stderr)
        for e in errors:
            print("  - " + e, file=sys.stderr)
        sys.exit(1)
    srs = SRS.read_text(encoding="utf-8")
    if BEGIN not in srs or END not in srs:
        print("srs.md is missing the generated-section markers", file=sys.stderr)
        sys.exit(1)
    head, rest = srs.split(BEGIN, 1)
    _, tail = rest.split(END, 1)
    return build_trace(data, reqs, ucs), head + build_srs_block(reqs) + tail


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="fail if generated files are out of date")
    args = ap.parse_args()
    trace, srs = render()
    if args.check:
        stale = [p.name for p, new in ((TRACE, trace), (SRS, srs))
                 if not p.exists() or p.read_text(encoding="utf-8") != new]
        if stale:
            print("Out of date: " + ", ".join(stale) + ". Run python docs/requirements/tools/trace.py",
                  file=sys.stderr)
            sys.exit(1)
        print("requirements catalogue valid; generated files up to date")
        return
    TRACE.write_text(trace, encoding="utf-8")
    SRS.write_text(srs, encoding="utf-8")
    print(f"wrote {TRACE.relative_to(REQ_DIR.parent.parent)} and {SRS.relative_to(REQ_DIR.parent.parent)}")


if __name__ == "__main__":
    main()
