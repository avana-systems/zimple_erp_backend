import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ApiDataResponse, ApiErrorResponse } from '../../../common/decorators/api-envelope.decorator';
import {
  CreateCustomerMasterDto,
  CustomerAuditQueryDto,
  CustomerQueryDto,
  CustomerStatementQueryDto,
  CustomerSupplyTypeQueryDto,
  QuickCustomerDto,
  UpdateCustomerMasterDto,
} from './customer-master.dto';
import { CREDIT_PERIOD_PRESETS, CUSTOMER_TIERS, CUSTOMER_TYPES } from './customer-master.interface';
import { CustomerMasterService } from './customer-master.service';

const SAVE_ERRORS_400 = [
  'PHONE_INVALID',
  'WHATSAPP_REQUIRED',
  'GSTIN_INVALID',
  'GSTIN_REQUIRED',
  'UIN_NOT_ALLOWED',
  'GSTIN_STATE_MISMATCH',
  'STATE_UNKNOWN',
  'CREDIT_LIMIT_REQUIRED',
  'INACTIVE_REFERENCE',
];

const EXAMPLE_CUSTOMER = {
  id: '9f1c…',
  customer_master_code: 421,
  customer_type: 'b2b_wholesale',
  customer_name: 'Anjali Agarwal',
  customer_contact_person: 'Vikas Sharma',
  customer_location_id: 'a71e…',
  customer_gstin: '07AAACS1429B1Z4',
  customer_gstin_status: 'Active',
  customer_gstin_taxpayer_type: 'Regular',
  customer_gstin_legal_name: 'Anjali Agarwal',
  customer_gstin_verified_at: '2026-12-11T05:54:00.000Z',
  customer_phone: '+919810123456',
  customer_is_whatsapp_same: true,
  customer_whatsapp: '+919810123456',
  customer_email: 'accounts@sharmatraders.in',
  customer_ebill_auto: true,
  customer_add1: 'Shop #14-16, DDA Market',
  customer_add2: 'Block C, Connaught Circus',
  customer_pincode: '110001',
  customer_city: 'New Delhi',
  customer_district: 'Delhi - Central',
  customer_state_code: '07',
  customer_allow_credit: true,
  customer_account_id: 'c0d2…',
  customer_credit_limit: '300000.00',
  customer_credit_days: 30,
  customer_birthdate: '1982-08-18',
  customer_anniversary: '2008-12-04',
  customer_tier: 'gold',
  is_active: true,
};

@ApiTags('Customers')
@Controller('customer-masters')
export class CustomerMasterController {
  constructor(private readonly customers: CustomerMasterService) {}

