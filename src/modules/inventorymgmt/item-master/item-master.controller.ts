import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ApiErrorResponse } from '../../../common/decorators/api-envelope.decorator';
import { ItemCatalogService } from './item-catalog.service';
import { ItemImageService, UploadedImageFile } from './item-image.service';
import {
  AddItemBarcodeDto,
  CreateItemMasterDto,
  CreateVariantsDto,
  DuplicateItemDto,
  GenerateBarcodeDto,
  ItemCatalogQueryDto,
  ItemCatalogSummaryQueryDto,
  ItemMasterQueryDto,
  SetBundleComponentsDto,
  SkuSuggestionQueryDto,
  UpdateItemImageDto,
  UpdateItemMasterDto,
  UploadItemImageDto,
} from './item-master.dto';
import { ItemMasterService } from './item-master.service';

/** Multer's own cap; the configured MEDIA_MAX_IMAGE_BYTES (default 5 MB) is enforced in the service with a clear error. */
const UPLOAD_HARD_LIMIT = 20 * 1024 * 1024;

/** Product / Item Master: the "Item Master Catalog" and "Create & Edit Item" screens. */
@ApiTags('Inventory · Items')
@Controller('item-masters')
export class ItemMasterController {
  constructor(
    private readonly items: ItemMasterService,
    private readonly catalog: ItemCatalogService,
    private readonly images: ItemImageService,
  ) {}

