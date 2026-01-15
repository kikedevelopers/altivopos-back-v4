const ValidateInvoice = require('../../../classes/ValidateInvoice')

module.exports = class QuoteValidate {
    constructor(){}

    static schema(config){
        const { omit, pick, extend } = (config || {})
        const { z } = require('zod')
        const isValidObjectId = require('mongoose').isValidObjectId
        const Invoice = new ValidateInvoice()

        let schema = Invoice.schema({
            extend: {
                company_id: z.any().refine((value) => (isValidObjectId(value) === true), { message: "El identificador del negocio es requerido." }),
                branch: z.any()
                    .refine((value) => (value === null) || (value === undefined) || (isValidObjectId(value) === true), { message: "El identificador de la sucursal no es valido." })
                    .optional()
                    .default(null),
                quote_number: z.number({ message: "El numero consecutivo de la cotización es requerido." }).refine((value) => (value >= 1), { message: "El numero consecutivo de la cotización debe ser mayor a 0" } ),
                quote_id: z.any().refine((value) => (value === null) || (value === undefined) || (isValidObjectId(value) === true), { message: "El identificador de la cotización no es valido." })
                    .optional()
                    .default(null),
                user: z.object({
                    _id: z.any().refine((value) => (isValidObjectId(value) === true), { message: "El identificador del usuario es requerido." }),
                    full_name: z.string({ message: "El nombre del usuario no tiene un formato valido." }).trim().min(1, { message: "El nombre del usuario debe tener al menos un carácter." }),
                }, { message: "Los metadatos del usuario no tienen un formato valido." }),
            }
        })

        if( (Boolean(omit) === true) ) schema = schema.omit(omit)
        if( (Boolean(pick) === true) ) schema = schema.pick(pick)
        if( (Boolean(extend) === true) ) schema = schema.extend(extend)

        schema = schema
            .transform((value) => {
                value.company = value['company_id'];
                delete value.company_id

                value.created_by = {
                    _id: value.user['_id'],
                    name: value.user['full_name'],
                };
                delete value.user

                value.invoice_type = "quote"

                const subtotal = value.subtotal || 0;
                const discount = value.discount || 0;

                const lineDiscounts = (value.invoice_lines || []).reduce((acc, line) => {
                    return acc + (line.discount_totals?.amount || 0);
                }, 0);

                value.total = subtotal - discount - lineDiscounts;
                value.balance = value.total
                return value
            })
            .refine(async ({ company, quote_number, quote_id }) => {
                const Invoices = require('../../../../../database/models/Invoices')
                const exist = await Invoices
                    .findOne({ company, invoice_type: 'quote', quote_number })
                    .select({ _id: 1 })
                    .lean()
                if (!exist?._id) return true
                if (!quote_id) return false
                return String(exist._id) === String(quote_id)
            }, { message: "El numero de cotización asignado ya existe.", path: "quote_number" })

        return schema
    }

    static async exec(payload, config){
        try {
            const HttpError = require('../../../../../classes/HttpError')
            const result = await QuoteValidate.schema(config).safeParseAsync(payload)
            const { success, error, data } = result
            if( success === false ) throw new HttpError( error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }
}
