#!/usr/bin/env python3
"""Phase 15: adds the myDATA "Documents & emails" panel to src/routes/admin.fiscal.tsx, after the Fiscal engine panel.

Requires the phase-11 patch (it inserts <FiscalEnginePanel />, which this one is placed after). Exact find-and-replace; if a snippet is not
found exactly once the file is left untouched. Safe to run twice.

    python3 scripts/apply-phase15-patches.py --check
    python3 scripts/apply-phase15-patches.py
"""
import re
import sys
from pathlib import Path

CHECK = "--check" in sys.argv
ROOT = Path(__file__).resolve().parent.parent

PATCHES = {}

PATCHES["src/routes/admin.fiscal.tsx"] = [
    ("MyDataOperationsPanel }", 'import { FiscalEnginePanel } from "@/components/aura/FiscalEnginePanel";\n',
     'import { FiscalEnginePanel } from "@/components/aura/FiscalEnginePanel";\nimport { MyDataOperationsPanel } from "@/components/aura/MyDataOperationsPanel";\n', 1),
    ("<MyDataOperationsPanel />", '      <FiscalEnginePanel />\n',
     '      <MyDataOperationsPanel />\n\n      <FiscalEnginePanel />\n', 1),
]


def convert_eol(s: str, crlf: bool) -> str:
    return s.replace("\n", "\r\n") if crlf else s


def apply_file(rel: str, patches) -> bool:
    path = ROOT / rel
    if not path.exists():
        print(f"  MISSING FILE {rel}")
        return False
    raw = path.read_bytes().decode("utf-8")
    crlf = "\r\n" in raw
    text = raw
    ok = True
    changed = 0
    for marker, old, new, count in patches:
        marker_c = convert_eol(marker, crlf)
        if marker_c in text:
            print(f"  already applied: {marker[:48]!r}")
            continue
        new_c = convert_eol(new, crlf)
        if isinstance(old, tuple):  # regex patch
            matches = list(re.finditer(old[1], text, flags=re.S))
            if len(matches) != 1:
                print(f"  NOT FOUND (regex matched {len(matches)}x): {marker[:60]!r}")
                ok = False
                continue
            m = matches[0]
            text = text[: m.start()] + new_c + text[m.end():]
            changed += 1
            continue
        old_c = convert_eol(old, crlf)
        found = text.count(old_c)
        if found != count:
            print(f"  NOT FOUND (expected {count}x, found {found}x): {old.strip().splitlines()[0][:80]!r}")
            ok = False
            continue
        text = text.replace(old_c, new_c)
        changed += 1
    if not ok:
        print(f"  -> {rel}: left UNTOUCHED (an anchor did not match)")
        return False
    if changed and not CHECK:
        path.write_bytes(text.encode("utf-8"))
    print(f"  -> {rel}: {'would change' if CHECK else 'changed'} {changed} edit(s)" if changed else f"  -> {rel}: nothing to do")
    return True


def main() -> int:
    failed = []
    for rel, patches in PATCHES.items():
        print(rel)
        if not apply_file(rel, patches):
            failed.append(rel)
    if failed:
        print("\nFAILED files (not modified):", ", ".join(failed))
        print("The repository file differs from the version the patch was written against. Send me that file.")
        return 1
    print("\nAll edits " + ("verified." if CHECK else "applied."))
    return 0


if __name__ == "__main__":
    sys.exit(main())
