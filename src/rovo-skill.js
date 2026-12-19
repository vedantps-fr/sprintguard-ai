import api, { route } from "@forge/api";
import { evaluateIssueReadiness } from "./rovo-agent.js";

/**
 * Post a structured SprintGuard AI Readiness Checklist comment in Atlassian Document Format (ADF).
 */
export async function postReadinessChecklist(payload) {
  const issueKey = String(payload?.issueKey || "").trim().toUpperCase();
  const note = String(payload?.note || "").trim();
  if (!issueKey) {
    return { error: "Please provide a valid Jira issueKey (e.g. SCRUM-1)." };
  }

  const issueRes = await api.asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,assignee,priority,status,issuetype,labels`,
    { headers: { Accept: "application/json" } }
  );

  if (!issueRes.ok) {
    const errText = await issueRes.text();
    return { error: `Could not load ${issueKey} (HTTP ${issueRes.status}): ${errText}` };
  }

  const issue = await issueRes.json();
  const audit = evaluateIssueReadiness(issue);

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
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json"
      },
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
