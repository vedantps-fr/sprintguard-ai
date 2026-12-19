---
name: rovo-skill
description: Evaluates Jira issues against SprintGuard AI's 100-point sprint readiness rubric and posts structured readiness checklists as Jira comments.
---

Use the `add-readiness-checklist` action when a user asks to save, post, or document the SprintGuard AI audit on a Jira issue.

Sprint Readiness Rubric (0–100):
- Clear Summary (>= 15 chars): 20 pts
- Detailed Description (>= 40 chars): 25 pts
- Explicit Acceptance Criteria (Given/When/Then or checklist): 30 pts
- Assigned Owner: 15 pts
- Priority or Labels: 10 pts

Verdicts:
- `SPRINT_READY` (80–100)
- `NEEDS_REFINEMENT` (50–79)
- `HIGH_RISK_BLOCKER` (< 50)
