module.exports = class SaveDelivery {
    constructor(){
        const mongoose = require('mongoose')
        this.mongoose = mongoose
        this.delivery_model = require('../../../database/models/Delivery')
        this.shipping_model = require('../../../database/models/DeliveryShipping')
        this.invoice_model = require('../../../database/models/Invoices')
        this.variable_expense_model = require('../../../database/models/VariableExpense')
    }

    validateMetadata(payload){
        const HttpError = require('../../../classes/HttpError')
        const { z } = require('zod')
        try {
            const objectIdString = z.preprocess((v) => (typeof v === 'string' ? v : (v && v.toString ? v.toString() : '')), z.string().trim().refine(v => this.mongoose.Types.ObjectId.isValid(v), { message: 'El identificador no es válido.' }))

            const schema = z.object({
                delivery_id: z.preprocess((v) => (v ? (typeof v === 'string' ? v : (v && v.toString ? v.toString() : '')) : ''), z.string().trim().optional()),
                user: z.object({
                    _id: objectIdString,
                    full_name: z.preprocess((v) => (typeof v === 'string' ? v : ''), z.string().trim().min(2)).optional(),
                    name: z.preprocess((v) => (typeof v === 'string' ? v : ''), z.string().trim().min(2)).optional(),
                }),
                company_id: objectIdString,
            })
            const { success, error } = schema.safeParse(payload)
            if (!success) throw new HttpError(error.issues.map(e => e.message).join(', '), 400, 'METADATA_VALIDATION_ERROR')
            return true
        } catch (error) { throw error }
    }

    schema(){
        const { z } = require('zod')
        return z.object({
            name: z.string({ message: 'El nombre es requerido.' }).trim().min(2, { message: 'El nombre es requerido.' }),
            isArchived: z.boolean().optional(),
        })
    }

    validateSchema(payload){
        const HttpError = require('../../../classes/HttpError')
        try {
            const result = this.schema().safeParse(payload)
            const { success, error, data } = result
            if (!success) throw new HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')
            return data
        } catch (error) { throw error }
    }

    async exec(payload){
        try {
            const { delivery_id, user, company_id, ...delivery_data } = payload
            this.validateMetadata({ delivery_id: delivery_id?.toString(), user, company_id: company_id?.toString() })
            const data = this.validateSchema(delivery_data)

            if (!delivery_id) {
                const created = await this.delivery_model.create({
                    name: data.name,
                    company: company_id,
                    created_by: { _id: user?._id, name: (user?.full_name || user?.name) },
                    isArchived: data?.isArchived ?? false,
                })
                return created
            } else {
                const updated = await this.delivery_model.findOneAndUpdate({ _id: delivery_id }, {
                    $set: {
                        name: data.name,
                        isArchived: data?.isArchived ?? false,
                    }
                }, { new: true })
                .select({})
                .lean()

                // Si se cambió el nombre, actualizar descripción de gastos variables asociados a envíos
                try {
                    const shippings = await this.shipping_model
                        .find({ company: company_id, delivery: delivery_id, variable_expense: { $ne: null } })
                        .select({ variable_expense: 1, invoice: 1 })
                        .lean()

                    if (Array.isArray(shippings) && shippings.length > 0) {
                        const invoiceIds = shippings.map(s => s.invoice).filter(Boolean)
                        const invoices = await this.invoice_model
                            .find({ _id: { $in: invoiceIds } })
                            .select({ remission_number: 1, order_number: 1 })
                            .lean()

                        const invoiceMap = new Map((invoices || []).map(inv => [String(inv._id), inv]))
                        const deliveryName = updated?.name || data.name

                        const ops = shippings
                            .filter(s => Boolean(s.variable_expense))
                            .map(s => {
                                const inv = invoiceMap.get(String(s.invoice))
                                const invoiceNumber = inv?.remission_number || inv?.order_number || 'N/A'
                                const description = `Envío a domicilio ${deliveryName}, remisión ${invoiceNumber}`
                                return {
                                    updateOne: {
                                        filter: { _id: s.variable_expense, company: company_id, isArchived: false },
                                        update: { $set: { description } }
                                    }
                                }
                            })

                        if (ops.length > 0) {
                            await this.variable_expense_model.bulkWrite(ops, { ordered: false })
                        }
                    }
                } catch (_) { /* noop */ }

                return updated
            }
        } catch (error) { throw error }
    }
}