module.exports = class ValidateInvoice {
    constructor({ type_document_id=1 }){
        this.type_document_id = type_document_id
        this.HttpError = require('../../../../classes/HttpError');
    }

    schema(){
        const { z } = require('zod')
        const ValidateInvoice = require('../ValidateInvoice')
        let schema = new ValidateInvoice().baseSchema({
            pick: { invoice_lines: true, invoice_totals: true },
            extend: {
                invoice_type: z.string({ message: "El tipo de factura es requerido." }).trim().refine((val) => val === "remission", { message: "La factura debe ser de tipo 'remisión'." }),
                remission_number: z.number({ message: "El numero de remisión es requerido." }).gt(0, { message: "El numero de remisión es requerido." }),
            }
        })

        schema = schema
            .transform((data) => this.transformData(data))

        return schema
    }

    exec(payload){
        try {
            const { success, data, error } = this.schema().safeParse(payload)
            if( success === false ) throw new this.HttpError(error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }

    transformData(data){
        let { customer=null, invoice_lines=[] } = (data || {})
        const dayjs = require('dayjs')
        const crypto = require('crypto')

        if( (Boolean(customer) === false) ) customer = { identification_number: 222222222222, name: "CONSUMIDOR FINAL", merchant_registration: "0000000-00" }

        const template_invoice_lines = invoice_lines.map((line) => ({
            unit_measure_id: 70,
            invoiced_quantity: String(line.invoiced_quantity),
            line_extension_amount: String(line.item_totals.sale_price),
            free_of_charge_indicator: false,
            description: line.name,
            code: crypto.createHash('md5').update(line.name).digest("hex").toLocaleUpperCase(),
            type_item_identification_id: 4,
            price_amount: String(line.sale_price),
            base_quantity: String(line.invoiced_quantity)
        }))

        const template = {
            type_document_id: this.type_document_id,
            date: dayjs().format("YYYY-MM-DD"),
            time: dayjs().format("hh:mm:ss"),
            sendmail: false,
            customer,
            payment_form: {
                payment_form_id: 1,
                payment_method_id: 10,
                payment_due_date: dayjs().format("YYYY-MM-DD"),
                duration_measure: "0"
            },
            legal_monetary_totals: {
                line_extension_amount: String(template_invoice_lines.reduce((acc, line) => (acc+Number((line?.line_extension_amount??0))), 0)),
                tax_exclusive_amount: "0",
                tax_inclusive_amount: String(template_invoice_lines.reduce((acc, line) => (acc+Number((line?.line_extension_amount??0))), 0)),
                payable_amount: String(template_invoice_lines.reduce((acc, line) => (acc+Number((line?.line_extension_amount??0))), 0)),
            },
            invoice_lines: template_invoice_lines
        }

        return template
    }
}