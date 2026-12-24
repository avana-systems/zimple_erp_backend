import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ApiDataResponse, ApiErrorResponse } from '../../../common/decorators/api-envelope.decorator';
import { UploadEmployeeDocumentDto } from '../employee-master/employee-master.dto';
import { EMPLOYEE_DOCUMENT_KINDS, EMPLOYEE_DOCUMENT_TYPES } from '../employee-master/employee-master.interface';
import { EmployeeDocumentService, UploadedDocumentFile } from './employee-document.service';

/** Multer stops reading past this; the service enforces the real 5 MB limit with a clear error. */
const UPLOAD_HARD_LIMIT = 10 * 1024 * 1024;

@ApiTags('Mastercreations · Employees')
@Controller('employee-masters/:id/documents')
export class EmployeeDocumentController {
  constructor(private readonly documents: EmployeeDocumentService) {}

  @Get()
  @RequirePermission('mastercreations.employee.view')
  @ApiOperation({
    summary: '"Documents & KYC Uploads": the three slots (ID proof, address proof, bank passbook) and what is on file',
    description: 'original_name is null without the restricted-data permission (sensitive_hidden=true).',
  })
  @ApiDataResponse(200, 'Slots', {
    sensitive_hidden: false,
    max_bytes: 5242880,
    accepted: ['application/pdf', 'image/jpeg', 'image/png'],
    slots: [
      {
        document_type: 'id_proof',
        label: 'ID Proof',
        accepted_kinds: ['aadhaar', 'pan', 'passport'],
        uploaded: true,
        document: { id: 'd1…', document_kind: 'aadhaar', mime_type: 'application/pdf', file_size: 182044, original_name: 'aadhaar.pdf', uploaded_at: '2026-12-24T05:54:00.000Z' },
      },
    ],
  })
  list(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.list(user, id);
  }

  @Post()
  @RequirePermission('mastercreations.employee.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: UPLOAD_HARD_LIMIT, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'document_type'],
      properties: {
        file: { type: 'string', format: 'binary', description: 'PDF, JPG or PNG, up to 5 MB' },
        document_type: { type: 'string', enum: [...EMPLOYEE_DOCUMENT_TYPES] },
        document_kind: { type: 'string', enum: [...EMPLOYEE_DOCUMENT_KINDS] },
      },
    },
  })
  @ApiOperation({ summary: '"Click to upload": upload or replace the file of one slot (after the employee is saved)' })
  @ApiDataResponse(201, 'Stored', { id: 'd1…', document_type: 'id_proof', document_kind: 'aadhaar', mime_type: 'application/pdf', file_size: 182044, uploaded_at: '2026-12-24T05:54:00.000Z' })
  @ApiErrorResponse(400, ['FILE_REQUIRED', 'EMPLOYEE_EXITED'], { message: 'Attach the document as the "file" field', details: { code: 'FILE_REQUIRED', field: 'file' } })
  @ApiErrorResponse(413, ['DOCUMENT_TOO_LARGE'], { message: 'Document is larger than 5 MB', details: { code: 'DOCUMENT_TOO_LARGE', field: 'file' } })
  @ApiErrorResponse(415, ['DOCUMENT_TYPE_UNSUPPORTED'], { message: 'Upload a PDF, JPG or PNG file', details: { code: 'DOCUMENT_TYPE_UNSUPPORTED', field: 'file' } })
  upload(
    @CurrentUser() user: BusinessAuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: UploadedDocumentFile | undefined,
    @Body() dto: UploadEmployeeDocumentDto,
  ) {
    return this.documents.upload(user, id, file, dto);
  }

  @Get(':documentId/file')
  @RequirePermission('mastercreations.employee.view')
  @ApiOperation({ summary: 'View / download a KYC document (owner or mastercreations.employee.sensitive.view only); never cached' })
  @ApiResponse({ status: 200, description: 'The file (application/pdf, image/jpeg or image/png)' })
  @ApiErrorResponse(403, ['SENSITIVE_DATA_FORBIDDEN'], { message: 'You may not view employee KYC documents', details: { code: 'SENSITIVE_DATA_FORBIDDEN' } })
  @ApiErrorResponse(404, ['DOCUMENT_NOT_FOUND'], { message: 'Document not found', details: { code: 'DOCUMENT_NOT_FOUND' } })
  async file(
    @CurrentUser() user: BusinessAuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { stream, size, mime, fileName } = await this.documents.download(user, id, documentId);

    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    return new StreamableFile(stream, { type: mime, disposition: `inline; filename="${fileName}"`, ...(size !== null && { length: size }) });
  }

  @Delete(':documentId')
  @RequirePermission('mastercreations.employee.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove an uploaded document (file deleted from storage)' })
  @ApiResponse({ status: 204, description: 'Deleted (no body)' })
  remove(
    @CurrentUser() user: BusinessAuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ) {
    return this.documents.remove(user, id, documentId);
  }
}
