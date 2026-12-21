import Resolver from "@forge/resolver";
import { analyzeJiraIssue } from "./rovo-agent.js";
import {
  applySuggestedDescription,
  assignIssueToMe,
  createSuggestedSubtasks,
  postReadinessChecklist
} from "./rovo-skill.js";

const resolver = new Resolver();

resolver.define("getReadinessAudit", async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) return { error: "Could not determine Jira issue key from context." };
  return analyzeJiraIssue({ issueKey });
});

resolver.define("postChecklistComment", async ({ context, payload }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) return { error: "Could not determine Jira issue key from context." };
  return postReadinessChecklist({ issueKey, note: payload?.note || "" });
});

resolver.define("assignToMe", async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) return { error: "Could not determine Jira issue key from context." };
  return assignIssueToMe({ issueKey });
});

resolver.define("addSuggestedDescription", async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) return { error: "Could not determine Jira issue key from context." };
  return applySuggestedDescription({ issueKey });
});

resolver.define("createSubtasks", async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) return { error: "Could not determine Jira issue key from context." };
  return createSuggestedSubtasks({ issueKey });
});

export const handler = resolver.getDefinitions();
