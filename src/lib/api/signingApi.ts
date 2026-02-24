import { apiClient } from "./client";
import { isAxiosError } from "axios";

export type SigningValidationDto = {
  valid: true;
  envelopeId: string;
  documentId: string;
  tokenExpiresAt: string;
};

export async function validateSigningToken(
  token: string,
): Promise<SigningValidationDto> {
  const { data } = await apiClient.get<SigningValidationDto>(
    "/signing/validate",
    {
      params: { token },
    },
  );
  return data;
}

export type SigningSessionDto = SigningValidationDto & {
  envelope: {
    id: string;
    status: "draft" | "sent" | "completed";
  };
  document: {
    id: string;
    name: string;
    fileUrl: string;
  };
  fields: Array<{
    id: string;
    documentId: string;
    pageIndex: number;
    type: "text" | "date" | "checkbox" | "radio" | "signature";
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
    options?: string[];
    required: boolean;
  }>;
  recipient: {
    id: string;
    email: string;
    name?: string;
    role: string;
    order: number;
    status: "pending" | "signed";
  };
};

export async function fetchSigningSession(
  token: string,
): Promise<SigningSessionDto> {
  try {
    const { data } = await apiClient.get<SigningSessionDto>(
      "/signing/session",
      {
        params: { token },
      },
    );
    return data;
  } catch (error) {
    if (isAxiosError<{ message?: string }>(error)) {
      const status = error.response?.status;
      if (status === 410) throw new Error("This signing link has expired.");
      if (status === 404) throw new Error("This signing link is invalid.");
      if (status === 400) {
        const msg = error.response?.data?.message;
        throw new Error(msg || "This signing link is not usable.");
      }
    }
    throw new Error("Invalid or expired signing link.");
  }
}

export async function fetchSigningDocumentBlob(fileUrl: string): Promise<Blob> {
  const { data } = await apiClient.get<Blob>(fileUrl, {
    responseType: "blob",
  });
  return data;
}

export async function fetchFinalSignedDocumentBlob(token: string): Promise<Blob> {
  try {
    const { data } = await apiClient.get<Blob>("/signing/final-document", {
      params: { token },
      responseType: "blob",
    });
    return data;
  } catch (error) {
    if (isAxiosError<{ message?: string }>(error)) {
      const msg = error.response?.data?.message;
      throw new Error(msg || "Failed to download the final signed PDF.");
    }
    throw new Error("Failed to download the final signed PDF.");
  }
}

export type SigningSubmitDto = {
  accepted: true;
  envelopeId: string;
  recipientId: string;
  fieldValuesCount: number;
  recipientStatus: "signed";
  signedAt: string;
};

export async function submitSigning(
  token: string,
  recipientId: string,
  fieldValues: Array<{ fieldDefinitionId: string; value: string }>,
): Promise<SigningSubmitDto> {
  try {
    const { data } = await apiClient.post<SigningSubmitDto>("/signing/submit", {
      token,
      recipientId,
      fieldValues,
    });
    return data;
  } catch (error) {
    if (isAxiosError<{ message?: string }>(error)) {
      const msg = error.response?.data?.message;
      throw new Error(msg || "Failed to submit signing payload.");
    }
    throw new Error("Failed to submit signing payload.");
  }
}
