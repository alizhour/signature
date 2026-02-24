"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Alert,
  Backdrop,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import dynamic from "next/dynamic";
import {
  fetchSigningDocumentBlob,
  fetchSigningSession,
  submitSigning,
  type SigningSessionDto,
} from "@/lib/api/signingApi";
import type { PdfViewerField } from "@/components/PdfViewer";

const PdfViewer = dynamic(() => import("@/components/PdfViewer"), {
  ssr: false,
});

export default function SignPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = useMemo(() => searchParams.get("token") ?? "", [searchParams]);
  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState<SigningSessionDto | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isExpiredLink = (error ?? "").toLowerCase().includes("expired");
  const isAlreadySubmittedLink = (error ?? "")
    .toLowerCase()
    .includes("already been submitted");

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  useEffect(() => {
    if (!token) {
      setSession(null);
      setPdfUrl(null);
      setError("Invalid signing link: missing token.");
      return;
    }

    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setSession(null);
      setFieldValues({});
      setSubmitMessage(null);
      setPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setError(null);
      try {
        const data = await fetchSigningSession(token);
        if (cancelled) return;
        setSession(data);

        const blob = await fetchSigningDocumentBlob(data.document.fileUrl);
        if (cancelled) return;
        const objectUrl = URL.createObjectURL(blob);
        setPdfUrl(objectUrl);
      } catch (e) {
        if (cancelled) return;
        setError(
          e instanceof Error ? e.message : "Invalid or expired signing link",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const fieldsForViewer: PdfViewerField[] = useMemo(
    () =>
      (session?.fields ?? []).map((f) => ({
        id: f.id,
        pageIndex: f.pageIndex,
        type: f.type,
        name: f.name,
        x: f.x,
        y: f.y,
        width: f.width,
        height: f.height,
        options: f.options,
      })),
    [session],
  );

  // Step 4.2.3: map signer inputs to fieldDefinitionId payload entries.
  const collectedFieldValues = useMemo(
    () =>
      Object.entries(fieldValues)
        .map(([fieldDefinitionId, value]) => ({
          fieldDefinitionId,
          value,
        }))
        .filter((entry) => entry.value !== ""),
    [fieldValues],
  );

  const missingRequiredFields = useMemo(() => {
    if (!session) return [];
    return session.fields.filter((field) => {
      if (!field.required) return false;
      const value = fieldValues[field.id] ?? "";
      if (field.type === "checkbox") return value !== "true";
      if (field.type === "signature") return !value.startsWith("data:image/");
      return value.trim() === "";
    });
  }, [session, fieldValues]);

  const requiredFieldCount = useMemo(
    () => (session ? session.fields.filter((f) => f.required).length : 0),
    [session],
  );

  const isReadyForSubmit =
    session != null && missingRequiredFields.length === 0;

  async function handleSubmitSigning() {
    if (!session) return;
    if (!token) {
      setSubmitMessage("Missing signing token.");
      return;
    }
    if (requiredFieldCount > 0 && missingRequiredFields.length > 0) {
      setSubmitMessage(
        "Please complete all required fields before submitting.",
      );
      return;
    }

    try {
      setSubmitting(true);
      setSubmitMessage(null);
      const res = await submitSigning(
        token,
        session.recipient.id,
        collectedFieldValues,
      );
      setSubmitMessage(
        `Submitted successfully. ${res.fieldValuesCount} field value(s) sent.`,
      );
      setRedirecting(true);
      router.push(`/sign/thank-you?token=${encodeURIComponent(token)}`);
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Failed to submit signing payload.";
      setSubmitMessage(message);
      if (message.toLowerCase().includes("expired")) {
        setError("This signing link has expired.");
        setSession(null);
        setFieldValues({});
        setPdfUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: "#f3f6fb",
      }}
    >
      <Box
        sx={{
          px: 2,
          py: { xs: 3, md: 4 },
          background:
            "linear-gradient(135deg, rgba(29,78,216,0.12) 0%, rgba(37,99,235,0.04) 100%)",
          borderBottom: "1px solid",
          borderColor: "divider",
        }}
      >
        <Container maxWidth="lg">
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            alignItems={{ xs: "flex-start", sm: "center" }}
            justifyContent="space-between"
          >
            <Box>
              <Typography variant="h4" fontWeight={800}>
                DocuSign
              </Typography>
              <Typography color="text.secondary">
                Review and sign your document securely
              </Typography>
            </Box>
            <Stack direction="row" spacing={1}>
              <Chip label="Secure link" color="primary" variant="outlined" />
              {session && (
                <Chip
                  label={`Expires ${new Date(session.tokenExpiresAt).toLocaleTimeString()}`}
                  color="default"
                  variant="filled"
                />
              )}
            </Stack>
          </Stack>
        </Container>
      </Box>

      <Container maxWidth="lg" sx={{ py: 3 }}>
        <Stack
          direction={{ xs: "column", lg: "row" }}
          spacing={2.5}
          alignItems="stretch"
        >
          <Paper
            sx={{
              p: 2.5,
              borderRadius: 3,
              width: { xs: "100%", lg: 360 },
              flexShrink: 0,
              boxShadow: "0 8px 24px rgba(15,23,42,0.06)",
            }}
          >
            <Typography variant="h6" fontWeight={700} sx={{ mb: 0.5 }}>
              Signing details
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Validate fields and submit when ready.
            </Typography>

            {loading && (
              <Box
                sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}
              >
                <CircularProgress size={18} />
                <Typography variant="body2" color="text.secondary">
                  Validating secure link...
                </Typography>
              </Box>
            )}

            {session && (
              <Stack spacing={0.5} sx={{ mb: 2 }}>
                <Typography variant="body2">
                  <strong>Document:</strong> {session.document.name}
                </Typography>
                <Typography variant="body2">
                  <strong>Recipient:</strong>{" "}
                  {session.recipient.name || session.recipient.email}
                </Typography>
                <Typography variant="body2">
                  <strong>Fields:</strong> {session.fields.length}
                </Typography>
                <Typography variant="body2">
                  <strong>Required:</strong> {requiredFieldCount}
                </Typography>
                <Typography variant="body2">
                  <strong>Collected:</strong> {collectedFieldValues.length}
                </Typography>
                <Typography variant="body2">
                  <strong>Remaining:</strong> {missingRequiredFields.length}
                </Typography>
              </Stack>
            )}

            <Stack
              direction={{ xs: "column", sm: "row", lg: "column" }}
              spacing={1.25}
            >
              <Button
                variant="contained"
                onClick={handleSubmitSigning}
                disabled={
                  submitting ||
                  redirecting ||
                  isExpiredLink ||
                  isAlreadySubmittedLink
                }
              >
                {redirecting ? "Redirecting..." : submitting ? "Submitting..." : "Submit"}
              </Button>
            </Stack>

            <Typography
              variant="caption"
              color={
                requiredFieldCount > 0 && isReadyForSubmit
                  ? "success.main"
                  : "text.secondary"
              }
              sx={{ mt: 1, display: "block" }}
            >
              {requiredFieldCount === 0
                ? "No required fields configured."
                : isReadyForSubmit
                  ? "Ready for submit."
                  : "Complete all required fields first."}
            </Typography>
            {isAlreadySubmittedLink && (
              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: "block" }}>
                This link was already submitted.
              </Typography>
            )}

            {session && (
              <Alert severity="success" sx={{ mt: 2 }}>
                Link valid. Envelope {session.envelopeId.slice(0, 8)} is ready.
              </Alert>
            )}
            {error && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {error}
              </Alert>
            )}
            {submitMessage && (
              <Alert
                severity={
                  submitMessage.startsWith("Submitted") ? "success" : "error"
                }
                sx={{ mt: 2 }}
              >
                {submitMessage}
              </Alert>
            )}
          </Paper>

          <Paper
            sx={{
              p: { xs: 1.5, md: 2 },
              borderRadius: 3,
              flex: 1,
              minHeight: 520,
              boxShadow: "0 8px 24px rgba(15,23,42,0.06)",
            }}
          >
            <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1 }}>
              Document
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {isExpiredLink
                ? "This signing link is expired, so the document preview is unavailable."
                : isAlreadySubmittedLink
                  ? "This signing link was already submitted, so the document preview is unavailable."
                : "Fill fields directly on the PDF."}
            </Typography>
            {isExpiredLink || isAlreadySubmittedLink ? (
              <Box
                sx={{
                  border: "1px dashed",
                  borderColor: "divider",
                  borderRadius: 2,
                  minHeight: 360,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "error.main",
                }}
              >
                <Typography variant="body2">
                  {isAlreadySubmittedLink
                    ? "Document hidden because this link was already submitted."
                    : "Document hidden because link expired."}
                </Typography>
              </Box>
            ) : session && pdfUrl ? (
              <PdfViewer
                url={pdfUrl}
                scale={1.15}
                mode="signer"
                fields={fieldsForViewer}
                fieldValues={fieldValues}
                onFieldValueChange={(fieldId, value) =>
                  setFieldValues((prev) => ({ ...prev, [fieldId]: value }))
                }
              />
            ) : (
              <Box
                sx={{
                  border: "1px dashed",
                  borderColor: "divider",
                  borderRadius: 2,
                  minHeight: 360,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "text.secondary",
                }}
              >
                <Typography variant="body2">
                  Waiting for document to load...
                </Typography>
              </Box>
            )}
          </Paper>
        </Stack>
      </Container>
      <Backdrop
        open={redirecting}
        sx={{
          color: "#fff",
          zIndex: (theme) => theme.zIndex.drawer + 1,
          flexDirection: "column",
          gap: 1.25,
        }}
      >
        <CircularProgress color="inherit" />
        <Typography variant="body2">Redirecting to confirmation page...</Typography>
      </Backdrop>
    </Box>
  );
}
