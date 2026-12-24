import { OpenAPIObject } from '@nestjs/swagger';
import { Sequelize } from 'sequelize-typescript';

type Schema = Record<string, unknown>;

/** OpenAPI type of a Sequelize column type key. DECIMAL comes back from pg as a string (exact money / quantities). */
function columnSchema(type: { key?: string; options?: { type?: { key?: string } } } | undefined): Schema {
  switch (type?.key) {
    case 'UUID':
      return { type: 'string', format: 'uuid' };
    case 'INTEGER':
    case 'SMALLINT':
    case 'TINYINT':
    case 'MEDIUMINT':
      return { type: 'integer' };
    case 'BIGINT':
      return { type: 'string', description: 'bigint (as string)' };
    case 'DECIMAL':
      return { type: 'string', description: 'decimal (as string)', example: '0.00' };
    case 'FLOAT':
    case 'DOUBLE':
    case 'REAL':
      return { type: 'number' };
    case 'BOOLEAN':
      return { type: 'boolean' };
    case 'DATE':
      return { type: 'string', format: 'date-time' };
    case 'DATEONLY':
      return { type: 'string', format: 'date' };
    case 'JSON':
    case 'JSONB':
      return { type: 'object', additionalProperties: true };
    case 'ARRAY':
      return { type: 'array', items: columnSchema(type.options?.type) };
    default:
      return { type: 'string' };
  }
}

/**
 * Final touches on the generated document:
 * - Sequelize models returned by services have no @ApiProperty, so the Swagger plugin emits them as empty objects.
 *   Their properties are filled from the model attributes (minus the model's protectedAttributes, which toJSON hides).
 * - An operation that declares only error responses (e.g. @ApiErrorResponse) loses Nest's default success response;
 *   it gets it back (201 for POST, 200 otherwise), as an undecorated operation would have.
 */
export function finalizeOpenApi(document: OpenAPIObject, sequelize: Sequelize): OpenAPIObject {
  const schemas = (document.components?.schemas ?? {}) as Record<string, Schema>;

  for (const model of Object.values(sequelize.models)) {
    const target = schemas[model.name];

    if (!target || (target.properties && Object.keys(target.properties as object).length)) continue;

    const hidden = new Set<string>(((model as unknown as { protectedAttributes?: string[] }).protectedAttributes ?? []));
    const attributes = model.getAttributes() as Record<string, { type?: { key?: string }; allowNull?: boolean; comment?: string }>;
    const properties: Record<string, Schema> = {};
    const required: string[] = [];

    for (const [name, attr] of Object.entries(attributes)) {
      if (hidden.has(name)) continue;
      properties[name] = { ...columnSchema(attr.type as never), ...(attr.allowNull !== false ? { nullable: true } : {}), ...(attr.comment ? { description: attr.comment } : {}) };
      if (attr.allowNull === false) required.push(name);
    }

    schemas[model.name] = { type: 'object', description: `Row of ${model.getTableName().toString()}`, properties, ...(required.length ? { required } : {}) };
  }

  for (const item of Object.values(document.paths)) {
    for (const [method, op] of Object.entries(item) as [string, { responses?: Record<string, unknown> }][]) {
      if (!['get', 'post', 'put', 'patch', 'delete'].includes(method) || !op?.responses) continue;
      if (Object.keys(op.responses).some((code) => code.startsWith('2'))) continue;
      op.responses[method === 'post' ? '201' : '200'] = { description: 'Success' };
    }
  }

  return document;
}
