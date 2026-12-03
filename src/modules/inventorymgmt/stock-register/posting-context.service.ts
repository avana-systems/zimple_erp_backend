import { BadRequestException, Injectable } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

export interface PostingLocation {
  id: string;
  location_name: string;
  state_code: string;
  legal_entity_master_id: string;
  gstin: string | null;
}

export interface PostingYear {
  id: string;
  fy_label: string;
  start_date: string;
  end_date: string;
  books_begin_date: string;
}

/**
 * Checks shared by every stock and purchase document: the location is active, and the document date
 * falls inside an open financial year of the location's legal entity, in a period that is not locked.
 */
@Injectable()
export class PostingContextService {
  constructor(private readonly sequelize: Sequelize) {}

  async location(businessId: string, locationId: string, transaction?: Transaction): Promise<PostingLocation> {
    const [row] = await this.sequelize.query<PostingLocation & { is_active: boolean }>(
      `SELECT l.id, l.location_name, l.state_code, l.legal_entity_master_id, l.is_active, g.gstin
         FROM mastercreations.location_master l
         LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
        WHERE l.business_id = $1 AND l.id = $2`,
      { bind: [businessId, locationId], type: QueryTypes.SELECT, transaction },
    );

    if (!row) throw new BadRequestException({ message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND' } });
    if (!row.is_active) throw new BadRequestException({ message: 'Location is inactive', details: { code: 'INACTIVE_REFERENCE' } });

    const { is_active: _active, ...location } = row;

    return location;
  }

  /** Financial year containing `date` for the legal entity; rejects closed years and locked periods. */
  async yearFor(businessId: string, legalEntityId: string, date: string, transaction?: Transaction): Promise<PostingYear> {
    const [year] = await this.sequelize.query<PostingYear & { status: string }>(
      `SELECT id, fy_label, start_date, end_date, books_begin_date, status FROM accounts.financial_year
        WHERE business_id = $1 AND legal_entity_master_id = $2 AND $3::date BETWEEN start_date AND end_date`,
      { bind: [businessId, legalEntityId, date], type: QueryTypes.SELECT, transaction },
    );

    if (!year) throw new BadRequestException({ message: `No financial year covers ${date}`, details: { code: 'NO_FINANCIAL_YEAR' } });
    if (year.status !== 'open') throw new BadRequestException({ message: `Financial year ${year.fy_label} is closed`, details: { code: 'FINANCIAL_YEAR_CLOSED' } });
    if (date < year.books_begin_date) {
      throw new BadRequestException({ message: `Date is before books begin (${year.books_begin_date})`, details: { code: 'BEFORE_BOOKS_BEGIN' } });
    }

    const [period] = await this.sequelize.query<{ status: string }>(
      `SELECT status FROM accounts.financial_period WHERE business_id = $1 AND financial_year_id = $2 AND $3::date BETWEEN start_date AND end_date`,
      { bind: [businessId, year.id, date], type: QueryTypes.SELECT, transaction },
    );

    if (period?.status === 'locked') throw new BadRequestException({ message: 'The period of this date is locked', details: { code: 'PERIOD_LOCKED' } });

    const { status: _status, ...rest } = year;

    return rest;
  }

  /** Financial year by id, checked against the location's legal entity. */
  async yearById(businessId: string, legalEntityId: string, yearId: string, transaction?: Transaction): Promise<PostingYear> {
    const [year] = await this.sequelize.query<PostingYear & { status: string; legal_entity_master_id: string }>(
      'SELECT id, fy_label, start_date, end_date, books_begin_date, status, legal_entity_master_id FROM accounts.financial_year WHERE business_id = $1 AND id = $2',
      { bind: [businessId, yearId], type: QueryTypes.SELECT, transaction },
    );

    if (!year || year.legal_entity_master_id !== legalEntityId) {
      throw new BadRequestException({ message: "Financial year does not belong to the location's legal entity", details: { code: 'FINANCIAL_YEAR_MISMATCH' } });
    }
    if (year.status !== 'open') throw new BadRequestException({ message: `Financial year ${year.fy_label} is closed`, details: { code: 'FINANCIAL_YEAR_CLOSED' } });

    const { status: _s, legal_entity_master_id: _l, ...rest } = year;

    return rest;
  }
}
