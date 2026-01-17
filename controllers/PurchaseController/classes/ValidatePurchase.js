const { round } = require('lodash')

module.exports = class ValidatePurchase {
    constructor() { }

    static schema(config) {
        const InjectSchema = require('../../../classes/Schema')
        const { z } = require('zod')
        const { ObjectId } = require('mongoose').Types

        const { omit = [] } = (config || {})

        // Función auxiliar para manejar ObjectId
        const objectIdSchema = z.union([
            z.string().refine(val => ObjectId.isValid(val), { message: "ID inválido." }),
            z.instanceof(ObjectId),
            z.object({ _id: z.any(), toString: z.function() }).transform(obj => obj.toString())
        ]);

        let schema = InjectSchema.documentMetadata({
            extend: {
                company_id: objectIdSchema.transform(val => {
                    if (typeof val === 'object' && val !== null && val.toString) {
                        return val.toString();
                    }
                    return val;
                }),
                provider: objectIdSchema,
                method_payment: z.enum(['cash', 'credit', 'consignment', 'advance'], { message: "El método de pago debe ser 'cash' o 'credit' o 'consignment'." }),
                billing_date: z.coerce.date({ message: "La fecha de facturación es requerida." }),
                date_received: z.coerce.date({ message: "La fecha de recepción es requerida." }),
                credit_information: z.object({
                    expiration_date: z.coerce.date({ message: "La fecha de vencimiento es requerida." }).optional().nullable()
                }).optional().nullable(),
                who_receives: z.string({ message: "El nombre de quien recibe es requerido." }).trim().min(3, { message: "El nombre de quien recibe debe contener al menos 3 caracteres." }).optional().nullable(),
                invoice_number: z.string({ message: "El número de factura es requerido." }).trim().optional().nullable(),
                consecutive: z.number({ message: "El consecutivo es requerido." }).int({ message: "El consecutivo debe ser un número entero." }).min(0, { message: "El consecutivo debe ser mayor o igual a 0." }),
                sub_total: z.number({ message: "El subtotal es requerido." }).min(0, { message: "El subtotal debe ser mayor o igual a 0." }).default(0),
                tax_information: z.object({
                    rete_fuente: z.object({
                        concepto: z.string({ message: "El concepto de retención en la fuente no tiene un formato valido." }).trim().optional().nullable(),
                        base_minima_pesos: z.number({ message: "La base mínima no tiene un formato valido." }).min(0).optional().nullable(),
                        percentage: z.number({ message: "El porcentaje de retención en la fuente es requerido." }).optional().nullable(),
                        base_amount: z.number({ message: "El monto base de retención en la fuente es requerido." }).optional().nullable(),
                        amount: z.number({ message: "El monto de retención en la fuente es requerido." }).optional().nullable()
                    }).optional().nullable(),
                    iva: z.array(z.object({
                        percentage: z.number({ message: "El porcentaje de IVA es requerido." }).optional().nullable(),
                        base_amount: z.number({ message: "El monto base de IVA es requerido." }).optional().nullable(),
                        amount: z.number({ message: "El monto de IVA es requerido." }).optional().nullable()
                    })).optional().nullable()
                }).optional().nullable(),
                total: z.number({ message: "El total es requerido." }).min(0, { message: "El total debe ser mayor o igual a 0." }).default(0),
                item_totals: z.object({
                    subtotal: z.number({ message: "El subtotal es requerido." }).min(0, { message: "El subtotal debe ser mayor o igual a 0." }).default(0),
                    iva: z.number({ message: "El IVA es requerido." }).min(0, { message: "El IVA debe ser mayor o igual a 0." }).optional().default(0),
                    total: z.number({ message: "El total es requerido." }).min(0, { message: "El total debe ser mayor o igual a 0." }).default(0)
                }).optional(),
                freight_information: z.object({
                    _id: z.string().refine(val => !val || ObjectId.isValid(val), { message: "ID de flete inválido." }),
                    name: z.string().trim().optional().nullable(),
                    freight: z.number({ message: "El valor del flete es requerido." }).min(0, { message: "El valor del flete debe ser mayor o igual a 0." }).default(0)
                }).optional().nullable(),
                purchase_lines: z.array(
                    z.object({
                        item_id: objectIdSchema,
                        packaging: z.object({
                            _id: objectIdSchema,
                            name: z.string().optional(),
                            value: z.number().min(0).optional().nullable()
                        }),
                        name: z.string().min(3, { message: "El nombre del producto debe contener al menos 3 caracteres." }),
                        iva: z.object({
                            percentage: z.number({ message: "El porcentaje de IVA es requerido." }).optional().nullable(),
                            base_amount: z.number({ message: "El monto base de IVA es requerido." }).optional().nullable(),
                            amount: z.number({ message: "El monto de IVA es requerido." }).optional().nullable()
                        }).optional().nullable(),
                        invoiced_quantity: z.number().min(1, { message: "La cantidad facturada debe ser mayor a 0." }),
                        item_totals: z.object({
                            subtotal: z.number().min(0, { message: "El subtotal debe ser mayor o igual a 0." }),
                            iva: z.number().min(0, { message: "El IVA debe ser mayor o igual a 0." }).optional().default(0),
                            total: z.number().min(0, { message: "El total debe ser mayor o igual a 0." })
                        })
                    })
                ).optional().default([]),
                purchase_payments: z.array(
                    z.string().refine(val => ObjectId.isValid(val), { message: "ID de pago de factura inválido." })
                ).optional().default([]),
                payments: z.array(
                    z.object({
                        means_of_payment: z.object({
                            _id: objectIdSchema,
                            name: z.string().optional()
                        }),
                        payment_channel: z.object({
                            _id: objectIdSchema,
                            name: z.string().optional()
                        }),
                        amount: z.number().min(0.01, { message: "El monto del pago debe ser mayor a 0." })
                    })
                ).optional().default([]),
                created_by: z.object({
                    _id: objectIdSchema,
                    name: z.string().optional(),
                }).optional(),
                isArchived: z.boolean({ message: "El estado de archivo es requerido." }).default(false)
            }
        })

        schema = schema.transform((data) => {
            // Cálculos o transformaciones adicionales si son necesarios
            if (data?.sub_total && typeof data?.sub_total === "number") {
                data.sub_total = round(data.sub_total, 2)
            }
            if (data?.total && typeof data?.total === "number") {
                data.total = round(data.total, 2)
            }
            if (data?.freight_information?.freight && typeof data?.freight_information?.freight === "number") {
                data.freight_information.freight = round(data.freight_information.freight, 2)
            }
            
            // Validación adicional para método de pago credit
            if (data?.method_payment === 'credit' && (!data?.credit_information || !data?.credit_information?.expiration_date)) {
                throw new Error("Para el método de pago a crédito, la fecha de vencimiento es requerida.")
            }

            // Transformación de user a created_by
            if (data?.user) {
                data.created_by = {
                    _id: data.user._id,
                    name: data.user.name || data.user.full_name || ''
                }
                delete data.user
            }

            return data
        })

        return schema
    }

    static validate(payload, config) {
        try {
            const { omit } = (config || {})
            const HttpError = require('../../../classes/HttpError')
            const { success, data, error } = ValidatePurchase.schema({ omit }).safeParse(payload)
            if (success === false) {
                throw new HttpError(error.issues.map(err => `${err.path.join('.')}: ${err.message}`).join(', '), 400, 'VALIDATION_ERROR')
            }
            return data
        } catch (error) {
            throw error
        }
    }
}