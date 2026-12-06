# Keeping the figures current

The site and the resumes quote figures that keep moving, almost all of them about Mythener. They come from one file,
`src/content/facts.json`, so they cannot drift apart: the site prints from it, and the resumes are rewritten from it.

## Run it

From the repository folder, on the Windows machine that has Word and the resume originals:

```powershell
npm run refresh
```

That does two things, in order.

1. **`node scripts/refresh-facts.mjs`** measures the figures and rewrites `src/content/facts.json` if any has moved. It
   needs the GitHub CLI signed in to an account that can read `dwbelfield/mythener`. It only reads. Add `--check` to see
   what would change without writing.
2. **`python scripts/update-resumes.py`** puts those figures into every Word original in `docs/resume/`, exports each
   changed one to PDF beside it, and republishes the resumes the site offers to `public/resume/` with the phone number
   taken out. Add `--dry-run` to see the changes without writing.

Then look at `git diff`, commit on a branch, and open a pull request. Nothing reaches the live site until that pull
request is merged.

## What is measured, and how

| Figure | How it is counted |
| --- | --- |
| Merged pull requests | GitHub's count for `dwbelfield/mythener` |
| Commits | Commits on its default branch |
| Tests, test files | Files named `*.test.*` or `*.spec.*`, and the `test(` and `it(` calls in them |
| Release notes | Files in `release-notes/` |
| Backend modules, schemas | `.mjs` files directly in `cloud/` (tests left out); `.sql` files under `cloud/` |
| AI courses | Entries in the `training` list in `src/content/site.ts` |

The counts only ever grow, so the script refuses to write if one comes back lower than before: that means the count
went wrong. The date in the file moves only when a figure does.

## What is not touched

- **Milestones.** "524 pull requests in the first four weeks" and "1,087 in the ten weeks to launch" are history. They
  are written out in the copy and stay as they are. Only figures that mean "to date" come from `facts.json`.
- **Counted by hand.** Delphi's 12 reviews and 145 checks, the 74 requirements, and the seven authors are not
  measured. Change them in `src/content/` and, for the checks, `DELPHI_CHECKS` in `scripts/update-resumes.py`.
- **Wording.** The resume script changes numbers inside sentences it recognises (`1,100+ to date`, `3,300+ tests`,
  `520+ test files`, `170 backend modules and 73 schemas`, `12 reviews and 145 checks`, the AI coursework line). It
  does not write new sentences. A resume that states a figure in a new way needs a rule added to `rules()` in the script.

## The resumes

- The originals in `docs/resume/` are not in the repository, on purpose: they carry a phone number.
- Before the script changes an original it copies the old Word file and its PDF to `docs/resume/backup/<date>/`.
- The resumes the site offers are listed twice and the two lists must agree: `PUBLISHED` in
  `scripts/update-resumes.py` (which original becomes which file) and `resumes` in `src/content/site.ts` (what the
  list on the site says).
- The script warns if a resume has grown past two pages. Trim that one by hand in Word and run it again.
- Word driven in the background sometimes stalls. `scripts/export-resume-pdfs.ps1` gives each document its own Word
  session with a time limit and tries again, so a run can take a few minutes.
