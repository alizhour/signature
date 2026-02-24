import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import {
  addEnvelope,
  addDocument,
  getDocumentAbsolutePath,
  getDocumentById,
  getDocumentFilePath,
  getFieldDefinitionsByDocumentId,
  getDocuments,
  replaceFieldDefinitionsForDocument,
} from '../data/store';
import type {
  Document,
  Envelope,
  FieldDefinition,
  FieldType,
} from '../data/types';

const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46]); // %PDF
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB

type FieldDefinitionInput = {
  id?: string;
  pageIndex?: number;
  type?: string;
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  required?: boolean;
  options?: string[];
};

@Injectable()
export class DocumentsService {
  private readonly allowedFieldTypes: FieldType[] = [
    'text',
    'date',
    'checkbox',
    'radio',
    'signature',
  ];

  /**
   * Validate buffer is a PDF (magic bytes), save to uploads/{id}.pdf, add Document record.
   */
  uploadPdf(
    buffer: Buffer,
    originalName: string,
    uploadedBy: string,
  ): Document {
    if (buffer.length > MAX_FILE_SIZE) {
      throw new BadRequestException(
        `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB`,
      );
    }
    if (buffer.length < 4 || !buffer.subarray(0, 4).equals(PDF_MAGIC)) {
      throw new BadRequestException('File is not a valid PDF');
    }

    const id = crypto.randomUUID();
    const name = originalName.replace(/\.pdf$/i, '') || 'Untitled';
    const filePath = getDocumentFilePath(id);
    const absolutePath = getDocumentAbsolutePath(id);

    fs.writeFileSync(absolutePath, buffer);

    const doc: Document = {
      id,
      name,
      filePath,
      uploadedAt: new Date().toISOString(),
      uploadedBy,
    };
    return addDocument(doc);
  }

  listDocuments(): Document[] {
    return getDocuments();
  }

  getDocument(id: string): Document {
    const doc = getDocumentById(id);
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }

  /** Returns absolute path to the PDF file for streaming. Throws if not found. */
  getDocumentFilePathForStream(id: string): string {
    const doc = getDocumentById(id);
    if (!doc) throw new NotFoundException('Document not found');
    const path = getDocumentAbsolutePath(id);
    if (!fs.existsSync(path)) throw new NotFoundException('PDF file not found');
    return path;
  }

  listFieldDefinitions(documentId: string): FieldDefinition[] {
    const doc = getDocumentById(documentId);
    if (!doc) throw new NotFoundException('Document not found');
    return getFieldDefinitionsByDocumentId(documentId);
  }

  saveFieldDefinitions(
    documentId: string,
    input: FieldDefinitionInput[],
  ): FieldDefinition[] {
    const doc = getDocumentById(documentId);
    if (!doc) throw new NotFoundException('Document not found');

    const normalized: FieldDefinition[] = input.map((f, idx) => {
      if (!f.type || !this.allowedFieldTypes.includes(f.type as FieldType)) {
        throw new BadRequestException(`Invalid field type at index ${idx}`);
      }
      if (!f.name || typeof f.name !== 'string') {
        throw new BadRequestException(`Missing field name at index ${idx}`);
      }
      if (
        typeof f.x !== 'number' ||
        typeof f.y !== 'number' ||
        typeof f.width !== 'number' ||
        typeof f.height !== 'number'
      ) {
        throw new BadRequestException(`Invalid geometry at index ${idx}`);
      }

      return {
        id: typeof f.id === 'string' && f.id.length > 0 ? f.id : crypto.randomUUID(),
        documentId,
        pageIndex: typeof f.pageIndex === 'number' ? f.pageIndex : 0,
        type: f.type as FieldType,
        name: f.name,
        x: f.x,
        y: f.y,
        width: f.width,
        height: f.height,
        required: Boolean(f.required),
        options: Array.isArray(f.options) ? f.options : undefined,
      };
    });

    const names = normalized.map((f) => f.name);
    if (new Set(names).size !== names.length) {
      throw new BadRequestException('Field names must be unique per document');
    }

    replaceFieldDefinitionsForDocument(documentId, normalized);
    return getFieldDefinitionsByDocumentId(documentId);
  }

  createDraftEnvelope(documentId: string, createdBy: string): Envelope {
    const doc = getDocumentById(documentId);
    if (!doc) throw new NotFoundException('Document not found');

    const envelope: Envelope = {
      id: crypto.randomUUID(),
      documentId,
      status: 'draft',
      createdAt: new Date().toISOString(),
      createdBy,
    };

    return addEnvelope(envelope);
  }
}
