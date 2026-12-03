import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, WhereOptions } from 'sequelize';
import { PaginationResponse } from '../../common/dto/pagination-response.dto';
import { buildFindOptions } from '../../common/utils/pagination.util';
import { CreateLookupDto, LookupQueryDto, UpdateLookupDto } from './lookup.dto';
import { ILookup } from './lookup.interface';
import { LookupModel } from './lookup.model';

const SORTABLE_COLUMNS = ['name', 'identifier', 'created_at', 'updated_at'];

@Injectable()
export class LookupService {
  constructor(@InjectModel(LookupModel) private readonly lookupModel: typeof LookupModel) {}

  create(dto: CreateLookupDto): Promise<LookupModel> {
    return this.lookupModel.create(dto);
  }

  async findAll(query: LookupQueryDto): Promise<PaginationResponse<LookupModel>> {
    const where: WhereOptions<ILookup> = {};

    if (query.search) {
      Object.assign(where, {
        [Op.or]: [{ name: { [Op.iLike]: `%${query.search}%` } }, { identifier: { [Op.iLike]: `%${query.search}%` } }],
      });
    }

    if (query.is_active !== undefined) {
      Object.assign(where, { is_active: query.is_active });
    }

    const { rows, count } = await this.lookupModel.findAndCountAll(buildFindOptions(query, where, SORTABLE_COLUMNS));

    return PaginationResponse.of(rows, count, query.page, query.pageSize);
  }

  async findOne(id: string): Promise<LookupModel> {
    const lookup = await this.lookupModel.findByPk(id);

    if (!lookup) {
      throw new NotFoundException(`Lookup ${id} not found`);
    }

    return lookup;
  }

  async update(id: string, dto: UpdateLookupDto): Promise<LookupModel> {
    const lookup = await this.findOne(id);

    return lookup.update(dto);
  }

  async remove(id: string): Promise<void> {
    const lookup = await this.findOne(id);

    await lookup.destroy(); // soft delete (paranoid)
  }
}
