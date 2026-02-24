"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Box,
  Typography,
  Button,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  CircularProgress,
  IconButton,
} from "@mui/material";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DraftsOutlinedIcon from "@mui/icons-material/DraftsOutlined";
import {
  createDraftEnvelope,
  fetchDocuments,
  uploadDocument,
  type DocumentDto,
} from "@/lib/api/documentsApi";

export default function DocumentsPage() {
  const router = useRouter();
  const [documents, setDocuments] = useState<DocumentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [creatingDraftFor, setCreatingDraftFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadDocuments();
  }, []);

  async function loadDocuments() {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchDocuments();
      setDocuments(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Please select a PDF file.");
      return;
    }
    setUploading(true);
    setError(null);
    setInfo(null);
    try {
      await uploadDocument(file);
      await loadDocuments();
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleCreateDraft(documentId: string) {
    setCreatingDraftFor(documentId);
    setError(null);
    setInfo(null);
    try {
      const draft = await createDraftEnvelope(documentId);
      setInfo(`Draft envelope created: ${draft.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create draft envelope");
    } finally {
      setCreatingDraftFor(null);
    }
  }

  function formatDate(iso: string) {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        dateStyle: "short",
      });
    } catch {
      return iso;
    }
  }

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" fontWeight={700} sx={{ mb: 0.5 }}>
            Documents
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Upload PDFs and add signature fields. Click “Edit fields” to place fields on a document.
          </Typography>
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleFileChange}
            style={{ display: "none" }}
          />
          <Button
            variant="contained"
            startIcon={uploading ? <CircularProgress size={18} /> : <UploadFileOutlinedIcon />}
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            {uploading ? "Uploading…" : "Upload PDF"}
          </Button>
        </Box>
      </Box>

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
      ) : documents.length === 0 ? (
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
          <DescriptionOutlinedIcon sx={{ fontSize: 56, color: "grey.400", mb: 2 }} />
          <Typography variant="h6" fontWeight={600} gutterBottom>
            No documents yet
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3, maxWidth: 360, mx: "auto" }}>
            Upload a PDF to get started. You’ll be able to place text, date, checkbox, radio, and signature fields before sending.
          </Typography>
          <Button
            variant="contained"
            startIcon={<UploadFileOutlinedIcon />}
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            {uploading ? "Uploading…" : "Upload PDF"}
          </Button>
        </Box>
      ) : (
        <List sx={{ bgcolor: "background.paper", borderRadius: 2, boxShadow: 1 }}>
          {documents.map((doc) => (
            <ListItem
              key={doc.id}
              divider
              sx={{ py: 1.5 }}
            >
              <DescriptionOutlinedIcon sx={{ color: "grey.500", mr: 2 }} />
              <ListItemText
                primary={doc.name}
                secondary={`Uploaded ${formatDate(doc.uploadedAt)}`}
                primaryTypographyProps={{ fontWeight: 600 }}
              />
              <ListItemSecondaryAction>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<DraftsOutlinedIcon />}
                    onClick={() => handleCreateDraft(doc.id)}
                    disabled={creatingDraftFor === doc.id}
                    sx={{ textTransform: "none" }}
                  >
                    {creatingDraftFor === doc.id ? "Creating…" : "Create draft"}
                  </Button>
                  <IconButton
                    edge="end"
                    aria-label="Edit fields"
                    onClick={() => router.push(`/dashboard/documents/${doc.id}/fields`)}
                    sx={{ mr: 0.5 }}
                  >
                    <EditOutlinedIcon />
                  </IconButton>
                </Box>
              </ListItemSecondaryAction>
            </ListItem>
          ))}
        </List>
      )}
    </Box>
  );
}
