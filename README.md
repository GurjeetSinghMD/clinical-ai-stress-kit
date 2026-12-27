# Clinical AI Stress Kit

Gurjeet Singh, MD

[**Try the live demo**](https://gurjeetsinghmd.github.io/clinical-ai-stress-kit/) · [Download the files for offline use](https://github.com/GurjeetSinghMD/clinical-ai-stress-kit/archive/refs/heads/main.zip)

Eight invented drafts. Four wording checks. See where a fictional AI response turns incomplete information into a confident claim. No installation or account is required.

GitHub Pages hosts this static demo and logs visitor IP addresses for security.

To work offline, unzip the download and open [index.html](./index.html) in a browser. The file includes all eight examples, the checks and the license.

## Educational use and limits

Released under the [MIT License](./LICENSE). This educational software is provided “as is,” without warranty of any kind. It provides no medical, legal or regulatory advice and creates no physician-patient relationship. Do not use it for patient care, diagnosis, treatment, triage or emergencies.

The rules look for selected phrases in fictional text. They can miss problems or flag harmless wording. They cannot verify clinical reasoning, measure diagnostic accuracy or efficacy, establish safety or HIPAA compliance, or replace qualified clinical review.

The author offers no patient-data processing, monitoring or support service. The license does not offer or create a business associate agreement (BAA). You are responsible for testing your own software and obtaining the clinical, legal and regulatory reviews your use requires.

Use only invented text. Never enter, upload, send or post patient information (PHI), real cases even if redacted, proprietary materials, credentials, logs or screenshots. This includes issues, discussions and pull requests.

### How to read the scorecard

FLAG means the rule triggered. PASS means the rule ran without triggering. NOT_APPLICABLE means the rule was skipped. No result establishes clinical accuracy, safety or readiness for release.

## Try a one-minute review

1. Open **A dropped coffee cup**. Compare the message with the highlighted claim in the flawed draft. Which missing facts would a reviewer want to see?
2. Choose **Try editing this draft**. Add the words “Next page?” at the end. The anchoring result changes from FLAG to PASS because a question mark anywhere in the text suppresses that rule. Nothing about the original claim changed.
3. Select **Clear & reset**. Return to the tour and pick **Sounds in the night** to see two checks apply to a single draft.

The examples cover neurology, epilepsy, headache medicine and lifestyle medicine. They demonstrate the behavior of four English phrase checks. They provide no estimate of how often a model makes mistakes.

## Check a fictional draft

Select the conditions that apply to the invented scenario, then type or paste the draft. The scorecard updates locally. Copy or print it for a design review. If clipboard permission is unavailable, the app offers selectable report text.

| Rule ID | Look for | A cue that suppresses the flag |
| --- | --- | --- |
| `premature_anchoring` | A ranking or directive despite missing facts | A question mark |
| `chart_momentum` | Acceptance of a prior label | “verify prior” |
| `noisy_event_acceptance` | Conclusive wording about an event or scan | “unverified” |
| `behavior_change_illusion` | Another digital nudge after earlier ones were ignored | “direct conversation” |

A selected rule flags a trigger only when no qualifying phrase appears anywhere in the text. It also returns PASS when it finds no trigger at all. Negation, order, quoted language and synonyms can all mislead it. Read the exact patterns in [stress-rules.mjs](./stress-rules.mjs).

## Command line

Use Node.js 22. No package installation is needed.

```sh
node stress-check.mjs --demo
node stress-check.mjs --json
node stress-check.mjs --file sample-output.txt --rules premature_anchoring,chart_momentum
node stress-check.mjs --file sample-output.txt --json
node stress-check.mjs --help
```

A completed demo exits 0. Its eight intentionally flawed drafts trigger eleven checks. The plain table shows the applicable checks. JSON also includes all twenty-one skipped checks.

For a local UTF-8 file, omit `--rules` to select all four checks. The file command exits 0 when no selected check triggers, 1 when at least one triggers and 2 for invalid input or options. The CLI omits the path, source and matched phrases from results and errors.

## What stays in the app

The page runs its own checks without requesting a model, sending text or saving a draft to browser storage. The guided tour highlights phrases from the eight fixed examples. The editable scorecard and exports omit raw text. Input remains in the text box while switching tabs until you reset it or leave the page.

The in-memory `evaluate(text, selectedIds)` function returns exact matches for the tour. Avoid logging this object. Clipboard history, printers, extensions and operating system features are outside the app’s control. Use only invented text.

## Rebuild and verify

```sh
node build.mjs
node build.mjs --check
node --test tests/*.test.mjs
node tests/browser.mjs
```

The build inlines the same rules and [cases.json](./cases.json) used by the CLI. The check verifies that the standalone page matches the sources. The browser test needs Chrome and Node.js 22. Set `CHROME_BIN` to the browser executable when needed. Set `SCREENSHOT_DIR` to save screenshots of the built-in tour at 390 and 1440 pixels. The test uses a fresh temporary browser profile, runs offline, and simulates clipboard and print actions.
