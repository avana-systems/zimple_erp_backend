import { ApiHideProperty, ApiProperty } from '@nestjs/swagger';

export class SuccessResponse {
  @ApiProperty()
  message!: string;
}

export class DataAndCountResponse<T> {
  @ApiProperty()
  total!: number;

  // Generic: documented per endpoint via @ApiPaginatedResponse(Model); hidden from the Swagger plugin.
  @ApiHideProperty()
  data!: T[];
}
