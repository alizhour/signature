import { apiClient } from "./client";

export type DocumentDto = {
  id: string;
  name: string;
  filePath: string;
  uploadedAt: string;
  uploadedBy: string;
};

export type FieldDefinitionDto = {
  id: string;
  documentId: string;
  pageIndex: number;
  type: "text" | "date" | "checkbox" | "radio" | "signature";
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  required: boolean;
  options?: string[];
};

export type EnvelopeDto = {
  id: string;
  documentId: string;
  status: "draft" | "sent" | "completed";
  createdAt: string;
  createdBy: string;
  finalPdfPath?: string;
  signingToken?: string;
  tokenExpiresAt?: string;
};

export async function fetchDocuments(): Promise<DocumentDto[]> {
  const { data } = await apiClient.get<DocumentDto[]>("/documents");
  return data;
}

export async function fetchDocument(id: string): Promise<DocumentDto> {
  const { data } = await apiClient.get<DocumentDto>(`/documents/${id}`);
  return data;
}

export async function uploadDocument(file: File): Promise<DocumentDto> {
  const formData = new FormData();
  formData.append("file", file);
  const { data } = await apiClient.post<DocumentDto>("/documents/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

/** Fetches the PDF file as a Blob (for use with createObjectURL in the viewer). */
export async function fetchDocumentFile(id: string): Promise<Blob> {
  const { data } = await apiClient.get(`/documents/file/${id}`, {
    responseType: "blob",
  });
  return data as Blob;
}

export async function fetchDocumentFields(id: string): Promise<FieldDefinitionDto[]> {
  const { data } = await apiClient.get<FieldDefinitionDto[]>(`/documents/${id}/fields`);
  return data;
}

export async function saveDocumentFields(
  id: string,
  fields: FieldDefinitionDto[],
): Promise<FieldDefinitionDto[]> {
  const { data } = await apiClient.put<FieldDefinitionDto[]>(`/documents/${id}/fields`, {
    fields,
  });
  return data;
}

export async function createDraftEnvelope(documentId: string): Promise<EnvelopeDto> {
  const { data } = await apiClient.post<EnvelopeDto>(
    `/documents/${documentId}/envelopes/draft`,
  );
  return data;
}
