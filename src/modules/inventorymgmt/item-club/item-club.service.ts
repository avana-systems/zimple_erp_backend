import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { D, qty } from '../../../common/utils/money.util';
import { ItemMasterService } from '../item-master/item-master.service';
import { SetClubMembersDto } from './item-club.dto';
import { ItemClubMemberModel } from './item-club.model';

/**
 * Master–slave product clubs (SRD 5.05-5.07): existing products (e.g. the same product from several suppliers or
 * barcodes) are clubbed under a master item; stock and sales roll up to the master in master units.
 */
@Injectable()
export class ItemClubService {
  constructor(
    @InjectModel(ItemClubMemberModel) private readonly members: typeof ItemClubMemberModel,
    private readonly items: ItemMasterService,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string) {
    return this.sequelize.query(
      `SELECT im.id AS club_master_item_id, im.item_name, count(cm.id)::int AS members,
              COALESCE(sum((SELECT COALESCE(sum(r.item_qty), 0) FROM inventorymgmt.stock_register r WHERE r.business_id = cm.business_id AND r.item_master_id = cm.member_item_id) * cm.conversion_qty), 0) AS on_hand_in_master_units
         FROM inventorymgmt.item_master im JOIN inventorymgmt.item_club_member cm ON cm.business_id = im.business_id AND cm.club_master_item_id = im.id
        WHERE im.business_id = $1 GROUP BY im.id, im.item_name ORDER BY im.item_name`,
      { bind: [businessId], type: QueryTypes.SELECT },
    );
  }

  get(businessId: string, masterId: string) {
    return this.items.structure(businessId, masterId);
  }

  /** Adds (or updates the conversion of) members; the master becomes a club master. */
  async setMembers(auth: BusinessAuthUser, masterId: string, dto: SetClubMembersDto) {
    await this.sequelize.transaction(async (transaction) => {
      const master = await this.items.get(auth.businessId, masterId, transaction);

      if (['hybrid_mother', 'hybrid_child', 'bundle'].includes(master.item_structure)) {
        throw new BadRequestException({ message: 'A hybrid or bundle product cannot be a club master', details: { code: 'ITEM_STRUCTURE_INVALID' } });
      }

      for (const [i, m] of dto.members.entries()) {
        if (m.item_master_id === masterId) throw new BadRequestException({ message: 'The master cannot be its own member', details: { code: 'ITEM_STRUCTURE_INVALID' } });

        const member = await this.items.get(auth.businessId, m.item_master_id, transaction);

        if (member.item_structure === 'club_master' || member.item_structure === 'hybrid_mother' || member.item_structure === 'bundle') {
          throw new BadRequestException({ message: `${member.item_name} is a ${member.item_structure} and cannot be clubbed`, details: { code: 'ITEM_STRUCTURE_INVALID' } });
        }

        const conversion = m.conversion_qty ?? '1';

        if (D(conversion).lte(0)) throw new BadRequestException({ message: 'conversion_qty must be positive', details: { code: 'INVALID_QTY' } });

        const existing = await this.members.findOne({ where: { business_id: auth.businessId, member_item_id: m.item_master_id }, transaction });

        if (existing && existing.club_master_item_id !== masterId) {
          throw new ConflictException({ message: `${member.item_name} already belongs to another club`, details: { code: 'ALREADY_CLUBBED', club_master_item_id: existing.club_master_item_id } });
        }
        if (existing) await existing.update({ conversion_qty: qty(conversion), sort_order: i }, { transaction });
        else {
          await this.members.create(
            { business_id: auth.businessId, club_master_item_id: masterId, member_item_id: m.item_master_id, conversion_qty: qty(conversion), sort_order: i, created_by: auth.actorId },
            { transaction },
          );
        }
      }

      if (master.item_structure !== 'club_master') await master.update({ item_structure: 'club_master', updated_by: auth.actorId }, { transaction });
    });

    return this.get(auth.businessId, masterId);
  }

  async removeMember(auth: BusinessAuthUser, masterId: string, memberId: string) {
    const deleted = await this.members.destroy({ where: { business_id: auth.businessId, club_master_item_id: masterId, member_item_id: memberId } });

    if (!deleted) throw new NotFoundException({ message: 'Member not found in this club', details: { code: 'CLUB_MEMBER_NOT_FOUND' } });

    const left = await this.members.count({ where: { business_id: auth.businessId, club_master_item_id: masterId } });

    if (!left) await this.sequelize.query(`UPDATE inventorymgmt.item_master SET item_structure = 'simple', updated_at = now() WHERE business_id = $1 AND id = $2`, { bind: [auth.businessId, masterId] });

    return this.get(auth.businessId, masterId);
  }
}
