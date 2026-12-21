import test from "node:test";
import assert from "node:assert/strict";
import { evaluateIssueReadiness } from "../src/rovo-agent.js";

test("Scores incomplete unassigned issue as HIGH_RISK_BLOCKER", () => {
  const res = evaluateIssueReadiness({
    key: "SCRUM-1",
    fields: {
      summary: "Implement OAuth login flow",
      description: null,
      assignee: null,
      priority: { name: "Medium" },
      status: { name: "To Do" },
      issuetype: { name: "Task" },
      labels: []
    }
  });
  assert.equal(res.readinessScore, 30);
  assert.equal(res.verdict, "HIGH_RISK_BLOCKER");
  assert.equal(res.suggestedSubtasks.length, 3);
});

test("Scores complete issue with Acceptance Criteria and assignee as SPRINT_READY", () => {
  const res = evaluateIssueReadiness({
    key: "SCRUM-2",
    fields: {
      summary: "Implement OAuth login flow",
      description:
        "Goal: Support Google OAuth login. Acceptance Criteria: Given a valid user, when they sign in, then a session token is issued.",
      assignee: { displayName: "Vedant PS" },
      priority: { name: "High" },
      status: { name: "To Do" },
      issuetype: { name: "Task" },
      labels: ["auth"]
    }
  });
  assert.equal(res.readinessScore, 100);
  assert.equal(res.verdict, "SPRINT_READY");
  assert.equal(res.missingItems.length, 0);
});
