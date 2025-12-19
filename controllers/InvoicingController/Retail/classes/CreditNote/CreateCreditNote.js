const MongoSession = require("../../../../../classes/MongoSession")
const Validation = require("../../../../../classes/Validation")

module.exports = class CreateCreditNote extends MongoSession {
    #model_invoice = require('../../../../../database/models/Invoices')
    #model_credit_note = require('../../../../../database/models/CreditNotes')
    #model_invoice_lines = require('../../../../../database/models/InvoiceLines')
    #model_invoice_payments = require('../../../../../database/models/InvoicePayments')
    #model_customer = require('../../../../../database/models/Customer')
    #model_product = require('../../../../../database/models/Product')
    #mongoose = require('mongoose')
    #isValidObjectId = this.#mongoose.isValidObjectId
    #HttpError = require('../../../../../classes/HttpError')
    #Consecutive = require("../../../../../classes/Consecutive")
    #Movements = require('../../../../FinancialManagementController/classes/Movements')

    constructor({ session, enable_session_usage = true }) {
        super(session, enable_session_usage)
    }

    /**
     * Crea una nota de crédito para una factura existente
     * @param {Object} params
     * @param {string} params.invoice_id - ID de la factura original
     * @param {string} params.company_id - ID de la compañía
     * @param {string} params.correction_concept_id - Código de corrección DIAN
     * @param {string} params.description - Descripción de la corrección
     * @param {Array} params.lines - Lineas a devolver/ajustar (opcional, si no se envía se asume devolución total)
     * @param {string} params.apidian_token - Token para facturación electrónica
     */
    async exec({ invoice_id, company_id, correction_concept_id, description, lines = [], apidian_token, user }) {
        let localSession = false
        if (!this.session) {
            this.session = await this.#mongoose.startSession()
            localSession = true
        }

        await this.startTransaction()
        try {
            const invoice_oid = Validation.oid(invoice_id, "El identificador de la factura es requerido.")
            const company_oid = Validation.oid(company_id, "El identificador del negocio es requerido.")

            // 1. Buscar factura original
            const originalInvoice = await this.#model_invoice.findOne({
                _id: invoice_oid,
                company: company_oid,
                isArchived: false
            }).session(this.session)

            if (!originalInvoice) {
                throw new this.#HttpError("Factura original no encontrada.", 404, 'INVOICE_NOT_FOUND')
            }

            // Validar CUFE solo si se va a emitir electrónicamente
            if (apidian_token && (!originalInvoice.electronic_document || !originalInvoice.electronic_document.cufe)) {
                throw new this.#HttpError("La factura original no tiene CUFE, no se puede generar nota de crédito electrónica.", 400, 'NO_CUFE')
            }

            // 2. Preparar lineas de la nota de crédito
            // Si no se envían lineas, asumimos devolución total de la factura original
            let creditNoteLines = []
            let totalAmount = 0

            if (lines && lines.length > 0) {
                // TODO: Implementar lógica para devolución parcial (validar que items pertenezcan a factura, cantidades, etc)
                // Por ahora simplificamos a devolución total si no se implementa lógica compleja
                throw new this.#HttpError("Devolución parcial no implementada aún.", 501, 'NOT_IMPLEMENTED')
            } else {
                // Devolución total: copiar lineas de factura original
                // Necesitamos buscar las lineas originales
                const originalLines = await this.#model_invoice_lines.find({
                    invoice_id: invoice_oid
                }).session(this.session)

                for (const line of originalLines) {
                    creditNoteLines.push({
                        item_id: line.item_id,
                        name: line.name,
                        cost: line.cost,
                        total: line.total,
                        subtotal: line.subtotal,
                        profit: line.profit,
                        margin: line.margin,
                        invoiced_quantity: line.invoiced_quantity,
                        observation: line.observation,
                        item_totals: line.item_totals,
                        discount_totals: line.discount_totals,
                        pos_config: line.pos_config,
                        company: company_oid,
                        isArchived: false
                    })
                    totalAmount += line.total
                }
            }

            // 3. Crear documento de Nota de Crédito en BD
            const consecutive = new this.#Consecutive({
                mongoose_model: this.#model_credit_note,
                consecutive_field: "credit_note_number",
            })
            const nextCreditNoteNumber = await consecutive.assign(company_oid)

            // Validar usuario de sesión para registrar created_by
            const user_oid = Validation.oid(user?._id, "El usuario de sesión es requerido.")

            const creditNote = new this.#model_credit_note({
                invoice: originalInvoice._id,
                customer: originalInvoice.customer,
                credit_note_number: nextCreditNoteNumber,
                subtotal: totalAmount,
                total: totalAmount,
                company: company_oid,
                created_by: { _id: user_oid, name: (user?.full_name || user?.name || 'Usuario') },
                billing_reference: {
                    invoice_number: originalInvoice.remission_number || originalInvoice.order_number,
                    cufe: originalInvoice.electronic_document?.cufe || null,
                    issue_date: originalInvoice.createdAt
                },
                discrepancy_response: {
                    correction_concept_id,
                    description
                },
                observations: description
            })

            await creditNote.save({ session: this.session })

            // 4. Guardar lineas de nota de crédito
            const savedLines = []
            for (const lineData of creditNoteLines) {
                const line = new this.#model_invoice_lines({
                    ...lineData,
                    invoice_id: creditNote._id
                })
                await line.save({ session: this.session })
                savedLines.push(line)
            }

            creditNote.credit_note_lines = savedLines.map(l => l._id)
            await creditNote.save({ session: this.session })

            // Devolver productos al inventario.
            // Si el producto es compuesto, devolver inventario a los productos simples de su receta.
            const itemIds = [...new Set(savedLines.map(l => String(l.item_id)))]
            const products = await this.#model_product.find({
                _id: { $in: itemIds },
                company: company_oid,
            }).select({ _id: 1, isCompound: 1, recipes: 1 }).lean().session(this.session)

            const prodMap = new Map(products.map(p => [String(p._id), p]))

            const restore = new Map() // product_id => qty
            for (const line of savedLines) {
                const prod = prodMap.get(String(line.item_id))
                const qty = typeof line.invoiced_quantity === 'number' && line.invoiced_quantity > 0 ? line.invoiced_quantity : 0
                if (!prod || qty <= 0) continue

                if (prod.isCompound === true && Array.isArray(prod.recipes) && prod.recipes.length > 0) {
                    for (const r of prod.recipes) {
                        const units = typeof r.units === 'number' && r.units > 0 ? r.units : 0
                        const need = units * qty
                        if (need > 0) {
                            const key = String(r.item_id)
                            restore.set(key, (restore.get(key) || 0) + need)
                        }
                    }
                } else {
                    const key = String(line.item_id)
                    restore.set(key, (restore.get(key) || 0) + qty)
                }
            }

            const bulkInventoryOps = [...restore.entries()].map(([pid, qty]) => ({
                updateOne: {
                    filter: { _id: pid, company: company_oid },
                    update: { $inc: { stock: qty } }
                }
            }))

            if (bulkInventoryOps.length > 0) {
                const invResult = await this.#model_product.bulkWrite(bulkInventoryOps, { session: this.session })
                if ((invResult?.modifiedCount || 0) !== bulkInventoryOps.length) {
                    throw new this.#HttpError(`No se pudieron actualizar todos los inventarios. Actualizados: ${invResult?.modifiedCount || 0} de ${bulkInventoryOps.length}`, 400, 'INVENTORY_UPDATE_ERROR')
                }
            }

            // Preparar relación con la factura original (aún SIN archivar)
            originalInvoice.balance = 0
            if (!originalInvoice.credit_notes) {
                originalInvoice.credit_notes = []
            }
            originalInvoice.credit_notes.push(creditNote._id)
            await originalInvoice.save({ session: this.session })

            // Calcular pagos originales y monto a reembolsar
            const originalPayments = await this.#model_invoice_payments.find({
                invoice_id: originalInvoice._id,
                isArchived: false
            }).session(this.session)

            let paidAmount = 0
            for (const p of originalPayments) paidAmount += (p.amount || 0)
            const refundAmount = totalAmount

            // Registrar movimiento ANTES de archivar la factura para evitar errores de validación
            const userForMovement = {
                _id: (user?._id) || (originalInvoice?.created_by?._id),
                full_name: (user?.full_name) || (user?.name) || (originalInvoice?.created_by?.name) || 'Sistema'
            }

            if (refundAmount > 0 && originalInvoice.customer) {
                await new this.#Movements({ session: this.session }).newMovement({
                    target: originalInvoice.customer,
                    movement_type: 'customer_refund',
                    amount: refundAmount,
                    source: company_oid,
                    company_id,
                    user: userForMovement
                })
                await this.#model_customer.updateOne({ _id: originalInvoice.customer, company: company_oid }, { $inc: { credit_wallet: refundAmount } }).session(this.session)
                originalInvoice.returned = refundAmount
                await originalInvoice.save({ session: this.session })
            } else {
                await new this.#Movements({ session: this.session }).newMovement({
                    target: (originalInvoice.customer || company_oid),
                    movement_type: 'customer_refund',
                    amount: refundAmount,
                    source: company_oid,
                    company_id,
                    user: userForMovement
                })
            }

            // AHORA sí archivar líneas y pagos de la factura original
            await this.#model_invoice_lines.updateMany({
                invoice_id: originalInvoice._id
            }, {
                $set: { isArchived: true }
            }, { session: this.session })

            await this.#model_invoice_payments.updateMany({
                invoice_id: originalInvoice._id,
                isArchived: false
            }, {
                $set: { isArchived: true }
            }, { session: this.session })

            // Archivar la factura original
            originalInvoice.isArchived = true
            await originalInvoice.save({ session: this.session })

            // 5. Enviar a facturación electrónica
            if (apidian_token) {
                const ElectronicCreditNote = require('../../ElectronicBilling/ElectronicCreditNote')
                const electronicCN = new ElectronicCreditNote({ company_apidian_token: apidian_token })

                // Necesitamos poblar customer y lines para el payload
                await creditNote.populate('customer')

                // Construir payload con lineas completas (no solo IDs)
                const payload = {
                    ...creditNote.toObject(),
                    invoice_lines: savedLines.map(l => l.toObject())
                }

                const electronicData = await electronicCN.exec(payload)

                // Actualizar nota de crédito con datos de respuesta (CUDE, etc)
                creditNote.electronic_document = {
                    fac_code: electronicData.fac_code,
                    cufe: electronicData.cufe, // CUDE
                    verification_url: electronicData.verification_url,
                    created_by: creditNote.created_by
                }
                await creditNote.save({ session: this.session })
            }

            await this.commitTransaction()
            return creditNote

        } catch (error) {
            await this.abortTransaction()
            throw error
        } finally {
            await this.endSession()
        }
    }
}