  @Get()
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({
    summary: 'Customer Directory: search by name, contact person, phone, GSTIN or code; tabs by type / credit; with outstanding',
  })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: CustomerQueryDto) {
    return this.customers.list(user.businessId, query);
  }

  @Get('summary')
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({ summary: 'Directory tab counts: All, B2B Wholesale, B2C Retail, Institutional, Credit Active' })
  @ApiDataResponse(200, 'Counts of active customers', { all: 3842, b2b_wholesale: 1200, b2c_retail: 2400, institutional: 242, credit_active: 642 })
  summary(@CurrentUser() user: BusinessAuthUser) {
    return this.customers.summary(user.businessId);
  }

  @Get('options')
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({ summary: 'Dropdown values: customer types (with hints), loyalty tiers, credit period presets' })
  @ApiDataResponse(200, 'Option lists', { customer_types: CUSTOMER_TYPES, customer_tiers: CUSTOMER_TIERS, credit_period_presets: CREDIT_PERIOD_PRESETS })
  options() {
    return this.customers.options();
  }

  @Get('gstin/:gstin')
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({
    summary: 'Validate a GSTIN / UIN for the customer form; returns state, PAN and any customer already using it',
    description: 'GSTIN: format and check digit. UIN: format only. Taxpayer status from the GST portal is not checked (no GSP connected).',
  })
  @ApiParam({ name: 'gstin', example: '07AAACS1429B1Z4' })
  @ApiDataResponse(200, 'Valid identifier', {
    id: '07AAACS1429B1Z4',
    kind: 'gstin',
    valid: true,
    state_code: '07',
    state_name: 'Delhi',
    pan: 'AAACS1429B',
    existing_customer: null,
  })
  @ApiErrorResponse(400, ['GSTIN_INVALID'], { message: 'Invalid GSTIN / UIN', details: { code: 'GSTIN_INVALID', field: 'customer_gstin' } })
  checkGstin(@CurrentUser() user: BusinessAuthUser, @Param('gstin') gstin: string) {
    return this.customers.checkGstin(user.businessId, gstin);
  }

  @Get('next-code')
  @RequirePermission('customermgmt.customer.manage')
  @ApiOperation({
    summary: '"Customer Code: Auto-generated" on a New Customer form',
    description: 'A preview: the code is assigned when the customer is saved, so another user saving first takes it.',
  })
  @ApiDataResponse(200, 'Next code', { next_customer_master_code: 422 })
  nextCode(@CurrentUser() user: BusinessAuthUser) {
    return this.customers.nextCode(user.businessId);
  }

  @Get('supply-type')
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({
    summary: '"Place of Supply Rules": intra-state (CGST+SGST) or inter-state (IGST) for the form as typed',
    description: 'Compares the state of the originating location with state_code, or with the state of customer_gstin.',
  })
  @ApiDataResponse(200, 'Supply type', {
    origin_location_id: 'a71e…',
    origin_state_code: '07',
    place_of_supply_state_code: '07',
    place_of_supply_state_name: 'Delhi',
    supply_type: 'intra_state',
    tax_split: 'CGST+SGST',
    label: 'Intra-State CGST+SGST',
  })
  @ApiErrorResponse(400, ['GSTIN_INVALID', 'GSTIN_STATE_MISMATCH', 'STATE_UNKNOWN', 'LOCATION_STATE_MISSING'], {
    message: 'Unknown GST state code',
    details: { code: 'STATE_UNKNOWN', field: 'state_code' },
  })
  @ApiErrorResponse(404, ['LOCATION_NOT_FOUND'], { message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND', field: 'location_id' } })
  supplyType(@CurrentUser() user: BusinessAuthUser, @Query() query: CustomerSupplyTypeQueryDto) {
    return this.customers.supplyType(user.businessId, query);
  }

  @Get(':id/audit')
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({
    summary: '"View / Audit": change history of the customer, newest first',
    description: 'One entry per create, quick add, edit and GSTIN re-check, with each changed field as { from, to }. Edits that changed nothing are not listed.',
  })
  @ApiDataResponse(200, 'History page', {
    data: [
      {
        id: '5d0e…',
        action: 'update',
        customer_version: 4,
        changes: { customer_credit_limit: { from: '200000.00', to: '300000.00' } },
        changed_fields: ['customer_credit_limit'],
        created_at: '2026-12-11T05:54:00.000Z',
        created_by: 'b1c2…',
        created_by_name: 'Rajesh Sharma',
      },
    ],
    total: 1,
    page: 1,
    pageSize: 50,
  })
  @ApiErrorResponse(404, ['CUSTOMER_NOT_FOUND'], { message: 'Customer not found', details: { code: 'CUSTOMER_NOT_FOUND' } })
  audit(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() query: CustomerAuditQueryDto) {
    return this.customers.auditTrail(user.businessId, id, query);
  }

  @Post(':id/gstin/verify')
  @RequirePermission('customermgmt.customer.manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: '"GSTIN Verified & Active": check the saved GSTIN / UIN on the GST portal again and store the answer',
    description:
      'The answer is also stored automatically whenever a new GSTIN is saved. checked=false means no GST Suvidha Provider is connected (or it did not answer); the saved check is then unchanged.',
  })
  @ApiDataResponse(200, 'Check result', {
    portal_configured: true,
    provider: 'gsp',
    checked: true,
    customer_gstin: '07AAACS1429B1Z4',
    customer_gstin_status: 'Active',
    customer_gstin_taxpayer_type: 'Regular',
    customer_gstin_legal_name: 'Anjali Agarwal',
    customer_gstin_verified_at: '2026-12-11T05:54:00.000Z',
    is_active_taxpayer: true,
    portal_details: null,
  })
  @ApiErrorResponse(400, ['GSTIN_MISSING'], { message: 'The customer has no GSTIN / UIN', details: { code: 'GSTIN_MISSING', field: 'customer_gstin' } })
  @ApiErrorResponse(404, ['CUSTOMER_NOT_FOUND'], { message: 'Customer not found', details: { code: 'CUSTOMER_NOT_FOUND' } })
  verifyGstin(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.customers.verifyGstin(user, id);
  }

  @Get(':id')
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({
    summary: 'Edit screen: customer, header (origin, created / updated by, last activity), credit ledger and health, supply type, bills',
  })
  @ApiDataResponse(200, 'Customer with screen panels', {
    ...EXAMPLE_CUSTOMER,
    origin_location: { id: 'a71e…', location_master_code: 1, location_name: 'Connaught Place Main Warehouse', state_code: '07' },
    created_by_name: 'Rajesh Sharma',
    updated_by_name: 'Rajesh Sharma',
    last_updated_at: '2026-12-11T05:54:00.000Z',
    last_updated_by_name: 'Rajesh Sharma',
    loyalty: { tier: 'gold', tier_label: 'Gold', points: 1840, redeemable_value: '1840.00', can_redeem: true, program_enabled: true, birthday_multiplier: '2.00' },
    last_activity: { sale_date_time: '2026-12-09T05:54:00.000Z', bill_num: 'B-1042', counter_name: 'POS Counter #02', location_name: 'Connaught Place Main Warehouse' },
    credit_account: { id: 'c0d2…', accounts_master_code: 40291, acc_name: 'Anjali Agarwal (Customer #421)' },
    credit_health: {
      allow_credit: true,
      credit_limit: '300000.00',
      current_outstanding: '142850.00',
      available_credit: '157150.00',
      utilization_pct: 47.6,
      overdue_invoices: 0,
      overdue_amount: '0.00',
      credit_days: 30,
      status: 'healthy',
    },
    supply_type: 'intra_state',
    outstanding_bills: [],
    open_credit_notes: [],
    recent_bills: [],
  })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.customers.getDetail(user.businessId, id);
  }

  @Get(':id/statement')
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({
    summary: 'Ledger Statement: bills (Dr), payments, receipts and returns (Cr) with running balance',
    description:
      'Bill-wise receivables. Default period: 1 April of the current financial year to today. closing_balance equals ' +
      'outstanding_now when the period runs to today. Open credit notes are listed separately (store credit, not a payment).',
  })
  @ApiDataResponse(200, 'Statement', {
    customer: { id: '9f1c…', customer_master_code: 421, customer_name: 'Anjali Agarwal', customer_gstin: '07AAACS1429B1Z4', customer_phone: '+919810123456' },
    from: '2026-04-01',
    to: '2026-12-09',
    opening_balance: '0.00',
    total_debit: '185000.00',
    total_credit: '42150.00',
    closing_balance: '142850.00',
    outstanding_now: '142850.00',
    entries: [
      { entry_date: '2026-11-02', entry_type: 'bill', reference: 'B-1042', document_id: '…', particulars: 'Sales bill', debit: '85000.00', credit: '0.00', balance: '85000.00' },
      { entry_date: '2026-11-02', entry_type: 'payment', reference: 'B-1042', document_id: '…', particulars: 'UPI at billing', debit: '0.00', credit: '20000.00', balance: '65000.00' },
      { entry_date: '2026-11-20', entry_type: 'receipt', reference: 'B-1042', document_id: '…', particulars: 'Cash received', debit: '0.00', credit: '15000.00', balance: '50000.00' },
    ],
    open_credit_notes: [{ credit_note_no: 'CN-0007', balance: '1200.00', valid_until: '2027-03-31' }],
  })
  @ApiErrorResponse(400, ['DATE_RANGE_INVALID'], { message: 'from is after to', details: { code: 'DATE_RANGE_INVALID', field: 'from' } })
  statement(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() query: CustomerStatementQueryDto) {
    return this.customers.statement(user.businessId, id, query);
  }

  @Post(':id/statement/whatsapp')
  @RequirePermission('customermgmt.customer.view')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: '"WhatsApp Statement": send the statement summary to the WhatsApp number of the customer',
    description:
      "Sent through the configured WhatsApp gateway (WHATSAPP_PROVIDER, default gupshup) and recorded in GET /customer-notifications. status='dry_run' means the gateway has no real credentials yet (dummy key): the message was only written to the server log.",
  })
  @ApiDataResponse(200, 'Sent', { channel: 'whatsapp', provider: 'gupshup', status: 'dry_run', provider_message_id: null, log_id: '0b8e…', sent_to: '+919810123456', from: '2026-04-01', to: '2026-12-09', closing_balance: '142850.00', entries: 12, message: 'Sharma Traders: account statement…' })
  @ApiErrorResponse(400, ['WHATSAPP_MISSING', 'DATE_RANGE_INVALID'], { message: 'The customer has no WhatsApp number', details: { code: 'WHATSAPP_MISSING', field: 'customer_whatsapp' } })
  @ApiErrorResponse(503, ['NOTIFICATION_FAILED'], { message: 'WhatsApp message could not be sent; try again', details: { code: 'NOTIFICATION_FAILED' } })
  sendStatement(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: CustomerStatementQueryDto) {
    return this.customers.sendStatementOnWhatsApp(user, id, body);
  }

  @Post()
  @RequirePermission('customermgmt.customer.manage')
  @ApiOperation({
    summary: 'New Customer (Save & Update): creates the customer; credit customers also get a ledger under Sundry Debtors',
    description:
      'B2B Wholesale needs a GSTIN; a UIN is accepted only for Institutional / Govt. The GSTIN sets the state code. ' +
      'WhatsApp copies the phone unless customer_is_whatsapp_same is false. customer_account_id is filled in by the server.',
  })
  @ApiDataResponse(201, 'Customer created', EXAMPLE_CUSTOMER)
  @ApiErrorResponse(400, SAVE_ERRORS_400, { message: 'B2B Wholesale customers need a GSTIN', details: { code: 'GSTIN_REQUIRED', field: 'customer_gstin' } })
  @ApiErrorResponse(404, ['LOCATION_NOT_FOUND'], { message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND', field: 'customer_location_id' } })
  @ApiErrorResponse(409, ['CUSTOMER_PHONE_TAKEN', 'CUSTOMER_GSTIN_TAKEN'], {
    message: 'Phone already belongs to Anjali Agarwal',
    details: { code: 'CUSTOMER_PHONE_TAKEN', field: 'customer_phone', existing_customer: { id: '9f1c…', customer_master_code: 421, customer_name: 'Anjali Agarwal' } },
  })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateCustomerMasterDto) {
    return this.customers.create(user, dto);
  }

  @Post('quick')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'Quick Customer Add at the POS (name + phone, B2C Retail; returns the existing customer for a known phone)' })
  quick(@CurrentUser() user: BusinessAuthUser, @Body() dto: QuickCustomerDto) {
    return this.customers.quickAdd(user, dto);
  }

  @Patch(':id')
  @RequirePermission('customermgmt.customer.manage')
  @ApiOperation({
    summary: 'Edit Customer (Save & Update): any subset of fields; cross-field rules are checked against the saved customer',
    description: 'Turning credit on creates the Sundry Debtors ledger; afterwards the ledger follows the customer (name, limit, terms, address).',
  })
  @ApiDataResponse(200, 'Customer updated', EXAMPLE_CUSTOMER)
  @ApiErrorResponse(400, SAVE_ERRORS_400, {
    message: 'Credit customers need a credit limit above zero',
    details: { code: 'CREDIT_LIMIT_REQUIRED', field: 'customer_credit_limit' },
  })
  @ApiErrorResponse(404, ['CUSTOMER_NOT_FOUND', 'LOCATION_NOT_FOUND'], { message: 'Customer not found', details: { code: 'CUSTOMER_NOT_FOUND' } })
  @ApiErrorResponse(409, ['CUSTOMER_PHONE_TAKEN', 'CUSTOMER_GSTIN_TAKEN'], {
    message: 'GSTIN / UIN already belongs to Anjali Agarwal',
    details: { code: 'CUSTOMER_GSTIN_TAKEN', field: 'customer_gstin' },
  })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCustomerMasterDto) {
    return this.customers.update(user, id, dto);
  }
}
