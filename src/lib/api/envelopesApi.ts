import { apiClient } from "./client";

export type EnvelopeDto = {
  id: string;
  documentId: string;
  status: "draft" | "sent" | "completed";
  createdAt: string;
  submittedAt?: string;
  recipientEmail?: string;
  recipientName?: string;
  emailSentAt?: string;
  createdBy: string;
  finalPdfPath?: string;
  signingToken?: string;
  tokenExpiresAt?: string;
  signingUrl?: string;
};

export async function fetchEnvelopes(): Promise<EnvelopeDto[]> {
  const { data } = await apiClient.get<EnvelopeDto[]>("/envelopes");
  return data;
}

export async function sendEnvelope(
  envelopeId: string,
  email: string,
  name?: string,
): Promise<EnvelopeDto> {
  const { data } = await apiClient.post<EnvelopeDto>(`/envelopes/${envelopeId}/send`, {
    email,
    name,
  });
  return data;
}

export async function fetchEnvelopeFinalPdf(envelopeId: string): Promise<Blob> {
  const { data } = await apiClient.get(`/envelopes/${envelopeId}/final-file`, {
    responseType: "blob",
  });
  return data as Blob;
}
