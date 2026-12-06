"""
Puts the current figures into the resumes and republishes the ones the site offers.

    python scripts/update-resumes.py            update, export, publish
    python scripts/update-resumes.py --dry-run  say what would change, touch nothing

The Word originals live in docs/resume/, which is kept out of the repository
(they carry a phone number). This reads src/content/facts.json, the same file
the site prints its figures from, and for every original:

  1. rewrites the figures that mean "to date" (pull requests, tests, test
     files, backend modules and schemas, Delphi's checks, AI courses);
  2. if anything changed, copies the old file to docs/resume/backup/<date>/
     first, saves the new one in place and exports its PDF beside it.

Then, for the resumes listed in PUBLISHED, it makes a copy with the phone
number taken out and exports that to public/resume/, which is what the site's
Download resume list serves.

Milestones are left alone: "524 merged pull requests in the first four weeks"
is history. Only Word can lay these files out, so this runs on a Windows
machine with Word installed (scripts/export-resume-pdfs.ps1 does the export).
"""

import json
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ORIGINALS = ROOT / "docs" / "resume"
PUBLIC = ROOT / "public" / "resume"
EXPORT = ROOT / "scripts" / "export-resume-pdfs.ps1"

# The resumes the site offers: original (without "Derek_Belfield_" and ".docx") -> the file name it is published under.
# Keep this in step with `resumes` in src/content/site.ts.
PUBLISHED = {
    "Technical_Program_Manager": "Derek-Belfield-Technical-Program-Manager",
    "Chief_of_Staff_Girdley": "Derek-Belfield-Chief-of-Staff",
    "PM_Card_Networks_Stripe": "Derek-Belfield-Program-Manager-Payments",
    "Senior_TPM_LockedIn_Labs": "Derek-Belfield-Senior-TPM-AI-Governance",
    "Product_Manager_Equinix": "Derek-Belfield-Product-Manager",
}

# Delphi's checks are counted by hand, not measured. The site says the same number (src/content).
DELPHI_CHECKS = 145

PHONE = re.compile(r"\s*·\s*\(\d{3}\) \d{3}-\d{4}")
TEXT = re.compile(r"(<w:t(?: [^>]*)?>)(.*?)(</w:t>)", re.S)
DOT = "  ·  "


def floor_to(value, step):
    return f"{value // step * step:,}"


def rules(facts):
    m = facts["mythener"]
    prs = floor_to(m["mergedPullRequests"], 100)
    tests = floor_to(m["tests"], 100)
    files = floor_to(m["testFiles"], 10)
    courses = facts["training"]["courses"]
    coursework = f"Claude Academy and OpenAI Academy AI coursework ({courses} courses, 2026)"
    return [
        # One resume gave the figures as a four-week snapshot. Say which figure is the four weeks and which is to date, once; the rules below then keep it current.
        (
            re.compile(r"with AI coding agents in four weeks \(524 merged PRs, [\d,]+\+ tests,"),
            f"with AI coding agents (524 merged PRs in the first four weeks, {prs}+ to date, {tests}+ tests,",
        ),
        (re.compile(r"[\d,]+\+ since mid-September"), f"{prs}+ to date"),
        (re.compile(r"[\d,]+\+ to date"), f"{prs}+ to date"),
        (re.compile(r"[\d,]+\+ test files"), f"{files}+ test files"),
        (re.compile(r"[\d,]+\+ tests"), f"{tests}+ tests"),
        (re.compile(r"\d+ backend modules and \d+ schemas"), f"{m['backendModules']} backend modules and {m['schemas']} schemas"),
        (re.compile(r"12 reviews and \d+ checks"), f"12 reviews and {DELPHI_CHECKS} checks"),
        # The AI courses: keep the count current where the line is there, add the line after the Green Belt where it is not.
        (re.compile(r"Claude Academy and OpenAI Academy AI coursework \(\d+ courses, \d{4}\)"), coursework),
        (re.compile(r"(B\.A\., Intelligence Studies.*?Lean Six Sigma Green Belt)(?!.*AI coursework)"), rf"\1{DOT}{coursework}"),
    ]


