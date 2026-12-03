import { ConflictException } from '@nestjs/common';

/** Status column shared by stock and purchase documents (status CHECK in each migration). */
export enum DocumentStatus {
  Draft = 'draft',
  Posted = 'posted',
  Cancelled = 'cancelled',
}

/** 409 unless the document is in one of the allowed states. */
export function assertDocumentStatus(doc: { status: string }, allowed: DocumentStatus[], action: string): void {
  if (!allowed.includes(doc.status as DocumentStatus)) {
    throw new ConflictException({
      message: `Cannot ${action} a ${doc.status} document`,
      details: { code: 'INVALID_DOCUMENT_STATUS', status: doc.status, allowed },
    });
  }
}

/** Today's date as 'YYYY-MM-DD' in Indian Standard Time (business dates are IST). */
export function todayIst(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}
