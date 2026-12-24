import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { randomUUID } from 'crypto';
import { Readable } from 'stream';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { sniffImage } from '../../../common/utils/image.util';
import { MediaStorageService } from '../../media/media-storage.service';
import { UploadEmployeeDocumentDto } from '../employee-master/employee-master.dto';
import { EMPLOYEE_DOCUMENT_SLOTS, EmployeeDocumentType, EmployeeStatus } from '../employee-master/employee-master.interface';
import { EmployeeMasterService } from '../employee-master/employee-master.service';
import { EmployeeDocumentModel } from './employee-document.model';

/** PDF, JPG or PNG, up to 5 MB (the screen's "PDF, JPG, PNG"). */
export const EMPLOYEE_DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;

export interface UploadedDocumentFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/** S3 sub-folder per document slot. */
const DOCUMENT_FOLDERS: Record<EmployeeDocumentType, string> = {
  id_proof: 'id-proof',
  address_proof: 'address-proof',
  bank_proof: 'bank-proof',
};

/**
 * Where a KYC file lives in the media bucket (under MEDIA_S3_PREFIX):
 *   employee-documents/<business id>/<employee id>/<id-proof | address-proof | bank-proof>/<random uuid>.<pdf | jpg | png>
 * One folder per business and employee keeps a business's or an employee's files easy to find, export or purge.
 */
export function employeeDocumentKey(businessId: string, employeeId: string, type: EmployeeDocumentType, ext: string): string {
  return `employee-documents/${businessId}/${employeeId}/${DOCUMENT_FOLDERS[type]}/${randomUUID()}.${ext}`;
}

/** Recognises the file from its bytes, not from the client's name or MIME type. */
function sniffDocument(buf: Buffer): { mime: string; ext: 'pdf' | 'jpg' | 'png' } | null {
  if (buf.length >= 5 && buf.toString('ascii', 0, 5) === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };

  const image = sniffImage(buf);

  return image && image.ext !== 'webp' ? { mime: image.mime, ext: image.ext } : null;
}

/**
 * "Documents & KYC Uploads": one current file per employee and slot (ID proof, address proof, bank proof), kept in
 * private media storage. Anyone who may view employees sees which slots are filled; file names and downloads need
 * the restricted-data permission (mastercreations.employee.sensitive.view, or the owner).
 */
@Injectable()
export class EmployeeDocumentService {
  constructor(
    @InjectModel(EmployeeDocumentModel) private readonly documents: typeof EmployeeDocumentModel,
    private readonly employees: EmployeeMasterService,
    private readonly storage: MediaStorageService,
    private readonly sequelize: Sequelize,
  ) {}

  /** The three upload slots with what is on file. */
  async list(auth: BusinessAuthUser, employeeId: string) {
    await this.employees.get(auth.businessId, employeeId);

    const [rows, sensitive] = await Promise.all([
      this.documents.findAll({ where: { business_id: auth.businessId, employee_master_id: employeeId } }),
      this.employees.canSeeSensitive(auth),
    ]);
    const byType = new Map(rows.map((r) => [r.document_type, r]));

    return {
      sensitive_hidden: !sensitive,
      max_bytes: EMPLOYEE_DOCUMENT_MAX_BYTES,
      accepted: ['application/pdf', 'image/jpeg', 'image/png'],
      slots: EMPLOYEE_DOCUMENT_SLOTS.map((slot) => {
        const doc = byType.get(slot.type);

        return {
          document_type: slot.type,
          label: slot.label,
          accepted_kinds: slot.kinds,
          uploaded: !!doc,
          document: doc
            ? {
                id: doc.id,
                document_kind: doc.document_kind,
                mime_type: doc.mime_type,
                file_size: doc.file_size,
                original_name: sensitive ? doc.original_name : null,
                uploaded_at: doc.updated_at,
              }
            : null,
        };
      }),
    };
  }

  /** Upload or replace the file of one slot. */
  async upload(auth: BusinessAuthUser, employeeId: string, file: UploadedDocumentFile | undefined, dto: UploadEmployeeDocumentDto) {
    if (!file?.buffer?.length) throw new BadRequestException({ message: 'Attach the document as the "file" field', details: { code: 'FILE_REQUIRED', field: 'file' } });
    if (file.size > EMPLOYEE_DOCUMENT_MAX_BYTES) {
      throw new PayloadTooLargeException({
        message: 'Document is larger than 5 MB',
        details: { code: 'DOCUMENT_TOO_LARGE', field: 'file', max_bytes: EMPLOYEE_DOCUMENT_MAX_BYTES },
      });
    }

    const kind = sniffDocument(file.buffer);

    if (!kind) throw new UnsupportedMediaTypeException({ message: 'Upload a PDF, JPG or PNG file', details: { code: 'DOCUMENT_TYPE_UNSUPPORTED', field: 'file' } });

    const employee = await this.employees.get(auth.businessId, employeeId);

    if (employee.status === EmployeeStatus.Exited) throw new BadRequestException({ message: 'Employee has exited', details: { code: 'EMPLOYEE_EXITED' } });

    const key = employeeDocumentKey(auth.businessId, employeeId, dto.document_type, kind.ext);
    let replacedKey: string | null = null;

    await this.storage.save(key, file.buffer, kind.mime);
    try {
      const saved = await this.sequelize.transaction(async (transaction) => {
        const where = { business_id: auth.businessId, employee_master_id: employeeId, document_type: dto.document_type };
        const existing = await this.documents.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
        const values = {
          document_kind: dto.document_kind ?? null,
          storage_key: key,
          mime_type: kind.mime,
          file_size: file.size,
          original_name: file.originalname ? file.originalname.slice(0, 200) : null,
        };

        if (existing) {
          replacedKey = existing.storage_key;

          return existing.update({ ...values, updated_by: auth.actorId }, { transaction });
        }

        return this.documents.create({ ...where, ...values, created_by: auth.actorId }, { transaction });
      });

      if (replacedKey) await this.storage.remove(replacedKey);

      return { id: saved.id, document_type: saved.document_type, document_kind: saved.document_kind, mime_type: saved.mime_type, file_size: saved.file_size, uploaded_at: saved.updated_at };
    } catch (error) {
      await this.storage.remove(key);
      throw error;
    }
  }

  /** The file itself, for viewers allowed restricted data. */
  async download(auth: BusinessAuthUser, employeeId: string, documentId: string): Promise<{ stream: Readable; size: number | null; mime: string; fileName: string }> {
    if (!(await this.employees.canSeeSensitive(auth))) {
      throw new ForbiddenException({ message: 'You may not view employee KYC documents', details: { code: 'SENSITIVE_DATA_FORBIDDEN' } });
    }

    const doc = await this.get(auth, employeeId, documentId);
    const { stream, size } = await this.storage.stream(doc.storage_key);
    const ext = doc.storage_key.split('.').pop();

    return { stream, size, mime: doc.mime_type, fileName: `${doc.document_type}.${ext}` };
  }

  async remove(auth: BusinessAuthUser, employeeId: string, documentId: string): Promise<void> {
    const doc = await this.get(auth, employeeId, documentId);

    await doc.destroy();
    await this.storage.remove(doc.storage_key);
  }

  private async get(auth: BusinessAuthUser, employeeId: string, documentId: string) {
    const doc = await this.documents.findOne({ where: { business_id: auth.businessId, employee_master_id: employeeId, id: documentId } });

    if (!doc) throw new NotFoundException({ message: 'Document not found', details: { code: 'DOCUMENT_NOT_FOUND' } });

    return doc;
  }
}
