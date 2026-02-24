"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Box,
  Typography,
  Button,
  CircularProgress,
  Paper,
  ToggleButtonGroup,
  ToggleButton,
  IconButton,
  Stack,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import TextFieldsIcon from "@mui/icons-material/TextFields";
import CalendarTodayIcon from "@mui/icons-material/CalendarToday";
import CheckBoxOutlinedIcon from "@mui/icons-material/CheckBoxOutlined";
import RadioButtonCheckedIcon from "@mui/icons-material/RadioButtonChecked";
import DrawIcon from "@mui/icons-material/Draw";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import ZoomOutIcon from "@mui/icons-material/ZoomOut";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import UndoIcon from "@mui/icons-material/Undo";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import dynamic from "next/dynamic";
import {
  fetchDocument,
  fetchDocumentFile,
  fetchDocumentFields,
  saveDocumentFields,
} from "@/lib/api/documentsApi";
import type { DocumentDto, FieldDefinitionDto } from "@/lib/api/documentsApi";

const PdfViewer = dynamic(() => import("@/components/PdfViewer"), { ssr: false });
import type { PdfViewerField } from "@/components/PdfViewer";

/** Field types for the toolbar (2.2.1). Matches backend FieldType. */
const FIELD_TYPES = [
  { type: "text" as const, label: "Text", icon: TextFieldsIcon },
  { type: "date" as const, label: "Date", icon: CalendarTodayIcon },
  { type: "checkbox" as const, label: "Checkbox", icon: CheckBoxOutlinedIcon },
  { type: "radio" as const, label: "Radio", icon: RadioButtonCheckedIcon },
  { type: "signature" as const, label: "Signature", icon: DrawIcon },
] as const;

/** Default width x height per type (scale-1 space). */
const DEFAULT_FIELD_SIZE: Record<(typeof FIELD_TYPES)[number]["type"], { width: number; height: number }> = {
  text: { width: 200, height: 24 },
  date: { width: 120, height: 24 },
  checkbox: { width: 24, height: 24 },
  radio: { width: 150, height: 24 },
  signature: { width: 200, height: 60 },
};

/** Local field definition (2.2.2). For placement and later persist (2.2.3). */
type PlacedField = PdfViewerField & {
  id: string;
  documentId: string;
  type: (typeof FIELD_TYPES)[number]["type"];
  required: boolean;
  options?: string[];
};

