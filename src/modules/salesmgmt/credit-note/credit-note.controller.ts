import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { CreateCreditNoteDto, CreditNoteQueryDto } from './credit-note.dto';
import { CreditNoteService } from './credit-note.service';

@ApiTags('Sales · Credit notes')
@Controller('credit-notes')
export class CreditNoteController {
  constructor(private readonly notes: CreditNoteService) {}

  @Get()
  @RequirePermission('salesmgmt.credit_note.view')
  @ApiOperation({ summary: 'Credit notes (?customer_master_id=&status=open for the redemption dialog)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: CreditNoteQueryDto) {
    return this.notes.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('salesmgmt.credit_note.view')
  @ApiOperation({ summary: 'A credit note with its redemptions' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.notes.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('salesmgmt.credit_note.manage')
  @ApiOperation({ summary: 'Issue a manual credit note / sales adjustment' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateCreditNoteDto) {
    return this.notes.create(user, dto);
  }

  @Post(':id/cancel')
  @RequirePermission('salesmgmt.credit_note.manage')
  @ApiOperation({ summary: 'Cancel an unredeemed credit note' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.notes.cancel(user, id, dto);
  }
}
