import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiPaginatedResponse } from '../../common/decorators/api-paginated-response.decorator';
import { CreateLookupDto, LookupQueryDto, UpdateLookupDto } from './lookup.dto';
import { LookupModel } from './lookup.model';
import { LookupService } from './lookup.service';

@ApiTags('Lookups')
@ApiBearerAuth()
@Controller('lookups')
export class LookupController {
  constructor(private readonly lookupService: LookupService) {}

  @Post()
  @ApiOperation({ summary: 'Create a lookup' })
  create(@Body() dto: CreateLookupDto): Promise<LookupModel> {
    return this.lookupService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List lookups (paginated, filterable, sortable)' })
  @ApiPaginatedResponse(CreateLookupDto)
  findAll(@Query() query: LookupQueryDto) {
    return this.lookupService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a lookup by id' })
  @ApiNotFoundResponse()
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<LookupModel> {
    return this.lookupService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a lookup' })
  @ApiNotFoundResponse()
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLookupDto): Promise<LookupModel> {
    return this.lookupService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete a lookup' })
  @ApiNoContentResponse()
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.lookupService.remove(id);
  }
}
