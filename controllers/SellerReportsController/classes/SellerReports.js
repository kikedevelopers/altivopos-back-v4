const Invoice = require('../../../database/models/Invoices')
const Users = require('../../../database/models/Users')
const Employees = require('../../../database/models/Employees')
const Validation = require('../../../classes/Validation')
const HttpError = require('../../../classes/HttpError')
const dayjs = require('dayjs')
const _ = require('lodash')
const { round } = require('lodash')

class SellerReports {
  static async sellerSalesReport(payload) {
    try {
      let { 
        company_id, 
        min_date, 
        max_date, 
        seller_id, 
        invoice_type,
        invoice_number,
        customer_ids,
        branch_id,
        business_type,
        neighborhood,
        zone,
        city
      } = (payload || {})

      company_id = Validation.oid(company_id, 'El identificador de la empresa es requerido.')
      if (seller_id) seller_id = Validation.oid(seller_id, 'El identificador del vendedor no es válido.')
      if (branch_id) branch_id = Validation.oid(branch_id, 'El identificador de la sucursal no es válido.')

      const query_invoice_type = (invoice_type !== undefined)
        ? ([ 'order', 'remission' ].includes(invoice_type) ? { invoice_type } : (() => { throw new HttpError(`invoice_type: ${invoice_type} no valido.`) })())
        : undefined

      const query_date_range = {
        createdAt: {
          $gte: dayjs(min_date, 'DD-MM-YYYY').startOf('day').toDate(),
          $lte: dayjs(max_date, 'DD-MM-YYYY').endOf('day').toDate(),
        }
      }

      // Filtro de sucursal
      const branchFilter = branch_id ? { branch: branch_id } : { branch: null }

      // Filtro por número de factura
      const invoiceNumberFilter = {}
      if (invoice_number) {
        const parsedNumber = parseInt(invoice_number, 10)
        if (!isNaN(parsedNumber)) {
          invoiceNumberFilter.$or = [
            { order_number: parsedNumber },
            { remission_number: parsedNumber },
            { quote_number: parsedNumber }
          ]
        }
      }

      const baseQuery = {
        company: company_id,
        isArchived: false,
        ...branchFilter,
        ...query_date_range,
        ...query_invoice_type,
        ...invoiceNumberFilter
      }

      // Obtener facturas con populate de customer incluyendo campos de ubicación
      let invoices = await Invoice.find(baseQuery)
        .select({ created_by: 1, customer: 1, order_number: 1, remission_number: 1, quote_number: 1, invoice_lines: 1, createdAt: 1, branch: 1 })
        .populate({ path: 'invoice_lines', select: { item_totals: 1, name: 1, invoiced_quantity: 1 } })
        .populate({ 
          path: 'customer', 
          select: { 
            name: 1, 
            _id: 1, 
            business_type: 1, 
            zone: 1, 
            city: 1,
            address: 1,
            municipality: 1
          },
          populate: [
            { path: 'business_type', select: 'name' },
            { path: 'zone', select: 'name' },
            { path: 'municipality', select: 'name' }
          ]
        })
        .lean()

      // Aplicar filtros post-query para campos de customer
      if (customer_ids) {
        const customerIdArray = customer_ids.split(',').map(id => id.trim()).filter(id => id)
        if (customerIdArray.length > 0) {
          invoices = invoices.filter(inv => 
            inv.customer && customerIdArray.includes(String(inv.customer._id))
          )
        }
      }

      if (business_type) {
        invoices = invoices.filter(inv => {
          const customerBusinessType = inv.customer?.business_type?.name || ''
          return customerBusinessType.toLowerCase().includes(business_type.toLowerCase())
        })
      }

      if (zone) {
        invoices = invoices.filter(inv => {
          const customerZone = inv.customer?.zone?.name || ''
          return customerZone.toLowerCase().includes(zone.toLowerCase())
        })
      }

      if (city) {
        invoices = invoices.filter(inv => {
          const customerCity = inv.customer?.city || ''
          return customerCity.toLowerCase().includes(city.toLowerCase())
        })
      }

      if (neighborhood) {
        invoices = invoices.filter(inv => {
          const customerNeighborhood = inv.customer?.municipality?.name || ''
          return customerNeighborhood.toLowerCase().includes(neighborhood.toLowerCase())
        })
      }

      const calcTotals = (inv) => {
        const lines = inv?.invoice_lines || []
        const total = lines.reduce((acc, l) => acc + (l?.item_totals?.total || 0), 0)
        const profit = lines.reduce((acc, l) => acc + (l?.item_totals?.profit || 0), 0)
        const margin = total > 0 ? round((profit / total) * 100, 2) : 0
        return { total, profit, margin }
      }

      const grouped = _.groupBy(invoices, (inv) => String(inv?.created_by?._id || inv?.created_by || 'UNKNOWN'))
      const ranking = Object.keys(grouped).map((key, idx) => {
        const list = grouped[key]
        const seller_name = list[0]?.created_by?.name || 'SIN VENDEDOR'
        const aggregate = list.reduce((acc, inv) => {
          const { total, profit } = calcTotals(inv)
          acc.invoices += 1
          acc.total += total
          acc.profit += profit
          return acc
        }, { invoices: 0, total: 0, profit: 0 })
        const margin = aggregate.total > 0 ? round((aggregate.profit / aggregate.total) * 100, 2) : 0
        return { _id: idx + 1, seller: { _id: key === 'UNKNOWN' ? null : key, name: seller_name }, invoices: aggregate.invoices, total: aggregate.total, profit: aggregate.profit, margin }
      }).sort((a, b) => b.total - a.total)

      let detail
      let summary

      if (seller_id) {
        const sellerQuery = {
          ...baseQuery,
          $or: [ { 'created_by._id': seller_id }, { created_by: seller_id } ],
        }
        let sellerInvoices = await Invoice.find(sellerQuery)
          .select({ created_by: 1, customer: 1, order_number: 1, remission_number: 1, quote_number: 1, invoice_lines: 1, createdAt: 1, branch: 1 })
          .populate({ path: 'invoice_lines', select: { item_totals: 1, name: 1, invoiced_quantity: 1 } })
          .populate({ 
            path: 'customer', 
            select: { 
              name: 1, 
              _id: 1, 
              business_type: 1, 
              zone: 1, 
              city: 1,
              address: 1,
              municipality: 1
            },
            populate: [
              { path: 'business_type', select: 'name' },
              { path: 'zone', select: 'name' },
              { path: 'municipality', select: 'name' }
            ]
          })
          .sort({ createdAt: -1 })
          .lean()

        // Aplicar los mismos filtros post-query para el detalle del vendedor
        if (customer_ids) {
          const customerIdArray = customer_ids.split(',').map(id => id.trim()).filter(id => id)
          if (customerIdArray.length > 0) {
            sellerInvoices = sellerInvoices.filter(inv => 
              inv.customer && customerIdArray.includes(String(inv.customer._id))
            )
          }
        }

        if (business_type) {
          sellerInvoices = sellerInvoices.filter(inv => {
            const customerBusinessType = inv.customer?.business_type?.name || ''
            return customerBusinessType.toLowerCase().includes(business_type.toLowerCase())
          })
        }

        if (zone) {
          sellerInvoices = sellerInvoices.filter(inv => {
            const customerZone = inv.customer?.zone?.name || ''
            return customerZone.toLowerCase().includes(zone.toLowerCase())
          })
        }

        if (city) {
          sellerInvoices = sellerInvoices.filter(inv => {
            const customerCity = inv.customer?.city || ''
            return customerCity.toLowerCase().includes(city.toLowerCase())
          })
        }

        if (neighborhood) {
          sellerInvoices = sellerInvoices.filter(inv => {
            const customerNeighborhood = inv.customer?.municipality?.name || ''
            return customerNeighborhood.toLowerCase().includes(neighborhood.toLowerCase())
          })
        }

        detail = sellerInvoices.map((inv) => {
          const { total, profit, margin } = calcTotals(inv)
          return {
            _id: inv._id,
            invoice_number: inv.order_number || inv.remission_number || inv.quote_number,
            created_at: inv.createdAt,
            customer: inv.customer ? inv.customer : { name: 'CONSUMIDOR FINAL' },
            total,
            profit,
            margin,
            invoice_lines: (inv.invoice_lines || []).map((l) => ({ name: l?.name, quantity: l?.invoiced_quantity, ...l?.item_totals }))
          }
        })

        const aggregate = detail.reduce((acc, inv) => {
          acc.invoices += 1
          acc.total += inv.total
          acc.profit += inv.profit
          return acc
        }, { invoices: 0, total: 0, profit: 0 })
        const margin = aggregate.total > 0 ? round((aggregate.profit / aggregate.total) * 100, 2) : 0
        summary = { ...aggregate, margin }
      } else {
        const aggregate = invoices.reduce((acc, inv) => {
          const { total, profit } = calcTotals(inv)
          acc.invoices += 1
          acc.total += total
          acc.profit += profit
          return acc
        }, { invoices: 0, total: 0, profit: 0 })
        const margin = aggregate.total > 0 ? round((aggregate.profit / aggregate.total) * 100, 2) : 0
        summary = { ...aggregate, margin }
      }

      return { summary, ranking, detail }
    } catch (error) {
      throw error
    }
  }

  static async listCompanySellers(payload) {
    try {
      let { company_id } = (payload || {})
      company_id = Validation.oid(company_id, 'El identificador de la empresa es requerido.')

      const users = await Users.find({ company: company_id })
        .select({ name: 1, last_name: 1 })
        .lean()

      const employees = await Employees.find({ company: company_id, isArchived: false })
        .select({ name: 1, last_name: 1 })
        .lean()

      const mapFullName = (p) => `${p.name}${p.last_name ? ' ' + p.last_name : ''}`.trim()

      const list = [
        ...users.map(u => ({ _id: String(u._id), name: mapFullName(u), type: 'user' })),
        ...employees.map(e => ({ _id: String(e._id), name: mapFullName(e), type: 'employee' })),
      ]

      // ordenar por nombre
      return list.sort((a, b) => a.name.localeCompare(b.name))
    } catch (error) {
      throw error
    }
  }
}

module.exports = SellerReports
