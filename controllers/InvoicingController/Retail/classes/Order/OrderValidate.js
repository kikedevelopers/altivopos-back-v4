const ValidateInvoice = require('../../../classes/ValidateInvoice')
const InvoiceLines = require('../../../../../database/models/InvoiceLines')

module.exports = class OrderValidate {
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
                order_number: z.number({ message: "El numero consecutivo del pedido es requerido." }).refine((value) => (value >= 1), { message: "El numero consecutivo del pedido debe ser mayor a 0" } ),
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

                value.invoice_type = "order" // asignar el tipo de factura como pedido por defecto.
                
                // Calcular el total basado en subtotal, descuento de factura y descuentos por línea
                const subtotal = value.subtotal || 0;
                const discount = value.discount || 0;
                
                // Calcular descuentos por línea de producto
                const lineDiscounts = (value.invoice_lines || []).reduce((acc, line) => {
                    return acc + (line.discount_totals?.amount || 0);
                }, 0);
                
                // Total = Subtotal - Descuento de factura - Descuentos por línea
                value.total = subtotal - discount - lineDiscounts;
                
                value.balance = value.total
                return value
            })
            .refine(async ({ company, order_number }) => {
                const exist = await InvoiceLines.countDocuments({ company, order_number }).lean()
                return (exist <= 0)
            }, { message: "El numero de pedido asignado ya existe.", path: "order_number" })

        return schema
    }

    static async exec(payload, config){
        try {
            const HttpError = require('../../../../../classes/HttpError')
            const result = await OrderValidate.schema(config).safeParseAsync(payload)
            const { success, error, data } = result
            if( success === false ) throw new HttpError( error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }
}