export default function DocumentFieldsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string | undefined;
  const [document, setDocument] = useState<DocumentDto | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedFieldType, setSelectedFieldType] = useState<(typeof FIELD_TYPES)[number]["type"] | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [numPages, setNumPages] = useState<number>(0);
  const [scale, setScale] = useState(1.2);
  const [placedFields, setPlacedFields] = useState<PlacedField[]>([]);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [placeHint, setPlaceHint] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  const handlePageClick = useCallback(
    (pageNumber: number, canvasX: number, canvasY: number) => {
      if (!id || !document) return;
      const type = selectedFieldType;
      if (!type) {
        setPlaceHint("Select a field type above, then click on the page to place it.");
        return;
      }
      setPlaceHint(null);
      const pageIndex = pageNumber - 1;
      const { width, height } = DEFAULT_FIELD_SIZE[type];
      const x = canvasX / scale;
      const y = canvasY / scale;
      setSaveMessage(null);
      setPlacedFields((prev) => {
        const count = prev.filter((f) => f.type === type).length + 1;
        const name = `${type}_${count}`;
        const field: PlacedField = {
          id: crypto.randomUUID(),
          documentId: id,
          pageIndex,
          type,
          name,
          x,
          y,
          width,
          height,
          required: false,
        };
        if (type === "radio") field.options = ["Option 1", "Option 2"];
        setSelectedFieldId(field.id);
        return [...prev, field];
      });
    },
    [id, document, selectedFieldType, scale]
  );

  const fieldsForViewer: PdfViewerField[] = placedFields.map((f) => ({
    id: f.id,
    pageIndex: f.pageIndex,
    type: f.type,
    name: f.name,
    x: f.x,
    y: f.y,
    width: f.width,
    height: f.height,
  }));

  const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  const handleZoomIn = () => {
    const i = ZOOM_STEPS.findIndex((s) => s >= scale);
    const nextIndex = i < 0 ? ZOOM_STEPS.length - 1 : Math.min(i + 1, ZOOM_STEPS.length - 1);
    setScale(ZOOM_STEPS[nextIndex]);
  };
  const handleZoomOut = () => {
    const i = ZOOM_STEPS.findIndex((s) => s >= scale);
    const nextIndex = i <= 0 ? 0 : i - 1;
    setScale(ZOOM_STEPS[nextIndex]);
  };
  const handleRemoveField = (fieldId: string) => {
    setPlacedFields((prev) => prev.filter((f) => f.id !== fieldId));
    setSelectedFieldId((prev) => (prev === fieldId ? null : prev));
    setSaveMessage(null);
  };
  const handleUndoLast = () => {
    setPlacedFields((prev) => {
      const next = prev.slice(0, -1);
      if (selectedFieldId && !next.some((f) => f.id === selectedFieldId)) {
        setSelectedFieldId(next.length ? next[next.length - 1].id : null);
      }
      return next;
    });
    setSaveMessage(null);
  };

  const handleMoveField = useCallback((fieldId: string, x: number, y: number) => {
    setPlacedFields((prev) => prev.map((f) => (f.id === fieldId ? { ...f, x, y } : f)));
    setSaveMessage(null);
  }, []);

  const handleResizeField = useCallback((fieldId: string, width: number, height: number) => {
    setPlacedFields((prev) => prev.map((f) => (f.id === fieldId ? { ...f, width, height } : f)));
    setSaveMessage(null);
  }, []);

  const loadDocumentAndFile = useCallback(async (docId: string) => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    setLoading(true);
    setError(null);
    setPdfUrl(null);
    setCurrentPage(1);
    setNumPages(0);
    setPlacedFields([]);
    setSelectedFieldId(null);
    setPlaceHint(null);
    setSaveMessage(null);
    try {
      const [doc, blob, fields] = await Promise.all([
        fetchDocument(docId),
        fetchDocumentFile(docId),
        fetchDocumentFields(docId),
      ]);
      setDocument(doc);
      const loadedFields: PlacedField[] = fields.map((f) => ({
        id: f.id,
        documentId: f.documentId,
        pageIndex: f.pageIndex,
        type: f.type,
        name: f.name,
        x: f.x,
        y: f.y,
        width: f.width,
        height: f.height,
        required: f.required,
        options: f.options,
      }));
      setPlacedFields(loadedFields);
      setSelectedFieldId(loadedFields.length ? loadedFields[0].id : null);
      const url = URL.createObjectURL(blob);
      blobUrlRef.current = url;
      setPdfUrl(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load document");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSaveFields = useCallback(async () => {
    if (!id) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const payload: FieldDefinitionDto[] = placedFields.map((f) => ({
        id: f.id,
        documentId: id,
        pageIndex: f.pageIndex,
        type: f.type,
        name: f.name,
        x: f.x,
        y: f.y,
        width: f.width,
        height: f.height,
        required: f.required,
        options: f.options,
      }));
      const saved = await saveDocumentFields(id, payload);
      setPlacedFields(
        saved.map((f) => ({
          id: f.id,
          documentId: f.documentId,
          pageIndex: f.pageIndex,
          type: f.type,
          name: f.name,
          x: f.x,
          y: f.y,
          width: f.width,
          height: f.height,
          required: f.required,
          options: f.options,
        })),
      );
      setSaveMessage(`Saved ${saved.length} field(s).`);
    } catch (e) {
      setSaveMessage(e instanceof Error ? e.message : "Failed to save fields");
    } finally {
      setSaving(false);
    }
  }, [id, placedFields]);

  useEffect(() => {
    if (!id) {
      setError("No document ID");
      setLoading(false);
      return;
    }
    loadDocumentAndFile(id);
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [id, loadDocumentAndFile]);

  if (!id) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography color="error">Missing document ID.</Typography>
        <Button startIcon={<ArrowBackIcon />} onClick={() => router.push("/dashboard/documents")} sx={{ mt: 2 }}>
          Back to documents
        </Button>
      </Box>
    );
  }

  if (error && !document) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography color="error">{error}</Typography>
        <Button startIcon={<ArrowBackIcon />} onClick={() => router.push("/dashboard/documents")} sx={{ mt: 2 }}>
          Back to documents
        </Button>
      </Box>
    );
  }

  if (loading || !pdfUrl) {
    return (
      <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, py: 8 }}>
        <CircularProgress />
        <Typography variant="body2" color="text.secondary">
          Loading document…
        </Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 2 }}>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => router.push("/dashboard/documents")}
          sx={{ textTransform: "none" }}
        >
          Back
        </Button>
        <Typography variant="h6" fontWeight={600}>
          {document?.name ?? "Document"} — Place fields
        </Typography>
        <Button
          variant="contained"
          size="small"
          startIcon={<SaveOutlinedIcon />}
          onClick={handleSaveFields}
          disabled={saving}
          sx={{ textTransform: "none", ml: "auto" }}
        >
          {saving ? "Saving…" : "Save fields"}
        </Button>
      </Box>

      {placeHint && (
        <Typography variant="body2" color="primary" sx={{ mb: 1 }}>
          {placeHint}
        </Typography>
      )}
      {saveMessage && (
        <Typography
          variant="body2"
          color={saveMessage.startsWith("Saved") ? "success.main" : "error"}
          sx={{ mb: 1 }}
        >
          {saveMessage}
        </Typography>
      )}

      <Paper sx={{ p: 2, mb: 2 }}>
        <Typography variant="subtitle2" color="text.secondary" gutterBottom>
          Add field — select a type, then click on the page to place it
        </Typography>
        <ToggleButtonGroup
          value={selectedFieldType}
          exclusive
          onChange={(_, value) => {
            setSelectedFieldType(value ?? null);
            setPlaceHint(null);
          }}
          size="small"
          aria-label="Field type"
        >
          {FIELD_TYPES.map(({ type, label, icon: Icon }) => (
            <ToggleButton
              key={type}
              value={type}
              aria-label={`${label} field`}
            >
              <Icon sx={{ mr: 0.5 }} fontSize="small" />
              {label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Paper>

      <Paper sx={{ p: 1.5, mb: 2, display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
        <Typography variant="subtitle2" color="text.secondary" sx={{ mr: 1 }}>
          Page & zoom
        </Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          <IconButton
            size="small"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={numPages === 0 || currentPage <= 1}
            aria-label="Previous page"
          >
            <ChevronLeftIcon />
          </IconButton>
          <Typography variant="body2" sx={{ minWidth: 90, textAlign: "center" }}>
            Page {currentPage} {numPages > 0 ? `of ${numPages}` : ""}
          </Typography>
          <IconButton
            size="small"
            onClick={() => setCurrentPage((p) => Math.min(numPages || 1, p + 1))}
            disabled={numPages === 0 || currentPage >= numPages}
            aria-label="Next page"
          >
            <ChevronRightIcon />
          </IconButton>
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          <IconButton size="small" onClick={handleZoomOut} aria-label="Zoom out">
            <ZoomOutIcon />
          </IconButton>
          <Typography variant="body2" sx={{ minWidth: 44, textAlign: "center" }}>
            {Math.round(scale * 100)}%
          </Typography>
          <IconButton size="small" onClick={handleZoomIn} aria-label="Zoom in">
            <ZoomInIcon />
          </IconButton>
        </Box>
        <Button
          size="small"
          variant="outlined"
          color="error"
          startIcon={<DeleteOutlineIcon />}
          onClick={() => selectedFieldId && handleRemoveField(selectedFieldId)}
          disabled={!selectedFieldId}
          sx={{ textTransform: "none", ml: "auto" }}
        >
          Delete selected
        </Button>
      </Paper>

      <Box sx={{ bgcolor: "grey.100", borderRadius: 2, p: 2, overflow: "auto", maxHeight: "calc(100vh - 360px)" }}>
        <PdfViewer
          url={pdfUrl}
          scale={scale}
          pageNumber={currentPage}
          onNumPages={setNumPages}
          onPageClick={handlePageClick}
          fields={fieldsForViewer}
          selectedFieldId={selectedFieldId}
          onFieldSelect={setSelectedFieldId}
          onFieldMove={handleMoveField}
          onFieldResize={handleResizeField}
        />
      </Box>
      {placedFields.length > 0 && (
        <Paper sx={{ mt: 2, p: 2 }}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1.5 }}>
            <Typography variant="subtitle2" color="text.secondary">
              Placed fields ({placedFields.length})
            </Typography>
            <Button
              size="small"
              variant="outlined"
              startIcon={<UndoIcon />}
              onClick={handleUndoLast}
              sx={{ textTransform: "none" }}
            >
              Undo last
            </Button>
          </Box>
          <Stack spacing={1}>
            {placedFields.map((field) => (
              <Box
                key={field.id}
                sx={{
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 1.5,
                  p: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1,
                  bgcolor: selectedFieldId === field.id ? "action.selected" : "transparent",
                }}
                onClick={() => setSelectedFieldId(field.id)}
              >
                <Typography variant="body2">
                  <strong>{field.name}</strong> — {field.type} — page {field.pageIndex + 1}
                </Typography>
                <IconButton
                  size="small"
                  color="error"
                  onClick={() => handleRemoveField(field.id)}
                  aria-label={`Remove ${field.name}`}
                >
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </Box>
            ))}
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
            Save fields to persist these definitions.
          </Typography>
        </Paper>
      )}
    </Box>
  );
}
