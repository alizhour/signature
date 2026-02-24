"use client";

import { useEffect, useRef, useState } from "react";
import { Box, Typography, CircularProgress } from "@mui/material";

/** Minimal field shape for overlay (scale-invariant x, y, width, height). */
export type PdfViewerField = {
  id: string;
  pageIndex: number;
  type: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  options?: string[];
};

export type PdfViewerProps = {
  /** URL of the PDF (same-origin or CORS-enabled). */
  url: string;
  /** Scale factor for rendering (e.g. 1.5 for 150%). */
  scale?: number;
  /** Optional class name for the container. */
  className?: string;
  /** When set, render only this page (1-based). Omit to render all pages. */
  pageNumber?: number;
  /** Called when the PDF is loaded with the total number of pages. */
  onNumPages?: (numPages: number) => void;
  /** Called when user clicks on a page: (pageNumber 1-based, x/y in canvas pixels). */
  onPageClick?: (pageNumber: number, x: number, y: number) => void;
  /** Placed fields to show as overlays (coordinates in scale-1 space). */
  fields?: PdfViewerField[];
  /** Selected field id for highlight. */
  selectedFieldId?: string | null;
  /** Optional callbacks for interactive overlay editing. */
  onFieldSelect?: (fieldId: string) => void;
  onFieldMove?: (fieldId: string, x: number, y: number) => void;
  onFieldResize?: (fieldId: string, width: number, height: number) => void;
  /** Overlay mode: admin editor (move/resize) or signer inputs. */
  mode?: "admin" | "signer";
  /** Field values for signer mode keyed by field id. */
  fieldValues?: Record<string, string>;
  /** Value change callback for signer mode. */
  onFieldValueChange?: (fieldId: string, value: string) => void;
};

/**
 * Renders PDF pages to canvas using PDF.js (pdfjs-dist).
 * Step 2.1.1: integrate PDF.js to render PDF pages in a canvas.
 */
const PAGE_WRAPPER_PADDING = 8;

