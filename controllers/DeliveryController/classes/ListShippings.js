module.exports = class ListShippings {
  constructor() {
    this.mongoose = require('mongoose')
    this.Validation = require('../../../classes/Validation')
    this.HttpError = require('../../../classes/HttpError')
    this.dayjs = require('dayjs')
    this.shipping_model = require('../../../database/models/DeliveryShipping')
    // Registrar modelos usados en populate
    this.invoice_model = require('../../../database/models/Invoices')
    this.delivery_model = require('../../../database/models/Delivery')
  }

  validate(payload) {
    const { z } = require('zod')
    const isValidObjectId = this.mongoose.isValidObjectId

    const schema = z.object({
      company_id: z.any().refine(v => isValidObjectId(v), { message: 'El identificador de la empresa es requerido.' }),
      start_date: z.string().optional(),
      end_date: z.string().optional(),
      page: z.preprocess(v => Number(v), z.number().int().min(1).default(1)).optional(),
      limit: z.preprocess(v => Number(v), z.number().int().min(1).max(100).default(20)).optional(),
      delivery_id: z.any().optional().refine(v => (v === undefined || isValidObjectId(v)), { message: 'El identificador del domiciliario es inválido.' }),
      payer_mode: z.enum(['cash', 'destination']).optional(),
    })

    const { success, data, error } = schema.safeParse(payload || {})
    if (!success) throw new this.HttpError(error.issues.map(e => e.message).join(', '), 400, 'VALIDATION_ERROR')

    // Fechas: por defecto hoy
    const startDate = data.start_date
      ? this.dayjs(data.start_date).startOf('day').toDate()
      : this.dayjs().startOf('day').toDate()
    const endDate = data.end_date
      ? this.dayjs(data.end_date).endOf('day').toDate()
      : this.dayjs().endOf('day').toDate()

    return {
      company_id: data.company_id,
      startDate,
      endDate,
      page: data.page || 1,
      limit: data.limit || 20,
      delivery_id: data.delivery_id,
      payer_mode: data.payer_mode,
    }
  }

  buildQuery({ company, startDate, endDate, delivery_id, payer_mode }) {
    const query = {
      company,
      isArchived: false,
      createdAt: {
        $gte: startDate,
        $lte: endDate,
      }
    }
    if (delivery_id) query.delivery = delivery_id
    if (payer_mode) query.payer_mode = payer_mode
    return query
  }

  async exec(payload) {
    try {
      const { company_id, startDate, endDate, page, limit, delivery_id, payer_mode } = this.validate(payload)
      const company = this.Validation.oid(company_id, 'El identificador de la empresa es requerido.')

      const query = this.buildQuery({ company, startDate, endDate, delivery_id, payer_mode })
      const skip = (page - 1) * limit

      const [rows, total, totalsAgg] = await Promise.all([
        this.shipping_model.find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .populate([{ path: 'delivery', select: { name: 1 } }])
          .populate([{
            path: 'invoice',
            select: { order_number: 1, remission_number: 1, total: 1, customer: 1 },
            populate: [{ path: 'customer', select: { name: 1 } }]
          }])
          .lean(),
        this.shipping_model.countDocuments(query),
        this.shipping_model.aggregate([
          { $match: query },
          { $group: { _id: null, total_amount: { $sum: '$amount' }, total_balance: { $sum: '$balance' } } }
        ])
      ])

      const totalAmount = totalsAgg?.[0]?.total_amount || 0
      const totalBalance = totalsAgg?.[0]?.total_balance || 0

      const shippings = (rows || []).map(row => ({
        _id: row._id,
        delivery: row.delivery ? { _id: row.delivery._id, name: row.delivery.name } : null,
        invoice: row.invoice ? {
          _id: row.invoice._id,
          order_number: row.invoice.order_number,
          remission_number: row.invoice.remission_number,
          customer: row.invoice.customer ? { _id: row.invoice.customer._id, name: row.invoice.customer.name } : null,
          total: row.invoice.total,
        } : null,
        payer_mode: row.payer_mode,
        amount: row.amount,
        balance: row.balance,
        created_by: row.created_by,
        createdAt: row.createdAt,
      }))

      return {
        data: shippings,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit) || 1,
          hasMore: skip + shippings.length < total,
        },
        totals: {
          amount: totalAmount,
          balance: totalBalance,
        }
      }
    } catch (error) { throw error }
  }
}
