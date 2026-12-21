import api, { route } from "@forge/api";

/**
 * Extract plain text from Jira's Atlassian Document Format (ADF) or string description.
 */
export function extractPlainText(node) {
  if (!node) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(extractPlainText).join(" ").trim();
  if (typeof node === "object") {
    const parts = [];
    if (typeof node.text === "string") parts.push(node.text);
    if (Array.isArray(node.content)) parts.push(extractPlainText(node.content));
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }
  return "";
}

/**
 * Score a Jira issue from 0 to 100 on Sprint Readiness.
 */
export function evaluateIssueReadiness(issue) {
  const fields = issue?.fields || {};
  const summary = String(fields.summary || "").trim();
  const descriptionText = extractPlainText(fields.description);
  const assignee = fields.assignee?.displayName || null;
  const dueDate = fields.duedate || null;
  const priority = fields.priority?.name || "Unset";
  const status = fields.status?.name || "Unknown";
  const issueType = fields.issuetype?.name || "Task";
  const labels = Array.isArray(fields.labels) ? fields.labels : [];
  const subtasksCount = Array.isArray(fields.subtasks) ? fields.subtasks.length : 0;

  let score = 0;
  const missingItems = [];
  const risks = [];

  if (summary.length >= 15) {
    score += 20;
  } else {
    missingItems.push("Expand issue summary to clearly describe the deliverable (15+ chars).");
  }

  if (descriptionText.length >= 40) {
    score += 25;
  } else {
    missingItems.push("Add a clear description (goals, implementation plan, and watchouts).");
    risks.push("Scope ambiguity: engineers may interpret requirements differently.");
  }

  const hasAC = /\b(acceptance criteria|given\s+.+when\s+.+then|checklist|definition of done|expected behavior)\b/i.test(
    descriptionText
  );
  if (hasAC) {
    score += 30;
  } else {
    missingItems.push("Define explicit Acceptance Criteria (Given/When/Then or testable checklist).");
    risks.push("No testable Acceptance Criteria — QA sign-off may block sprint completion.");
  }

  if (assignee) {
    score += 15;
  } else {
    missingItems.push("Assign an owner before pulling into an active sprint.");
    risks.push("Unassigned issue — no clear owner.");
  }

  if (priority !== "Unset" || labels.length > 0 || dueDate) {
    score += 10;
  } else {
    missingItems.push("Set priority, due date, or labels for sprint triage.");
  }

  const verdict = score >= 80 ? "SPRINT_READY" : score >= 50 ? "NEEDS_REFINEMENT" : "HIGH_RISK_BLOCKER";

  const suggestedSubtasks = [
    `Implement core ${issueType.toLowerCase()} logic for: ${summary || issue.key}`,
    `Add unit and integration tests for ${summary || issue.key}`,
    `Review, document, and QA ${summary || issue.key}`
  ];

  return {
    issueKey: issue.key,
    projectKey: fields.project?.key || issue.key.split("-")[0],
    summary,
    issueType,
    status,
    priority,
    dueDate: dueDate || "No due date",
    assignee: assignee || "Unassigned",
    subtasksCount,
    readinessScore: score,
    verdict,
    missingItems,
    risks,
    suggestedSubtasks
  };
}

export async function analyzeJiraIssue(payload) {
  const issueKey = String(payload?.issueKey || "").trim().toUpperCase();
  if (!issueKey) {
    return { error: "Please provide a valid Jira issueKey (e.g. SCRUM-1)." };
  }

  const res = await api.asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,assignee,duedate,priority,status,issuetype,labels,subtasks,project`,
    { headers: { Accept: "application/json" } }
  );

  if (!res.ok) {
    const errText = await res.text();
    return { error: `Failed to fetch ${issueKey} (HTTP ${res.status}): ${errText}` };
  }

  const issue = await res.json();
  return evaluateIssueReadiness(issue);
}

export async function auditProjectSprint(payload) {
  const projectKey = String(payload?.projectKey || "").trim().toUpperCase();
  if (!projectKey) {
    return { error: "Please provide a valid Jira projectKey (e.g. SCRUM)." };
  }

  const jql = `project = "${projectKey}" AND statusCategory != Done ORDER BY updated DESC`;
  const res = await api.asUser().requestJira(
    route`/rest/api/3/search/jql?jql=${jql}&maxResults=15&fields=summary,description,assignee,duedate,priority,status,issuetype,labels,subtasks,project`,
    { headers: { Accept: "application/json" } }
  );

  if (!res.ok) {
    const errText = await res.text();
    return { error: `Failed to search project ${projectKey} (HTTP ${res.status}): ${errText}` };
  }

  const data = await res.json();
  const issues = Array.isArray(data.issues) ? data.issues : [];
  const audits = issues.map(evaluateIssueReadiness);
  const avgScore =
    audits.length > 0
      ? Math.round(audits.reduce((sum, a) => sum + a.readinessScore, 0) / audits.length)
      : 0;

  return {
    projectKey,
    totalOpenIssues: audits.length,
    averageReadinessScore: avgScore,
    readyCount: audits.filter((a) => a.verdict === "SPRINT_READY").length,
    needsRefinementCount: audits.filter((a) => a.verdict === "NEEDS_REFINEMENT").length,
    highRiskCount: audits.filter((a) => a.verdict === "HIGH_RISK_BLOCKER").length,
    issues: audits
  };
}
