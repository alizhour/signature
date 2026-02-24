"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import { fetchFinalSignedDocumentBlob } from "@/lib/api/signingApi";

export default function SignThankYouPage() {
  const searchParams = useSearchParams();
  const token = useMemo(() => searchParams.get("token") ?? "", [searchParams]);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  async function handleDownloadFinalPdf() {
    if (!token) {
      setDownloadError("Missing token. Please open this page from the signing flow.");
      return;
    }
    try {
      setDownloading(true);
      setDownloadError(null);
      const blob = await fetchFinalSignedDocumentBlob(token);
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = "signed-document.pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      setDownloadError(
        error instanceof Error
          ? error.message
          : "Could not download the final signed PDF.",
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        p: 2,
        bgcolor: "#f3f6fb",
      }}
    >
      <Paper sx={{ maxWidth: 560, width: "100%", p: 4, borderRadius: 3, textAlign: "center" }}>
        <CheckCircleOutlineIcon sx={{ fontSize: 64, color: "success.main", mb: 1 }} />
        <Typography variant="h4" fontWeight={800} sx={{ mb: 1 }}>
          Thank you!
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          Your signature has been submitted successfully. You can close this tab now.
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25} justifyContent="center">
          <Button
            variant="contained"
            onClick={handleDownloadFinalPdf}
            disabled={downloading || !token}
            startIcon={downloading ? <CircularProgress size={16} /> : undefined}
          >
            {downloading ? "Preparing download..." : "Download signed PDF"}
          </Button>
          <Button variant="outlined" onClick={() => window.close()}>
            Close tab
          </Button>
        </Stack>
        {downloadError && (
          <Alert severity="error" sx={{ mt: 2, textAlign: "left" }}>
            {downloadError}
          </Alert>
        )}
      </Paper>
    </Box>
  );
}
