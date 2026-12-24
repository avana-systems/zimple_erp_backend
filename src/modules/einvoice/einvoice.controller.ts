import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../common/auth/decorators';
import { CancelIrnDto, EinvoiceCredentialsDto, EinvoiceLogQueryDto, EinvoicePendingQueryDto } from './einvoice.dto';
import { EinvoiceService } from './einvoice.service';

@ApiTags('Sales · GST e-invoice')
@Controller('einvoice')
export class EinvoiceController {
  constructor(private readonly einvoice: EinvoiceService) {}

  @Get('pending')
  @RequirePermission('salesmgmt.bill.view')
  @ApiOperation({ summary: 'Bills and credit notes waiting for an IRN (pending / failed) with the last IRP error and attempts' })
  pending(@CurrentUser() user: BusinessAuthUser, @Query() query: EinvoicePendingQueryDto) {
    return this.einvoice.pending(user.businessId, query);
  }

  @Get('logs')
  @RequirePermission('salesmgmt.bill.view')
  @ApiOperation({ summary: 'IRP call log (?doc_type=&doc_id= for one document; include_payload=true for JSON sent / received)' })
  logs(@CurrentUser() user: BusinessAuthUser, @Query() query: EinvoiceLogQueryDto) {
    return this.einvoice.logs(user.businessId, query);
  }

  // ---------------------------------------------------------------- sales invoices (INV)

  @Get('sales-registers/:id/payload')
  @RequirePermission('salesmgmt.bill.view')
  @ApiOperation({ summary: 'E-invoice JSON for a bill, with IRP validation issues and readiness (sends nothing)' })
  billPayload(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.einvoice.preview(user.businessId, 'sales_register', id);
  }

  @Post('sales-registers/:id/generate')
  @RequirePermission('salesmgmt.einvoice.manage')
  @ApiOperation({ summary: 'Generate the IRN for a B2B bill: stores IRN, ack no / date, signed QR (and e-way bill if returned)' })
  billGenerate(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.einvoice.generate(user, 'sales_register', id);
  }

  @Post('sales-registers/:id/cancel')
  @RequirePermission('salesmgmt.einvoice.manage')
  @ApiOperation({ summary: 'Cancel the bill IRN at the IRP (within 24 hours); then the bill can be voided' })
  billCancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelIrnDto) {
    return this.einvoice.cancel(user, 'sales_register', id, dto);
  }

  // ---------------------------------------------------------------- credit notes (CRN) = sales returns

  @Get('sales-returns/:id/payload')
  @RequirePermission('salesmgmt.return.view')
  @ApiOperation({ summary: 'E-invoice JSON (CRN) for a sales return / credit note, with validation issues (sends nothing)' })
  returnPayload(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.einvoice.preview(user.businessId, 'sales_return', id);
  }

  @Post('sales-returns/:id/generate')
  @RequirePermission('salesmgmt.einvoice.manage')
  @ApiOperation({ summary: 'Generate the IRN for a credit note (sales return against a B2B invoice)' })
  returnGenerate(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.einvoice.generate(user, 'sales_return', id);
  }

  @Post('sales-returns/:id/cancel')
  @RequirePermission('salesmgmt.einvoice.manage')
  @ApiOperation({ summary: 'Cancel the credit note IRN at the IRP (within 24 hours)' })
  returnCancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelIrnDto) {
    return this.einvoice.cancel(user, 'sales_return', id, dto);
  }

  // ---------------------------------------------------------------- portal credentials per GSTIN

  @Put('gst-registrations/:id/credentials')
  @RequirePermission('salesmgmt.einvoice.manage')
  @ApiOperation({ summary: "Save the GSTIN's e-invoice portal API user / password (password stored encrypted)" })
  setCredentials(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EinvoiceCredentialsDto) {
    return this.einvoice.setCredentials(user, id, dto);
  }

  @Post('gst-registrations/:id/test')
  @RequirePermission('salesmgmt.einvoice.manage')
  @ApiOperation({ summary: 'Test connection: log in at the IRP with the saved credentials' })
  test(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.einvoice.testCredentials(user, id);
  }
}
