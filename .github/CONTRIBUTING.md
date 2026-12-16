# Contributing to ASHA Saathi

Thanks for helping. This is a safety-adjacent tool for frontline health workers, so a few rules matter more than usual.

## Read first
- [`FULL_CODE/AGENTS.md`](../FULL_CODE/AGENTS.md): the hard rules (offline core path, answers only from the protocol text, danger rules are pure code and run first, no medical facts from memory).
- [`FULL_CODE/docs/STATUS.md`](../FULL_CODE/docs/STATUS.md): current numbers and open items.

## Set up
Node.js 22+ only. There are no runtime dependencies.
```bash
cd FULL_CODE
npm test
```
Tests that need the organisers' data pack are skipped without it. The pack is not redistributed; unzip it at the project root if you have it (see the README).

## Change rules
- Danger rules: edit `FULL_CODE/rules/escalation.src.mjs`, then `npm run rules`. Never hand-edit `escalation.json` or `vocab.json`.
- Every number in a rule must be copied from a protocol document, with its section ID.
- Run `npm test` and, with the pack, `npm run report` and `npm run score:blind`. A change that helps the dev set but hurts the blind set is not accepted.
- Missing a danger sign is worse than a false alarm, but more than 20% false alarms also fails the scoring gate.

## Pull requests
- Small, focused changes with a clear description and measured numbers where behaviour changes.
- Add or update a test for new behaviour.
- Use synthetic data only. Never commit real patient data, keys or `sync.config.json`.
- Commit messages: short imperative summary line, optional body explaining why.

## Reporting problems
Use the issue templates. For anything that could put a patient at risk (a missed danger sign, a wrong quoted number) say so in the title.