def rewrite(xml, subs):
    """Apply the rules to each run of text. Returns the new XML and what changed."""
    changed = []

    def fix(match):
        text = new = match.group(2)
        for pattern, replacement in subs:
            new = pattern.sub(replacement, new)
        if new != text:
            changed.append((text, new))
        return match.group(1) + new + match.group(3)

    return TEXT.sub(fix, xml), changed


def save_docx(source, target, xml):
    """Write a copy of `source` with its document body replaced."""
    with zipfile.ZipFile(source) as zin, zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            zout.writestr(item, xml.encode("utf8") if item.filename == "word/document.xml" else zin.read(item.filename))


def body(path):
    with zipfile.ZipFile(path) as z:
        return z.read("word/document.xml").decode("utf8")


def export(pairs):
    """Have Word turn each (docx, pdf) pair into a PDF. Returns the page count for each PDF."""
    if not pairs:
        return {}
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf8") as jobs:
        json.dump([{"docx": str(d), "pdf": str(p)} for d, p in pairs], jobs)
    try:
        out = subprocess.run(
            ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(EXPORT), "-Jobs", jobs.name],
            capture_output=True, text=True, timeout=60 * 4 * len(pairs) + 60,
        )
    finally:
        Path(jobs.name).unlink(missing_ok=True)
    pages = {}
    for line in out.stdout.splitlines():
        found = re.match(r"OK\t(.+)\t(\d+)$", line)
        if found:
            pages[Path(found.group(1)).name] = int(found.group(2))
    missing = [p.name for _, p in pairs if p.name not in pages]
    if missing:
        sys.exit(f"Word did not export: {', '.join(missing)}\n{out.stdout}\n{out.stderr}")
    return pages


def main():
    dry = "--dry-run" in sys.argv
    facts = json.loads((ROOT / "src" / "content" / "facts.json").read_text("utf8"))
    subs = rules(facts)
    backup = ORIGINALS / "backup" / date.today().isoformat()
    work = Path(tempfile.mkdtemp(prefix="resumes-"))
    jobs, touched = [], []

    for original in sorted(ORIGINALS.glob("Derek_Belfield_*.docx")):
        key = original.stem.removeprefix("Derek_Belfield_")
        xml, changed = rewrite(body(original), subs)
        if changed:
            touched.append(key)
            print(f"\n{key}")
            for before, new in changed:
                old = before
                # Print only the part of the run that differs.
                a = 0
                while a < min(len(old), len(new)) and old[a] == new[a]:
                    a += 1
                start = max(0, old.rfind(" ", 0, max(a - 40, 0)) + 1)
                print(f"  - {old[start:start + 150]}\n  + {new[start:start + 150]}")
            if not dry:
                backup.mkdir(parents=True, exist_ok=True)
                # The old Word file and its old PDF, unless today's run already kept them.
                for old in (original, original.with_suffix(".pdf")):
                    if old.exists() and not (backup / old.name).exists():
                        shutil.copy2(old, backup / old.name)
                fresh = work / original.name
                save_docx(original, fresh, xml)
                shutil.copy2(fresh, original)
                jobs.append((original, original.with_suffix(".pdf")))
        if key in PUBLISHED and not dry:
            public, count = PHONE.subn("", xml)
            if count != 1:
                sys.exit(f"{key}: expected one phone number to remove, found {count}. Nothing published.")
            copy = work / f"{PUBLISHED[key]}.docx"
            save_docx(original, copy, public)
            jobs.append((copy, PUBLIC / f"{PUBLISHED[key]}.pdf"))

    missing = [k for k in PUBLISHED if not (ORIGINALS / f"Derek_Belfield_{k}.docx").exists()]
    if missing:
        sys.exit(f"Published resumes with no original: {', '.join(missing)}")

    if dry:
        print(f"\n{len(touched)} of the originals would change. Nothing written.")
        return

    PUBLIC.mkdir(parents=True, exist_ok=True)
    pages = export(jobs)
    shutil.rmtree(work, ignore_errors=True)
    print(f"\n{len(touched)} originals updated" + (f" (old copies in {backup.relative_to(ROOT)})" if touched else "") + f"; {len(PUBLISHED)} published to public/resume/.")
    long = {name: n for name, n in pages.items() if n > 2}
    if long:
        print("Longer than two pages, so trim by hand: " + ", ".join(f"{name} ({n})" for name, n in long.items()))


if __name__ == "__main__":
    main()
