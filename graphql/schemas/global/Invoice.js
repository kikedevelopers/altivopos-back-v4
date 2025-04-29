const CreatedByDef = require('./CreatedBy');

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

const InvoiceDef = `
    scalar Date

    ${CreatedByDef}

    ${InvoiceTypeDef}

    ${MethodPaymentDef}

    ${CreditInfoDef}

    ${ElectronicDocumentDef}

    type Invoice {
        _id: ObjectId!
        customer: ObjectId
        method_payment: MethodPayment!
        invoice_type: InvoiceType!
        order_number: Int!
        remission_number: Int
        subtotal: Float!
        discount: Float!
        total: Float!
        balance: Float!
        table: ObjectId
        company: ObjectId!
        invoice_lines: [ObjectId]
        invoice_payments: [ObjectId]
        created_by: CreatedBy
        electronic_document: ElectronicDocument
        credit_info: CreditInfo
        isArchived: Boolean!
    }
`

module.exports = InvoiceDef