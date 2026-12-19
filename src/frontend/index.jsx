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
  const [posting, setPosting] = useState(false);
  const [commentStatus, setCommentStatus] = useState(null);

  const loadAudit = async () => {
    setLoading(true);
    setCommentStatus(null);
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

  const handlePostChecklist = async () => {
    setPosting(true);
    try {
      const res = await invoke("postChecklistComment", {});
      if (res?.ok) {
        setCommentStatus({ type: "success", text: `Checklist comment posted (ID: ${res.commentId}).` });
      } else {
        setCommentStatus({ type: "error", text: res?.error || "Failed to post comment." });
      }
    } catch (err) {
      setCommentStatus({ type: "error", text: err?.message || "Failed to post comment." });
    } finally {
      setPosting(false);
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
        <Inline space="space.100">
          <Button appearance="subtle" onClick={loadAudit}>
            Re-scan
          </Button>
          <Button appearance="primary" isDisabled={posting} onClick={handlePostChecklist}>
            {posting ? "Posting..." : "Post Checklist Comment"}
          </Button>
        </Inline>
      </Inline>

      {commentStatus && (
        <SectionMessage appearance={commentStatus.type === "success" ? "confirmation" : "error"}>
          <Text>{commentStatus.text}</Text>
        </SectionMessage>
      )}

      <Box>
        <Stack space="space.075">
          <Text>
            Assignee: {audit.assignee} · Priority: {audit.priority} · Status: {audit.status}
          </Text>
        </Stack>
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
