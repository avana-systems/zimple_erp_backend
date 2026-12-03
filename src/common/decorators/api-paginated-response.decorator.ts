import { Type, applyDecorators } from '@nestjs/common';
import { ApiExtraModels, ApiOkResponse, getSchemaPath } from '@nestjs/swagger';
import { PaginationResponse } from '../dto/pagination-response.dto';

/** Swagger helper: documents `{ success, data: PaginationResponse<Model> }`. */
export const ApiPaginatedResponse = <TModel extends Type<unknown>>(model: TModel) =>
  applyDecorators(
    ApiExtraModels(PaginationResponse, model),
    ApiOkResponse({
      schema: {
        properties: {
          success: { type: 'boolean', example: true },
          data: {
            allOf: [
              { $ref: getSchemaPath(PaginationResponse) },
              { properties: { data: { type: 'array', items: { $ref: getSchemaPath(model) } } } },
            ],
          },
        },
      },
    }),
  );
