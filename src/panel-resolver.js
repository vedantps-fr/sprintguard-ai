import Resolver from "@forge/resolver";
import { analyzeJiraIssue } from "./rovo-agent.js";
import { postReadinessChecklist } from "./rovo-skill.js";

const resolver = new Resolver();

resolver.define("getReadinessAudit", async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) {
    return { error: "Could not determine Jira issue key from context." };
  }
  return analyzeJiraIssue({ issueKey });
});

resolver.define("postChecklistComment", async ({ context, payload }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) {
    return { error: "Could not determine Jira issue key from context." };
  }
  return postReadinessChecklist({ issueKey, note: payload?.note || "" });
});

export const handler = resolver.getDefinitions();
