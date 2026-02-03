const mongoose = require('mongoose')

module.exports = class RecalculateInvoiceBalances {
    constructor() {
        this.invoice_model = require('../../../database/models/Invoices')
        this.invoice_payments_model = require('../../../database/models/InvoicePayments')
    }

    /**
     * Recalcula el balance de todas las facturas a crédito
     * @param {Object} payload
     * @param {String} payload.company_id - ID de la compañía
     * @param {String} [payload.invoice_id] - ID de factura específica (opcional)
     * @returns {Promise<Object>} - Resultado de la operación
     */
    async exec({ company_id, invoice_id = null }) {
        try {
            if (!mongoose.Types.ObjectId.isValid(company_id)) {
                throw new Error('El ID de la compañía no es válido.')
            }

            const query = {
                company: company_id,
                'credit_info.is_credit': true,
                isArchived: false
            }

            // Si se proporciona un invoice_id específico, filtrar por él
            if (invoice_id) {
                if (!mongoose.Types.ObjectId.isValid(invoice_id)) {
                    throw new Error('El ID de la factura no es válido.')
                }
                query._id = invoice_id
            }

            // Obtener todas las facturas a crédito
            const invoices = await this.invoice_model.find(query)
                .populate({
                    path: 'invoice_payments',
                    match: { isArchived: false },
                    select: 'amount'
                })
                .select('_id total balance invoice_payments order_number remission_number')
                .lean()

            let updated_count = 0
            let fixed_count = 0
            const errors = []

            // Procesar cada factura
            for (const invoice of invoices) {
                try {
                    // Calcular el total de pagos
                    const totalPayments = (invoice.invoice_payments || []).reduce(
                        (sum, payment) => sum + (payment.amount || 0),
                        0
                    )

                    // Calcular el balance correcto
                    const correctBalance = Math.max(0, invoice.total - totalPayments)

                    // Verificar si el balance es incorrecto (con tolerancia de 1 centavo)
                    if (Math.abs(invoice.balance - correctBalance) > 0.01) {
                        // Actualizar el balance
                        await this.invoice_model.updateOne(
                            { _id: invoice._id },
                            { $set: { balance: correctBalance } }
                        )

                        fixed_count++
                        console.log(
                            `Factura ${invoice.order_number || invoice.remission_number}: ` +
                            `Balance anterior: ${invoice.balance}, ` +
                            `Balance correcto: ${correctBalance}, ` +
                            `Total: ${invoice.total}, ` +
                            `Pagos: ${totalPayments}`
                        )
                    }

                    updated_count++
                } catch (error) {
                    errors.push({
                        invoice_id: invoice._id,
                        invoice_number: invoice.order_number || invoice.remission_number,
                        error: error.message
                    })
                }
            }

            return {
                success: true,
                message: `Proceso completado. ${fixed_count} facturas corregidas de ${updated_count} procesadas.`,
                stats: {
                    total_processed: updated_count,
                    total_fixed: fixed_count,
                    total_errors: errors.length
                },
                errors: errors.length > 0 ? errors : undefined
            }

        } catch (error) {
            throw error
        }
    }
}
