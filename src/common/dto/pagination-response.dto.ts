import { ApiHideProperty, ApiProperty } from '@nestjs/swagger';

export class PaginationResponse<T> {
  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;

  @ApiProperty()
  totalPages!: number;

  // Generic: documented per endpoint via @ApiPaginatedResponse(Model); hidden from the Swagger plugin.
  @ApiHideProperty()
  data!: T[];

  static of<T>(data: T[], total: number, page: number, pageSize: number): PaginationResponse<T> {
    return Object.assign(new PaginationResponse<T>(), {
      data,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    });
  }
}
