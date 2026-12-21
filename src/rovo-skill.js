import api, { route } from "@forge/api";
import { analyzeJiraIssue, evaluateIssueReadiness } from "./rovo-agent.js";

/**
 * Post a structured SprintGuard AI Readiness Checklist comment in Atlassian Document Format (ADF).
 */
export async function postReadinessChecklist(payload) {
  const issueKey = String(payload?.issueKey || "").trim().toUpperCase();
  const note = String(payload?.note || "").trim();
  if (!issueKey) {
    return { error: "Please provide a valid Jira issueKey (e.g. SCRUM-1)." };
  }

  const audit = await analyzeJiraIssue({ issueKey });
  if (audit.error) return audit;

  const lines = [
    `SprintGuard AI Readiness Audit — Score: ${audit.readinessScore}/100 (${audit.verdict})`,
    note ? `Reviewer Note: ${note}` : null,
    `Missing Items: ${audit.missingItems.length ? audit.missingItems.join(" | ") : "None — issue is sprint ready!"}`,
    `Suggested Subtasks: ${audit.suggestedSubtasks.join(" | ")}`
  ].filter(Boolean);

  const adfBody = {
    body: {
      type: "doc",
      version: 1,
      content: lines.map((line) => ({
        type: "paragraph",
        content: [{ type: "text", text: line }]
      }))
    }
  };

  const commentRes = await api.asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}/comment`,
    {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(adfBody)
    }
  );

  if (!commentRes.ok) {
    const errText = await commentRes.text();
    return { error: `Failed to post comment on ${issueKey} (HTTP ${commentRes.status}): ${errText}` };
  }

  const created = await commentRes.json();
  return {
    ok: true,
    issueKey,
    commentId: created.id,
    readinessScore: audit.readinessScore,
    verdict: audit.verdict
  };
}

/**
 * Assign a Jira issue to the current logged-in user.
 */
export async function assignIssueToMe({ issueKey }) {
  const key = String(issueKey || "").trim().toUpperCase();
  if (!key) return { error: "Missing issueKey." };

  const meRes = await api.asUser().requestJira(route`/rest/api/3/myself`, {
    headers: { Accept: "application/json" }
  });
  if (!meRes.ok) {
    return { error: `Could not fetch current user (HTTP ${meRes.status}).` };
  }
  const me = await meRes.json();

  const assignRes = await api.asUser().requestJira(route`/rest/api/3/issue/${key}/assignee`, {
    method: "PUT",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ accountId: me.accountId })
  });
  if (!assignRes.ok) {
    return { error: `Could not assign ${key} (HTTP ${assignRes.status}).` };
  }
  return { ok: true, assignee: me.displayName || "You" };
}

/**
 * Populate a clear Jira description with Goal, Plan, Watchouts, and Acceptance Criteria.
 */
export async function applySuggestedDescription({ issueKey }) {
  const key = String(issueKey || "").trim().toUpperCase();
  if (!key) return { error: "Missing issueKey." };

  const audit = await analyzeJiraIssue({ issueKey: key });
  if (audit.error) return audit;

  const paragraphs = [
    `Goal: ${audit.summary || key}`,
    `Implementation Plan: Break work into core implementation, automated tests, and QA verification.`,
    `Watchouts: Ensure edge cases, error handling, and security checks are covered before sprint sign-off.`,
    `Acceptance Criteria: Given the task requirements, when implementation is complete, then all unit/integration tests pass and peer review is approved.`
  ];

  const updateRes = await api.asUser().requestJira(route`/rest/api/3/issue/${key}`, {
    method: "PUT",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        description: {
          type: "doc",
          version: 1,
          content: paragraphs.map((text) => ({
            type: "paragraph",
            content: [{ type: "text", text }]
          }))
        }
      }
    })
  });

  if (!updateRes.ok) {
    return { error: `Could not update description on ${key} (HTTP ${updateRes.status}).` };
  }
  return { ok: true };
}

/**
 * Create the 3 suggested subtasks directly under the parent Jira issue.
 */
export async function createSuggestedSubtasks({ issueKey }) {
  const key = String(issueKey || "").trim().toUpperCase();
  if (!key) return { error: "Missing issueKey." };

  const audit = await analyzeJiraIssue({ issueKey: key });
  if (audit.error) return audit;

  const createdKeys = [];
  for (const title of audit.suggestedSubtasks) {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: {
          project: { key: audit.projectKey },
          parent: { key },
          summary: title,
          issuetype: { name: "Subtask" }
        }
      })
    });
    if (res.ok) {
      const data = await res.json();
      createdKeys.push(data.key);
    }
  }

  if (createdKeys.length === 0) {
    return { error: "Could not create subtasks (check project subtask issue type)." };
  }
  return { ok: true, createdKeys };
}
