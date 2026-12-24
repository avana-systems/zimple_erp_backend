/**
 * Fulfilment of sales order lines: how much of each line has been billed and how much has left the store.
 *
 * Routes the goods can take out of an order (only posted documents count; a cancelled bill / challan gives the
 * quantity back to the order):
 *  - bill made from the order               → billed and delivered
 *  - bill made from a proforma of the order → billed and delivered
 *  - delivery challan made from the order   → delivered; billed once the challan is billed
 *
 * A bill can take part of an order; the order stays open for the balance (see SalesRegisterService). Each route
 * links lines by source_line_id, so quantities are matched per order line.
 */

/**
 * One row per order line: order_id, order_line_id, item_master_id, item_qty, item_row_total, billed_qty,
 * delivered_qty (both capped at item_qty). `$1` must bind the business id; `orderWhere` filters `o`
 * (sales_order_register) and may use the caller's other bind parameters.
 */
export const orderLineFulfilmentSql = (orderWhere: string) => `
  SELECT o.id AS order_id, ol.id AS order_line_id, ol.line_no, ol.item_master_id, COALESCE(ol.item_qty, 0) AS item_qty, ol.item_row_total,
         LEAST(COALESCE(ol.item_qty, 0), COALESCE(bd.qty, 0) + COALESCE(bp.qty, 0) + COALESCE(bc.qty, 0)) AS billed_qty,
         LEAST(COALESCE(ol.item_qty, 0), COALESCE(bd.qty, 0) + COALESCE(bp.qty, 0) + COALESCE(dc.qty, 0)) AS delivered_qty
    FROM salesmgmt.sales_order_register o
    JOIN salesmgmt.sales_order_register_details ol ON ol.business_id = o.business_id AND ol.sales_order_register_id = o.id
    LEFT JOIN LATERAL (
      SELECT sum(d.item_qty) AS qty
        FROM salesmgmt.sales_register s
        JOIN salesmgmt.sales_register_details d ON d.business_id = s.business_id AND d.sales_register_id = s.id AND d.source_line_id = ol.id
       WHERE s.business_id = o.business_id AND s.source_doc_type = 'sales_order' AND s.source_doc_id = o.id AND s.status = 'posted'
    ) bd ON true
    LEFT JOIN LATERAL (
      SELECT sum(d.item_qty) AS qty
        FROM salesmgmt.sales_proforma_register p
        JOIN salesmgmt.sales_proforma_register_details pd ON pd.business_id = p.business_id AND pd.sales_proforma_register_id = p.id AND pd.source_line_id = ol.id
        JOIN salesmgmt.sales_register s ON s.business_id = p.business_id AND s.source_doc_type = 'sales_proforma' AND s.source_doc_id = p.id AND s.status = 'posted'
        JOIN salesmgmt.sales_register_details d ON d.business_id = s.business_id AND d.sales_register_id = s.id AND d.source_line_id = pd.id
       WHERE p.business_id = o.business_id AND p.source_doc_type = 'sales_order' AND p.source_doc_id = o.id AND p.status = 'posted'
    ) bp ON true
    LEFT JOIN LATERAL (
      SELECT sum(cd.item_qty) AS qty
        FROM salesmgmt.sales_delivery_challan_register c
        JOIN salesmgmt.sales_delivery_challan_register_details cd ON cd.business_id = c.business_id AND cd.sales_delivery_challan_register_id = c.id AND cd.source_line_id = ol.id
       WHERE c.business_id = o.business_id AND c.source_doc_type = 'sales_order' AND c.source_doc_id = o.id AND c.status = 'posted'
    ) dc ON true
    LEFT JOIN LATERAL (
      SELECT sum(d.item_qty) AS qty
        FROM salesmgmt.sales_delivery_challan_register c
        JOIN salesmgmt.sales_delivery_challan_register_details cd ON cd.business_id = c.business_id AND cd.sales_delivery_challan_register_id = c.id AND cd.source_line_id = ol.id
        JOIN salesmgmt.sales_register s ON s.business_id = c.business_id AND s.source_doc_type = 'sales_delivery_challan' AND s.source_doc_id = c.id AND s.status = 'posted'
        JOIN salesmgmt.sales_register_details d ON d.business_id = s.business_id AND d.sales_register_id = s.id AND d.source_line_id = cd.id
       WHERE c.business_id = o.business_id AND c.source_doc_type = 'sales_order' AND c.source_doc_id = o.id AND c.status = 'posted'
    ) bc ON true
   WHERE o.business_id = $1 AND ${orderWhere}`;
