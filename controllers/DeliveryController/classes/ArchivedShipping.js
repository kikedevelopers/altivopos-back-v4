module.exports = class ArchivedShipping {
  constructor() {
    this.Validation = require('../../../classes/Validation')
    this.shipping_model = require('../../../database/models/DeliveryShipping')
  }

  async exec(payload) {
    try {
      let { company_id, shipping_id } = (payload || {})
      company_id = this.Validation.oid(company_id, 'El identificador de la empresa es requerido.')
      shipping_id = this.Validation.oid(shipping_id, 'El identificador del envío es requerido.')

      const shipping = await this.shipping_model
        .findOne({ _id: shipping_id, company: company_id })
        .select({ isArchived: 1 })
        .lean()

      if (!shipping) return null

      const updated = await this.shipping_model
        .findOneAndUpdate(
          { _id: shipping_id, company: company_id },
          { $set: { isArchived: !Boolean(shipping.isArchived) } },
          { new: true }
        )
        .select({ _id: 1, isArchived: 1 })
        .lean()

      return updated
    } catch (error) {
      throw error
    }
  }
}
