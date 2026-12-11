import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { NotificationService } from '../../notification/notification.service';
import { CustomerNotificationQueryDto } from './customer-notification.dto';
import {
  CustomerNotificationOutcome,
  CustomerNotificationRequest,
  ICustomerNotificationLog,
  MAX_NOTIFICATION_ATTEMPTS,
} from './customer-notification.interface';
import { CustomerNotificationLogModel } from './customer-notification.model';

/** A 'pending' row older than this is treated as a crashed send and may be claimed again. */
const STALE_PENDING_MINUTES = 30;

/** Sends WhatsApp messages to customers through the configured gateway and records each one. */
@Injectable()
export class CustomerNotificationService {
  private readonly logger = new Logger(CustomerNotificationService.name);

  constructor(
    @InjectModel(CustomerNotificationLogModel) private readonly logs: typeof CustomerNotificationLogModel,
    private readonly notifications: NotificationService,
    private readonly sequelize: Sequelize,
  ) {}

  /**
   * Claims the (customer, type, period_key) slot, sends, and records the result. Never throws for a failed send:
   * the outcome says 'failed' and the row is retried by a later run (up to MAX_NOTIFICATION_ATTEMPTS).
   * 'skipped' means the message was already sent for that period.
   */
  async send(req: CustomerNotificationRequest): Promise<CustomerNotificationOutcome> {
    const [claimed] = await this.sequelize.query<{ id: string }>(
      `INSERT INTO customermgmt.customer_notification_log AS l
         (business_id, customer_master_id, notification_type, period_key, destination, message, status, attempts, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending', 1, $7, $7)
       ON CONFLICT (business_id, customer_master_id, notification_type, period_key) DO UPDATE
         SET status = 'pending', attempts = l.attempts + 1, destination = EXCLUDED.destination, message = EXCLUDED.message,
             error = NULL, updated_by = EXCLUDED.updated_by, updated_at = now()
         WHERE l.attempts < $8
           AND (l.status = 'failed' OR (l.status = 'pending' AND l.updated_at < now() - make_interval(mins => $9)))
       RETURNING id`,
      {
        bind: [req.businessId, req.customerId, req.type, req.periodKey, req.to, req.text, req.actorId ?? null, MAX_NOTIFICATION_ATTEMPTS, STALE_PENDING_MINUTES],
        type: QueryTypes.SELECT,
      },
    );

    if (!claimed) return { status: 'skipped', log_id: null, provider: null, provider_message_id: null, error: null };

    const where = { business_id: req.businessId, id: claimed.id };

    try {
      const result = await this.notifications.whatsApp({ to: req.to, text: req.text, template: req.template });
      const status = result.status === 'submitted' ? 'sent' : 'dry_run';

      await this.logs.update({ status, provider: result.provider, provider_message_id: result.message_id, sent_at: new Date() }, { where });

      return { status, log_id: claimed.id, provider: result.provider, provider_message_id: result.message_id, error: null };
    } catch (err) {
      const error = (err instanceof Error ? err.message : String(err)).slice(0, 1000);

      this.logger.warn(`WhatsApp ${req.type} to customer ${req.customerId} failed: ${error}`);
      await this.logs.update({ status: 'failed', provider: this.notifications.whatsAppProvider, error }, { where });

      return { status: 'failed', log_id: claimed.id, provider: this.notifications.whatsAppProvider, provider_message_id: null, error };
    }
  }

  /** Message log, newest first. */
  async list(businessId: string, q: CustomerNotificationQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 50;
    const where: WhereOptions<ICustomerNotificationLog> = {
      business_id: businessId,
      ...(q.customer_master_id && { customer_master_id: q.customer_master_id }),
      ...(q.notification_type && { notification_type: q.notification_type }),
      ...(q.status && { status: q.status }),
    };
    const { rows, count } = await this.logs.findAndCountAll({ where, order: [['created_at', 'DESC']], limit, offset: (page - 1) * limit });

    return { data: rows, total: count, page, limit };
  }
}
