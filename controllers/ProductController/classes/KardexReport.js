module.exports = class KardexReport {
  constructor(){
    this.isValidObjectId = require('mongoose').isValidObjectId
    this.HttpError = require('../../../classes/HttpError')
    this.InvoiceLine = require('../../../database/models/InvoiceLines')
    this.PurchaseLine = require('../../../database/models/PurchaseLine')
    this.Invoice = require('../../../database/models/Invoices')
    this.Purchase = require('../../../database/models/Purchases')
  }

  async exec({ company_id, product_id, date_from, date_to }){
    if (!this.isValidObjectId(company_id)) throw new this.HttpError('El identificador del negocio no es válido.', 400, 'INVALID_ID')
    if (!this.isValidObjectId(product_id)) throw new this.HttpError('El identificador del producto no es válido.', 400, 'INVALID_ID')

    const dateFilter = {}
    if (date_from) {
      const from = new Date(date_from)
      if (!isNaN(from.getTime())) dateFilter.$gte = from
    }
    if (date_to) {
      const to = new Date(date_to)
      if (!isNaN(to.getTime())) dateFilter.$lte = to
    }

    const createdAtFilter = Object.keys(dateFilter).length ? { createdAt: dateFilter } : {}

    // Ventas (salidas)
    const salesLines = await this.InvoiceLine.find({
      company: company_id,
      item_id: product_id,
      ...createdAtFilter,
    })
    .select({ invoiced_quantity: 1, invoice_id: 1, createdAt: 1, cost: 1, total: 1, profit: 1 })
    .lean()

    // Mapear invoice_id -> invoice info mínima
    const salesInvoiceIds = [...new Set(salesLines.map(l => String(l.invoice_id)))]
    const salesInvoicesMap = await this.#mapInvoices(salesInvoiceIds)

    const salesMovements = salesLines.map(line => {
      const inv = salesInvoicesMap.get(String(line.invoice_id)) || {}
      return {
        type: 'out',
        source: 'sale',
        quantity: line.invoiced_quantity,
        date: inv.createdAt || line.createdAt,
        invoice_type: inv.invoice_type || null,
        document_number: inv.invoice_type === 'remission' ? inv.remission_number : inv.order_number,
        document_id: line.invoice_id,
        // Datos unitarios de precio/costo
        cost: line.cost ?? null,
        sale_price: line.total ?? null,
        profit: line.profit ?? null,
      }
    })

    // Compras (ingresos)
    const purchaseLines = await this.PurchaseLine.find({
      company: company_id,
      item_id: product_id,
      ...createdAtFilter,
    })
    .select({ invoiced_quantity: 1, invoice_id: 1, createdAt: 1, subtotal: 1, total: 1 })
    .lean()

    const purchaseIds = [...new Set(purchaseLines.map(l => String(l.invoice_id)))]
    const purchaseMap = await this.#mapPurchases(purchaseIds)

    const purchaseMovements = purchaseLines.map(line => {
      const pur = purchaseMap.get(String(line.invoice_id)) || {}
      // Usar billing_date si existe, sino createdAt de la línea
      const date = pur.billing_date || pur.date_received || line.createdAt
      return {
        type: 'in',
        source: 'purchase',
        quantity: line.invoiced_quantity,
        date,
        invoice_number: pur.invoice_number || null,
        document_id: line.invoice_id,
        // Para compras tomamos como costo el precio unitario total (incluido IVA si aplica)
        cost: (typeof line.total === 'number') ? line.total : (line.subtotal ?? null),
        sale_price: null,
        profit: null,
      }
    })

    const movements = [...salesMovements, ...purchaseMovements]
      .sort((a, b) => new Date(a.date) - new Date(b.date))

    return movements
  }

  async #mapInvoices(ids){
    const map = new Map()
    if (!ids || ids.length === 0) return map
    const invoices = await this.Invoice.find({ _id: { $in: ids } })
      .select({ createdAt: 1, invoice_type: 1, order_number: 1, remission_number: 1 })
      .lean()
    invoices.forEach(inv => map.set(String(inv._id), inv))
    return map
  }

  async #mapPurchases(ids){
    const map = new Map()
    if (!ids || ids.length === 0) return map
    const purchases = await this.Purchase.find({ _id: { $in: ids } })
      .select({ billing_date: 1, date_received: 1, invoice_number: 1 })
      .lean()
    purchases.forEach(p => map.set(String(p._id), p))
    return map
  }
}