export default function PdfViewer({
  url,
  scale = 1.25,
  className,
  pageNumber,
  onNumPages,
  onPageClick,
  fields = [],
  selectedFieldId = null,
  onFieldSelect,
  onFieldMove,
  onFieldResize,
  mode = "admin",
  fieldValues = {},
  onFieldValueChange,
}: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [slowLoad, setSlowLoad] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const renderTasksRef = useRef<{ cancel: () => void }[]>([]);
  const onNumPagesRef = useRef(onNumPages);
  const onPageClickRef = useRef(onPageClick);
  const onFieldSelectRef = useRef(onFieldSelect);
  const onFieldMoveRef = useRef(onFieldMove);
  const onFieldResizeRef = useRef(onFieldResize);
  const onFieldValueChangeRef = useRef(onFieldValueChange);

  onNumPagesRef.current = onNumPages;
  onPageClickRef.current = onPageClick;
  onFieldSelectRef.current = onFieldSelect;
  onFieldMoveRef.current = onFieldMove;
  onFieldResizeRef.current = onFieldResize;
  onFieldValueChangeRef.current = onFieldValueChange;

  const LOAD_TIMEOUT_MS = 12000;

  useEffect(() => {
    if (!url) {
      setError("No PDF URL provided");
      setLoading(false);
      return;
    }

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    async function loadPdf() {
      try {
        setError(null);
        setLoading(true);
        setSlowLoad(false);
        const pdfjsLib = await import("pdfjs-dist");

        if (typeof window !== "undefined" && pdfjsLib.GlobalWorkerOptions) {
          const v = pdfjsLib.version || "5.4.624";
          pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${v}/build/pdf.worker.min.mjs`;
        }

        setTimeout(() => {
          if (!cancelled) setSlowLoad(true);
        }, 3000);
        timeoutId = setTimeout(() => {
          if (!cancelled) {
            setError("PDF took too long to load. Use a same-origin PDF or check your network.");
            setLoading(false);
          }
        }, LOAD_TIMEOUT_MS);

        const loadingTask = pdfjsLib.getDocument({ url });
        const pdf = await loadingTask.promise;
        if (timeoutId) clearTimeout(timeoutId);
        timeoutId = null;
        if (cancelled) return;

        const n = pdf.numPages;
        if (!cancelled) onNumPagesRef.current?.(n);
        const container = containerRef.current;
        if (!container) return;

        container.innerHTML = "";

        const pagesToRender = pageNumber != null ? [Math.min(Math.max(1, pageNumber), n)] : Array.from({ length: n }, (_, i) => i + 1);
        for (const i of pagesToRender) {
          if (cancelled) return;
          const page = await pdf.getPage(i);
          const viewport = page.getViewport({ scale });

          const wrapper = document.createElement("div");
          wrapper.style.marginBottom = "16px";
          wrapper.style.boxShadow = "0 2px 8px rgba(0,0,0,0.15)";
          wrapper.style.backgroundColor = "#e0e0e0";
          wrapper.style.padding = `${PAGE_WRAPPER_PADDING}px`;
          wrapper.style.borderRadius = "4px";
          wrapper.style.position = "relative";
          wrapper.dataset.pageIndex = String(i - 1);

          if (onPageClickRef.current) {
            wrapper.style.cursor = "crosshair";
            wrapper.addEventListener("click", (e: MouseEvent) => {
              const rect = wrapper.getBoundingClientRect();
              const px = e.clientX - rect.left - PAGE_WRAPPER_PADDING;
              const py = e.clientY - rect.top - PAGE_WRAPPER_PADDING;
              onPageClickRef.current?.(i, Math.max(0, px), Math.max(0, py));
            });
          }

          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");
          if (!context) continue;

          canvas.height = viewport.height;
          canvas.width = viewport.width;
          canvas.style.display = "block";
          canvas.style.backgroundColor = "#fff";

          const task = page.render({
            canvasContext: context,
            canvas,
            viewport,
            intent: "display",
          });
          renderTasksRef.current.push(task);
          await task.promise;

          wrapper.appendChild(canvas);
          container.appendChild(wrapper);
        }

        setLoading(false);
        setSlowLoad(false);
      } catch (e) {
        if (timeoutId) clearTimeout(timeoutId);
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : "Failed to load PDF";
          setError(msg + " (Try the sample PDF from our server.)");
          setLoading(false);
        }
        setSlowLoad(false);
      }
    }

    loadPdf();
    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
      renderTasksRef.current.forEach((t) => t.cancel());
      renderTasksRef.current = [];
    };
  }, [url, scale, pageNumber]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || loading) return;
    for (let i = 0; i < container.children.length; i++) {
      const wrapper = container.children[i] as HTMLElement;
      const pageIndex = parseInt(wrapper.dataset.pageIndex ?? "-1", 10);
      const existing = wrapper.querySelectorAll(".pdf-viewer-field-overlay");
      existing.forEach((el) => el.remove());
      const pageFields = fields.filter((f) => f.pageIndex === pageIndex);
      for (const f of pageFields) {
        const overlay = document.createElement("div");
        overlay.className = "pdf-viewer-field-overlay";
        overlay.style.position = "absolute";
        overlay.style.left = `${PAGE_WRAPPER_PADDING + f.x * scale}px`;
        overlay.style.top = `${PAGE_WRAPPER_PADDING + f.y * scale}px`;
        overlay.style.width = `${f.width * scale}px`;
        overlay.style.height = `${f.height * scale}px`;
        overlay.style.border =
          mode === "signer"
            ? "1px solid rgba(30, 64, 175, 0.45)"
            : f.id === selectedFieldId
              ? "2px solid #1d4ed8"
              : "1.5px dashed #2563eb";
        overlay.style.backgroundColor =
          mode === "signer"
            ? "rgba(255,255,255,0.88)"
            : f.id === selectedFieldId
              ? "rgba(37, 99, 235, 0.18)"
              : "rgba(37, 99, 235, 0.12)";
        overlay.style.pointerEvents = "auto";
        overlay.style.borderRadius = "2px";
        overlay.style.cursor = mode === "signer" ? "default" : "move";
        overlay.title = f.name;
        overlay.style.overflow = "hidden";

        if (mode === "signer") {
          const value = fieldValues[f.id] ?? "";
          if (f.type === "text" || f.type === "date") {
            const input = document.createElement("input");
            input.type = f.type === "date" ? "date" : "text";
            input.value = value;
            input.placeholder = f.name;
            input.style.width = "100%";
            input.style.height = "100%";
            input.style.border = "none";
            input.style.outline = "none";
            input.style.padding = "2px 6px";
            input.style.fontSize = "12px";
            input.style.background = "transparent";
            input.addEventListener("input", () => {
              onFieldValueChangeRef.current?.(f.id, input.value);
            });
            overlay.appendChild(input);
          } else if (f.type === "checkbox") {
            const input = document.createElement("input");
            input.type = "checkbox";
            input.checked = value === "true";
            input.style.margin = "4px";
            input.addEventListener("change", () => {
              onFieldValueChangeRef.current?.(f.id, input.checked ? "true" : "false");
            });
            overlay.appendChild(input);
          } else if (f.type === "radio") {
            const select = document.createElement("select");
            select.value = value;
            select.style.width = "100%";
            select.style.height = "100%";
            select.style.border = "none";
            select.style.outline = "none";
            select.style.padding = "2px 6px";
            select.style.fontSize = "12px";
            const placeholder = document.createElement("option");
            placeholder.value = "";
            placeholder.text = "Select...";
            select.appendChild(placeholder);
            for (const option of f.options ?? []) {
              const item = document.createElement("option");
              item.value = option;
              item.text = option;
              select.appendChild(item);
            }
            select.addEventListener("change", () => {
              onFieldValueChangeRef.current?.(f.id, select.value);
            });
            overlay.appendChild(select);
          } else if (f.type === "signature") {
            const canvas = document.createElement("canvas");
            const width = Math.max(40, Math.floor(f.width * scale));
            const height = Math.max(24, Math.floor(f.height * scale));
            canvas.width = width;
            canvas.height = height;
            canvas.style.width = "100%";
            canvas.style.height = `calc(100% - 18px)`;
            canvas.style.cursor = "crosshair";
            canvas.style.display = "block";
            canvas.style.background = "#fff";
            canvas.style.borderBottom = "1px solid rgba(0,0,0,0.1)";
            const ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.lineWidth = 1.8;
              ctx.lineCap = "round";
              ctx.strokeStyle = "#111827";
            }
            let drawing = false;
            const point = (ev: MouseEvent) => {
              const rect = canvas.getBoundingClientRect();
              return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
            };
            const begin = (ev: MouseEvent) => {
              if (!ctx) return;
              drawing = true;
              const p = point(ev);
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
            };
            const move = (ev: MouseEvent) => {
              if (!ctx || !drawing) return;
              const p = point(ev);
              ctx.lineTo(p.x, p.y);
              ctx.stroke();
            };
            const end = () => {
              if (!drawing) return;
              drawing = false;
              onFieldValueChangeRef.current?.(f.id, canvas.toDataURL("image/png"));
            };
            canvas.addEventListener("mousedown", begin);
            canvas.addEventListener("mousemove", move);
            window.addEventListener("mouseup", end);

            const clearBtn = document.createElement("button");
            clearBtn.type = "button";
            clearBtn.textContent = "Clear";
            clearBtn.style.width = "100%";
            clearBtn.style.height = "18px";
            clearBtn.style.border = "none";
            clearBtn.style.fontSize = "11px";
            clearBtn.style.background = "rgba(30,64,175,0.08)";
            clearBtn.style.cursor = "pointer";
            clearBtn.addEventListener("click", () => {
              if (!ctx) return;
              ctx.clearRect(0, 0, canvas.width, canvas.height);
              onFieldValueChangeRef.current?.(f.id, "");
            });

            overlay.appendChild(canvas);
            overlay.appendChild(clearBtn);
          }
        } else {
          overlay.addEventListener("click", (e) => {
            e.stopPropagation();
            onFieldSelectRef.current?.(f.id);
          });

          overlay.addEventListener("mousedown", (e: MouseEvent) => {
            const target = e.target as HTMLElement;
            if (target.dataset.resizeHandle === "1") return;
            e.preventDefault();
            e.stopPropagation();
            onFieldSelectRef.current?.(f.id);

            const startMouseX = e.clientX;
            const startMouseY = e.clientY;
            const startX = f.x;
            const startY = f.y;

            const onMove = (ev: MouseEvent) => {
              const dx = (ev.clientX - startMouseX) / scale;
              const dy = (ev.clientY - startMouseY) / scale;
              onFieldMoveRef.current?.(f.id, Math.max(0, startX + dx), Math.max(0, startY + dy));
            };
            const onUp = () => {
              window.removeEventListener("mousemove", onMove);
              window.removeEventListener("mouseup", onUp);
            };
            window.addEventListener("mousemove", onMove);
            window.addEventListener("mouseup", onUp);
          });

          const resizeHandle = document.createElement("div");
          resizeHandle.dataset.resizeHandle = "1";
          resizeHandle.style.position = "absolute";
          resizeHandle.style.right = "-5px";
          resizeHandle.style.bottom = "-5px";
          resizeHandle.style.width = "10px";
          resizeHandle.style.height = "10px";
          resizeHandle.style.borderRadius = "50%";
          resizeHandle.style.backgroundColor = "#1d4ed8";
          resizeHandle.style.border = "1px solid white";
          resizeHandle.style.cursor = "nwse-resize";

          resizeHandle.addEventListener("mousedown", (e: MouseEvent) => {
            e.preventDefault();
            e.stopPropagation();
            onFieldSelectRef.current?.(f.id);

            const startMouseX = e.clientX;
            const startMouseY = e.clientY;
            const startW = f.width;
            const startH = f.height;
            const minW = 16;
            const minH = 16;

            const onMove = (ev: MouseEvent) => {
              const dw = (ev.clientX - startMouseX) / scale;
              const dh = (ev.clientY - startMouseY) / scale;
              onFieldResizeRef.current?.(f.id, Math.max(minW, startW + dw), Math.max(minH, startH + dh));
            };
            const onUp = () => {
              window.removeEventListener("mousemove", onMove);
              window.removeEventListener("mouseup", onUp);
            };
            window.addEventListener("mousemove", onMove);
            window.addEventListener("mouseup", onUp);
          });

          overlay.appendChild(resizeHandle);
        }
        wrapper.appendChild(overlay);
      }
    }
  }, [fields, loading, mode, scale, selectedFieldId]);

  if (error) {
    return (
      <Box sx={{ p: 3, textAlign: "center" }}>
        <Typography color="error">{error}</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ position: "relative", minHeight: 120 }}>
      {loading && (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 2,
            bgcolor: "background.paper",
            zIndex: 1,
          }}
        >
          <CircularProgress />
          <Typography variant="body2" color="text.secondary">
            Loading PDF…
          </Typography>
          {slowLoad && (
            <Typography variant="caption" color="text.secondary">
              Still loading… (worker or network may be slow)
            </Typography>
          )}
        </Box>
      )}
      <Box
        ref={containerRef}
        className={className}
        sx={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          visibility: loading ? "hidden" : "visible",
          minHeight: loading ? 0 : 200,
        }}
      />
    </Box>
  );
}