  @Get()
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'Items, paginated (?search=, ?item_category_id=, ?item_brand_id=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: ItemMasterQueryDto) {
    return this.items.list(user.businessId, query);
  }

  // ------------------------------------------------------------------ catalog panel and form helpers

  @Get('catalog')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({
    summary: 'Item Catalog panel: cards with tracking badge, SKU, HSN, category path, price, primary barcode, image and stock',
    description: 'Search covers name, print name, alias, SKU, manufacturer barcode and lot barcode. Category filters match primary and secondary categories.',
  })
  catalogList(@CurrentUser() user: BusinessAuthUser, @Query() query: ItemCatalogQueryDto) {
    return this.catalog.list(user.businessId, query);
  }

  @Get('catalog/summary')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'Catalog header counts ("1,428 Active SKUs in Stock") and category chips with counts ("Edible Oils (184)")' })
  catalogSummary(@CurrentUser() user: BusinessAuthUser, @Query() query: ItemCatalogSummaryQueryDto) {
    return this.catalog.summary(user.businessId, query);
  }

  @Get('sku-suggestion')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: '"Auto" next to Item SKU Code: next free SKU from the category and item name, e.g. OIL-FOR-001' })
  skuSuggestion(@CurrentUser() user: BusinessAuthUser, @Query() query: SkuSuggestionQueryDto) {
    return this.items.suggestSku(user.businessId, query);
  }

  @Get('barcode-check/:code')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'EAN / UPC field: symbology, GS1 check digit and whether another item already uses the code (?exclude_item_id=)' })
  barcodeCheck(@CurrentUser() user: BusinessAuthUser, @Param('code') code: string, @Query('exclude_item_id', new ParseUUIDPipe({ optional: true })) excludeItemId?: string) {
    return this.items.checkBarcodeCode(user.businessId, code, excludeItemId);
  }

  @Get('lookup/:code')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'Resolve a scanned code: child barcode (lot), manufacturer barcode or product code' })
  lookup(@CurrentUser() user: BusinessAuthUser, @Param('code') code: string) {
    return this.items.lookup(user.businessId, code);
  }

  // ------------------------------------------------------------------ one item

  @Get(':id')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({
    summary: 'The item form: fields, display names, GST split, barcodes, ingredients, secondary categories, bundle components, images, stock by location, e-invoice readiness, audit',
  })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.items.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({
    summary: 'Save a new item (F10)',
    description:
      'SKU is generated when left out. item_tracking_type: simple | advanced (batch + expiry) | hybrid (bundle_components). item_hsn (code) is found or added in the HSN master. With e-invoicing enabled an HSN of 4+ digits is mandatory.',
  })
  @ApiErrorResponse(409, ['SKU_TAKEN', 'BARCODE_TAKEN'], { message: 'SKU OIL-SUN-001 is already used by …', details: { code: 'SKU_TAKEN', field: 'item_master_product_code' } })
  @ApiErrorResponse(400, ['HSN_REQUIRED', 'HSN_INVALID', 'BARCODE_CHECK_DIGIT', 'GST_TREATMENT_MISMATCH', 'BUNDLE_COMPONENTS_REQUIRED', 'ITEM_TREE_MISMATCH'], {
    message: 'HSN code is mandatory: e-invoicing is enabled for this business',
    details: { code: 'HSN_REQUIRED', field: 'item_hsn' },
  })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateItemMasterDto) {
    return this.items.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Save & Update (F10): edit, re-classify, change tracking type, link / unlink parent product, deactivate. Send version to detect concurrent edits.' })
  @ApiErrorResponse(409, ['VERSION_CONFLICT', 'SKU_TAKEN'], { message: 'Someone saved this item after you opened it…', details: { code: 'VERSION_CONFLICT', current_version: 4 } })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateItemMasterDto) {
    return this.items.update(user, id, dto);
  }

  @Post(':id/duplicate')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: '"Duplicate as Variant" (as_variant=true) or plain duplicate: copies master data, categories, ingredients, components and images; not barcodes, SKU or stock' })
  duplicate(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DuplicateItemDto) {
    return this.items.duplicate(user, id, dto);
  }

  @Get(':id/structure')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'Hybrid mother with variants, club master with members, or bundle with components, with stock (SRD 5.04 / 5.06)' })
  structure(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.items.structure(user.businessId, id);
  }

  @Post(':id/variants')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Advanced hybrid product: add variants (children) to a mother product (SRD 5.03)' })
  createVariants(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateVariantsDto) {
    return this.items.createVariants(user, id, dto);
  }

  @Put(':id/bundle-components')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Hybrid (bundle) item: replace its components; selling one bundle takes component_qty of each out of stock' })
  setBundleComponents(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetBundleComponentsDto) {
    return this.items.setBundleComponents(user, id, dto.components);
  }

  // ------------------------------------------------------------------ barcodes

  @Post(':id/barcodes')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Add a manufacturer / alternate barcode (GS1 check digit verified, unique in the business)' })
  addBarcode(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddItemBarcodeDto) {
    return this.items.addBarcode(user, id, dto);
  }

  @Post(':id/barcodes/generate')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Generate an in-store EAN-13 (prefix 2) for an item without a manufacturer barcode' })
  generateBarcode(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: GenerateBarcodeDto) {
    return this.items.generateBarcode(user, id, dto);
  }

  @Delete(':id/barcodes/:barcodeId')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Remove a barcode (the next one becomes primary)' })
  removeBarcode(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('barcodeId', ParseUUIDPipe) barcodeId: string) {
    return this.items.removeBarcode(user, id, barcodeId);
  }

  // ------------------------------------------------------------------ images

  @Get(':id/images')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'Pack shots of the item, primary first, with their urls' })
  listImages(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.images.list(user.businessId, id);
  }

  @Post(':id/images')
  @RequirePermission('inventorymgmt.item.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: UPLOAD_HARD_LIMIT, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary', description: 'PNG, JPG or WEBP, up to 5 MB; 1:1 recommended' },
        image_view: { type: 'string', enum: ['front', 'back', 'side', 'top', 'nutrition', 'lifestyle', 'other'] },
        is_primary: { type: 'boolean' },
      },
    },
  })
  @ApiOperation({ summary: 'Upload a pack shot (max 10 per item); the first becomes primary' })
  @ApiErrorResponse(415, ['IMAGE_TYPE_UNSUPPORTED'], { message: 'Upload a PNG, JPG or WEBP image', details: { code: 'IMAGE_TYPE_UNSUPPORTED', field: 'file' } })
  @ApiErrorResponse(413, ['IMAGE_TOO_LARGE'], { message: 'Image is larger than 5 MB', details: { code: 'IMAGE_TOO_LARGE', field: 'file' } })
  uploadImage(
    @CurrentUser() user: BusinessAuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: UploadedImageFile | undefined,
    @Body() dto: UploadItemImageDto,
  ) {
    return this.images.upload(user, id, file, dto);
  }

  @Patch(':id/images/:imageId')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Set an image as primary, change its view label (PRIMARY / BACK VIEW …) or order' })
  updateImage(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('imageId', ParseUUIDPipe) imageId: string, @Body() dto: UpdateItemImageDto) {
    return this.images.update(user, id, imageId, dto);
  }

  @Delete(':id/images/:imageId')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Remove an image (the next one becomes primary)' })
  removeImage(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('imageId', ParseUUIDPipe) imageId: string) {
    return this.images.remove(user, id, imageId);
  }
}
