import React, { useEffect, useState } from "react";
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  Heading,
  Inline,
  SectionMessage,
  Spinner,
  Stack,
  Text
} from "@forge/react";
import { invoke } from "@forge/bridge";

const App = () => {
  const [audit, setAudit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(null);
  const [actionStatus, setActionStatus] = useState(null);

  const loadAudit = async (preserveStatus = false) => {
    setLoading(true);
    if (!preserveStatus) setActionStatus(null);
    try {
      const res = await invoke("getReadinessAudit");
      setAudit(res);
    } catch (err) {
      setAudit({ error: err?.message || "Failed to evaluate issue." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAudit();
  }, []);

  const runAction = async (actionName, resolverKey, successFormatter) => {
    setBusyAction(actionName);
    setActionStatus(null);
    try {
      const res = await invoke(resolverKey, {});
      if (res?.ok) {
        setActionStatus({ type: "success", text: successFormatter(res) });
        await loadAudit(true);
      } else {
        setActionStatus({ type: "error", text: res?.error || `${actionName} failed.` });
      }
    } catch (err) {
      setActionStatus({ type: "error", text: err?.message || `${actionName} failed.` });
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" />
        <Text>Auditing issue for sprint readiness...</Text>
      </Inline>
    );
  }

  if (!audit || audit.error) {
    return (
      <SectionMessage appearance="error">
        <Text>{audit?.error || "Unable to load SprintGuard AI audit."}</Text>
      </SectionMessage>
    );
  }

  const badgeAppearance =
    audit.verdict === "SPRINT_READY"
      ? "added"
      : audit.verdict === "NEEDS_REFINEMENT"
      ? "moved"
      : "removed";

  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center" spread="space-between">
        <Inline space="space.100" alignBlock="center">
          <Heading size="small">SprintGuard AI — {audit.readinessScore}/100</Heading>
          <Badge appearance={badgeAppearance}>{audit.verdict}</Badge>
        </Inline>
        <Button appearance="subtle" isDisabled={Boolean(busyAction)} onClick={() => loadAudit()}>
          Re-scan
        </Button>
      </Inline>

      <Inline space="space.100">
        {audit.assignee === "Unassigned" && (
          <Button
            appearance="default"
            isDisabled={Boolean(busyAction)}
            onClick={() => runAction("assign", "assignToMe", (r) => `Assigned to ${r.assignee}.`)}
          >
            {busyAction === "assign" ? "Assigning..." : "Assign to Me"}
          </Button>
        )}
        <Button
          appearance="default"
          isDisabled={Boolean(busyAction)}
          onClick={() =>
            runAction("desc", "addSuggestedDescription", () => "Description & Acceptance Criteria added to issue.")
          }
        >
          {busyAction === "desc" ? "Updating..." : "Add Description & AC"}
        </Button>
        <Button
          appearance="default"
          isDisabled={Boolean(busyAction)}
          onClick={() =>
            runAction("subtasks", "createSubtasks", (r) => `Created subtasks: ${r.createdKeys.join(", ")}`)
          }
        >
          {busyAction === "subtasks" ? "Creating..." : "Create Suggested Subtasks"}
        </Button>
        <Button
          appearance="primary"
          isDisabled={Boolean(busyAction)}
          onClick={() =>
            runAction("comment", "postChecklistComment", (r) => `Checklist comment posted (ID: ${r.commentId}).`)
          }
        >
          {busyAction === "comment" ? "Posting..." : "Post Checklist Comment"}
        </Button>
      </Inline>

      {actionStatus && (
        <SectionMessage appearance={actionStatus.type === "success" ? "confirmation" : "error"}>
          <Text>{actionStatus.text}</Text>
        </SectionMessage>
      )}

      <Box>
        <Text>
          Assignee: {audit.assignee} · Due: {audit.dueDate} · Priority: {audit.priority} · Status: {audit.status} · Subtasks: {audit.subtasksCount}
        </Text>
      </Box>

      {audit.missingItems?.length > 0 ? (
        <SectionMessage appearance="warning" title="Missing for Sprint Readiness">
          <Stack space="space.050">
            {audit.missingItems.map((item, idx) => (
              <Text key={idx}>• {item}</Text>
            ))}
          </Stack>
        </SectionMessage>
      ) : (
        <SectionMessage appearance="confirmation" title="All Checks Passed">
          <Text>This issue meets all SprintGuard AI readiness criteria.</Text>
        </SectionMessage>
      )}

      {audit.suggestedSubtasks?.length > 0 && (
        <Stack space="space.050">
          <Heading size="xsmall">Suggested Subtasks</Heading>
          {audit.suggestedSubtasks.map((sub, idx) => (
            <Text key={idx}>
              {idx + 1}. {sub}
            </Text>
          ))}
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
