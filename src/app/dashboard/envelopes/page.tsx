"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Box,
  Typography,
  TextField,
  Button,
  CircularProgress,
  List,
  ListItem,
  ListItemText,
  Chip,
  Link,
  IconButton,
  Stack,
} from "@mui/material";
import SendOutlinedIcon from "@mui/icons-material/SendOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import {
  fetchEnvelopeFinalPdf,
  fetchEnvelopes,
  sendEnvelope,
  type EnvelopeDto,
} from "@/lib/api/envelopesApi";
import { fetchDocumentFile, fetchDocuments, type DocumentDto } from "@/lib/api/documentsApi";

export default function EnvelopesPage() {
  type RecipientInput = { email: string; name: string };

  const [envelopes, setEnvelopes] = useState<EnvelopeDto[]>([]);
  const [documents, setDocuments] = useState<DocumentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [openingPdfId, setOpeningPdfId] = useState<string | null>(null);
  const [openingFinalPdfId, setOpeningFinalPdfId] = useState<string | null>(null);
  const [downloadingFinalPdfId, setDownloadingFinalPdfId] = useState<string | null>(null);
  const [recipientByEnvelope, setRecipientByEnvelope] = useState<Record<string, RecipientInput>>(
    {},
  );
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const [envs, docs] = await Promise.all([fetchEnvelopes(), fetchDocuments()]);
      setEnvelopes(envs);
      setDocuments(docs);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load envelopes");
    } finally {
      setLoading(false);
    }
  }

  const documentsById = useMemo(
    () =>
      documents.reduce<Record<string, DocumentDto>>((acc, d) => {
        acc[d.id] = d;
        return acc;
      }, {}),
    [documents],
  );

  const envelopesSorted = useMemo(
    () =>
      [...envelopes].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    [envelopes],
  );

  async function handleViewPdf(documentId: string) {
    setOpeningPdfId(documentId);
    try {
      const blob = await fetchDocumentFile(documentId);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to open PDF");
    } finally {
      setOpeningPdfId(null);
    }
  }

  async function handleViewFinalPdf(envelopeId: string) {
    setOpeningFinalPdfId(envelopeId);
    try {
      const blob = await fetchEnvelopeFinalPdf(envelopeId);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to open final PDF");
    } finally {
      setOpeningFinalPdfId(null);
    }
  }

  async function handleDownloadFinalPdf(envelopeId: string) {
    setDownloadingFinalPdfId(envelopeId);
    try {
      const blob = await fetchEnvelopeFinalPdf(envelopeId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `envelope-${envelopeId}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to download final PDF");
    } finally {
      setDownloadingFinalPdfId(null);
    }
  }

  async function handleSendDraft(envelopeId: string) {
    const recipient = recipientByEnvelope[envelopeId] ?? { email: "", name: "" };
    const email = recipient.email.trim();
    const name = recipient.name.trim();
    if (!email) {
      setError("Signer email is required to send a draft.");
      return;
    }
    setSendingId(envelopeId);
    setError(null);
    setInfo(null);
    try {
      await sendEnvelope(envelopeId, email, name || undefined);
      setInfo("Draft sent successfully.");
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send draft");
    } finally {
      setSendingId(null);
    }
  }

  return (
    <Box>
      <Typography variant="h4" fontWeight={700} sx={{ mb: 1 }}>
        Envelopes
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
        Create drafts from documents and send them when ready.
      </Typography>

      {error && (
        <Typography color="error" sx={{ mb: 2 }}>
          {error}
        </Typography>
      )}
      {info && (
        <Typography color="success.main" sx={{ mb: 2 }}>
          {info}
        </Typography>
      )}

      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
          <CircularProgress />
        </Box>
      ) : envelopesSorted.length === 0 ? (
        <Box
          sx={{
            border: "2px dashed",
            borderColor: "divider",
            borderRadius: 3,
            p: 6,
            textAlign: "center",
            bgcolor: "grey.50",
          }}
        >
          <SendOutlinedIcon sx={{ fontSize: 56, color: "grey.400", mb: 2 }} />
          <Typography variant="h6" fontWeight={600} gutterBottom>
            No envelopes yet
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 360, mx: "auto" }}>
            Create an envelope draft from the Documents page first.
          </Typography>
        </Box>
      ) : (
        <List sx={{ bgcolor: "background.paper", borderRadius: 2, boxShadow: 1, p: 1 }}>
          {envelopesSorted.map((env) => {
            const docName = documentsById[env.documentId]?.name ?? env.documentId;
            const isDraft = env.status === "draft";
            const isCompleted = env.status === "completed";
            return (
              <ListItem
                key={env.id}
                divider
                sx={{
                  py: 1.5,
                  px: 1.5,
                  alignItems: "flex-start",
                  borderRadius: 2,
                  mb: 0.5,
                  bgcolor: isCompleted ? "success.50" : "transparent",
                }}
              >
                <ListItemText
                  primary={
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Typography fontWeight={600}>{docName}</Typography>
                      <Chip
                        label={env.status}
                        size="small"
                        color={
                          env.status === "draft"
                            ? "default"
                            : env.status === "sent"
                              ? "primary"
                              : "success"
                        }
                        variant={env.status === "draft" ? "outlined" : "filled"}
                      />
                    </Box>
                  }
                  secondary={
                    env.submittedAt
                      ? `Envelope ${env.id.slice(0, 8)} • Created ${new Date(env.createdAt).toLocaleString()} • Submitted ${new Date(env.submittedAt).toLocaleString()}`
                      : `Envelope ${env.id.slice(0, 8)} • Created ${new Date(env.createdAt).toLocaleString()}`
                  }
                />
                {isDraft && (
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.5 }}>
                    <TextField
                      size="small"
                      placeholder="Signer name (optional)"
                      value={recipientByEnvelope[env.id]?.name ?? ""}
                      onChange={(e) =>
                        setRecipientByEnvelope((prev) => ({
                          ...prev,
                          [env.id]: { email: prev[env.id]?.email ?? "", name: e.target.value },
                        }))
                      }
                    />
                    <TextField
                      size="small"
                      placeholder="signer@email.com"
                      value={recipientByEnvelope[env.id]?.email ?? ""}
                      onChange={(e) =>
                        setRecipientByEnvelope((prev) => ({
                          ...prev,
                          [env.id]: { email: e.target.value, name: prev[env.id]?.name ?? "" },
                        }))
                      }
                    />
                    <Button
                      variant="contained"
                      size="small"
                      onClick={() => handleSendDraft(env.id)}
                      disabled={sendingId === env.id}
                      sx={{ textTransform: "none" }}
                    >
                      {sendingId === env.id ? "Sending…" : "Send"}
                    </Button>
                  </Box>
                )}
                {env.status === "sent" && env.signingUrl && (
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.5 }}>
                    <Link href={env.signingUrl} target="_blank" rel="noreferrer">
                      Open signing link
                    </Link>
                  </Box>
                )}
                <Stack direction="row" sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.5 }}>
                  <IconButton
                    size="small"
                    aria-label="View PDF"
                    onClick={() => handleViewPdf(env.documentId)}
                    disabled={openingPdfId === env.documentId}
                    title="View PDF"
                  >
                    <VisibilityOutlinedIcon fontSize="small" />
                  </IconButton>
                  {isCompleted && (
                    <>
                      <Button
                        size="small"
                        variant="text"
                        onClick={() => handleViewFinalPdf(env.id)}
                        disabled={openingFinalPdfId === env.id}
                        sx={{ textTransform: "none" }}
                      >
                        {openingFinalPdfId === env.id ? "Opening final…" : "View final PDF"}
                      </Button>
                      <Button
                        size="small"
                        variant="text"
                        onClick={() => handleDownloadFinalPdf(env.id)}
                        disabled={downloadingFinalPdfId === env.id}
                        sx={{ textTransform: "none" }}
                      >
                        {downloadingFinalPdfId === env.id ? "Downloading…" : "Download final PDF"}
                      </Button>
                    </>
                  )}
                </Stack>
              </ListItem>
            );
          })}
        </List>
      )}
    </Box>
  );
}
