const CreatedByDef = require('./CreatedBy');

const InvoiceLineDef = `
    type InvoiceLine {
        _id: ObjectId
        item_id: ObjectId!
        name: String!
        cost: Float!
        total: Float!
        subtotal: Float!
        profit: Float!
        margin: Float!
        invoiced_quantity: Int!
        observation: String
        item_totals: ItemTotals
        discount_totals: DiscountTotals
        pos_config: POSConfig
    }

    type ItemTotals {
        cost: Float!
        subtotal: Float!
        total: Float!
        profit: Float!
        margin: Float!
        discount: Float!
    }

    type DiscountTotals {
        base: Float
        amount: Float
        percentage: Float
        total_discount: Float
    }

    type POSConfig {
        price_mode: String!
        price_position: Int!
    }
`

const InvoiceTypeDef = `
    enum InvoiceType {
        order
        remission
    }
`

const MethodPaymentDef = `
    enum MethodPayment {
        cash
        credit
    }
`

const CreditInfoDef = `
    type CreditInfo {
        is_credit: Boolean!
        expiration_date: String
        created_by: CreatedBy
    }
`

const ElectronicDocumentDef = `
    type ElectronicDocument {
        fac_code: String
        cufe: String
        verification_url: String
        created_by: CreatedBy
    }
`

const CompanyDef = `
    type Company {
        _id: ObjectId!
        name: String!
    }
`

const CustomerDef = `
    type Customer {
        _id: ObjectId
        name: String!
        identification_number: String
    }
`

const InvoiceDef = `
    scalar Date

    ${CreatedByDef}

    ${InvoiceTypeDef}

    ${MethodPaymentDef}

    ${CreditInfoDef}

    ${ElectronicDocumentDef}

    ${InvoiceLineDef}

    ${CompanyDef}

    ${CustomerDef}

    type Invoice {
        _id: ObjectId!
        customer: Customer
        company: Company
        method_payment: MethodPayment
        invoice_type: InvoiceType!
        order_number: Int!
        remission_number: Int
        subtotal: Float!
        discount: Float!
        total: Float!
        balance: Float!
        table: ObjectId
        invoice_lines: [InvoiceLine]
        invoice_payments: [ObjectId]
        created_by: CreatedBy
        electronic_document: ElectronicDocument
        credit_info: CreditInfo
        isArchived: Boolean!
    }
`

module.exports = InvoiceDef