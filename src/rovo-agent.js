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
  const priority = fields.priority?.name || "Unset";
  const status = fields.status?.name || "Unknown";
  const issueType = fields.issuetype?.name || "Task";
  const labels = Array.isArray(fields.labels) ? fields.labels : [];

  let score = 0;
  const missingItems = [];
  const risks = [];

  // 1. Clear summary (20 pts)
  if (summary.length >= 15) {
    score += 20;
  } else {
    missingItems.push("Expand issue summary to clearly describe the deliverable (15+ chars).");
  }

  // 2. Detailed description (25 pts)
  if (descriptionText.length >= 40) {
    score += 25;
  } else {
    missingItems.push("Add context/scope in the description (currently missing or too brief).");
    risks.push("Scope ambiguity: engineers may interpret requirements differently.");
  }

  // 3. Acceptance criteria (30 pts)
  const hasAC = /\b(acceptance criteria|given\s+.+when\s+.+then|checklist|definition of done|expected behavior)\b/i.test(
    descriptionText
  );
  if (hasAC) {
    score += 30;
  } else {
    missingItems.push("Define explicit Acceptance Criteria (e.g. Given/When/Then or testable checklist).");
    risks.push("No testable Acceptance Criteria — QA sign-off may block sprint completion.");
  }

  // 4. Assignee set (15 pts)
  if (assignee) {
    score += 15;
  } else {
    missingItems.push("Assign an owner before pulling into an active sprint.");
    risks.push("Unassigned issue — no clear owner.");
  }

  // 5. Priority / Labels metadata (10 pts)
  if (priority !== "Unset" || labels.length > 0) {
    score += 10;
  } else {
    missingItems.push("Set priority or component labels for triage.");
  }

  const verdict = score >= 80 ? "SPRINT_READY" : score >= 50 ? "NEEDS_REFINEMENT" : "HIGH_RISK_BLOCKER";

  const suggestedSubtasks = [
    `Implement core ${issueType.toLowerCase()} logic for: ${summary || issue.key}`,
    "Add unit/integration tests covering acceptance criteria",
    "Code review, documentation update, and QA verification"
  ];

  return {
    issueKey: issue.key,
    summary,
    issueType,
    status,
    priority,
    assignee: assignee || "Unassigned",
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
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,assignee,priority,status,issuetype,labels`,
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
    route`/rest/api/3/search/jql?jql=${jql}&maxResults=15&fields=summary,description,assignee,priority,status,issuetype,labels`,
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
