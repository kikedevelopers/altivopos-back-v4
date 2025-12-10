module.exports = class GetShipping {
  constructor(){
    this.Validation = require('../../../classes/Validation')
    this.shipping_model = require('../../../database/models/DeliveryShipping')
  }

  async byInvoice(payload){
    try {
      let { company_id, invoice_id } = (payload || {})
      company_id = this.Validation.oid(company_id, 'El identificador de la empresa es requerido.')
      invoice_id = this.Validation.oid(invoice_id, 'El identificador de la factura es requerido.')
      const row = await this.shipping_model.findOne({ company: company_id, invoice: invoice_id, isArchived: false })
        .populate([{ path: 'delivery', select: { name: 1 } }])
        .lean()
      return row
    } catch (error) { throw error }
  }

  // Alias para compatibilidad con DeliveryController.ShippingByInvoice
  async exec(payload) {
    return this.byInvoice(payload)
  }
}
