const MongoSession = require("../../../../../classes/MongoSession");


module.exports = class SaveOrder extends MongoSession {
    constructor({ session }) {
        super(session)
    }

    #OrderValidate = require("./OrderValidate")
    #Consecutive = require("../../../../../classes/Consecutive");
    #model_invoice = require('../../../../../database/models/Invoices')
    #model_invoice_lines = require('../../../../../database/models/InvoiceLines')
    #model_product = require('../../../../../database/models/Product')
    #model_branch = require('../../../../../database/models/Branch')
    #HttpError = require('../../../../../classes/HttpError')
    #isValidObjectId = require('mongoose').isValidObjectId
    #registerUserAction = require('../../../../../utils/registerUserAction');

    #order_id = null
    #company_id = null

    async exec(payload) {
        await this.startTransaction()
        try {
            const isUpdate = Boolean(payload?.order_id)

            // Solo asignar consecutivo cuando es creación
            if (!isUpdate) {
                const consecutive = new this.#Consecutive({
                    mongoose_model: this.#model_invoice,
                    consecutive_field: "order_number",
                })
                payload.order_number = await consecutive.assign(payload.company_id); // asignar numero consecutivo
            }

            const data = await this.#OrderValidate.exec(payload) // validar pedido
            let { invoice_lines, ...invoice_data } = (data || {})
            const current_user = invoice_data?.created_by || null

            if (isUpdate) {
                // Modo actualización: usar order_id y company_id del payload
                this.#order_id = payload.order_id
                this.#company_id = payload.company_id

                // Asegurar que la orden existe y pertenece a la compañía
                const exist = await this.#model_invoice.findOne({ _id: this.#order_id, company: this.#company_id }).session(this.session)
                if (!exist) {
                    throw new this.#HttpError("El pedido no existe o no pertenece al negocio.", 404, 'NOT_FOUND')
                }

                // No modificar order_number ni campos inmutables
                delete invoice_data.order_number

                if (invoice_data?.sale_context !== undefined) {
                    delete invoice_data.sale_context
                }

                // Mantener inmutable el usuario creador y registrar el último editor
                delete invoice_data.created_by
                if (current_user?._id) {
                    invoice_data.edit_by = {
                        _id: current_user._id,
                        name: current_user.name,
                        edited_at: new Date(),
                    }
                }

                // Actualizar datos de la factura
                await this.#model_invoice.updateOne({ _id: this.#order_id, company: this.#company_id }, { $set: { ...invoice_data } }, { session: this.session })

                // Eliminar líneas anteriores y guardar las nuevas
                await this.#model_invoice_lines.deleteMany({ invoice_id: this.#order_id, company: this.#company_id }).session(this.session)
                await this.#saveInvoiceLines(invoice_lines)

            } else {
                // Modo creación original
                if (invoice_data?.sale_context !== undefined) {
                    delete invoice_data.sale_context
                }
                await this.#saveInvoiceData(invoice_data) // Registrar información de la factura
                await this.#saveInvoiceLines(invoice_lines) // Registrar productos de la factura
            }

            // Consultar la orden con las líneas pobladas dentro de la misma sesión
            const populated_order = await this.#model_invoice
                .findOne({ _id: this.#order_id, company: this.#company_id })
                .populate('invoice_lines')
                .session(this.session)

            // Registrar acción
            await this.#registerUserAction({
                company_id: (invoice_data.company_id || this.#company_id),
                user_id: current_user?._id,
                action_type: isUpdate ? 'update_order_retail' : 'create_order_retail',
                action_details: {
                    order_id: this.#order_id,
                    total: invoice_data.total
                }
            });

            await this.commitTransaction()
            
            // Invalidar caché de Redis para esta factura
            if (isUpdate) {
                const Redis = require('../../../../../classes/Redis')
                await Redis.delete(`invoice_data_${this.#company_id}:${this.#order_id}`)
            }
            
            return populated_order
        } catch (error) {
            await this.abortTransaction()
            throw error
        } finally {
            await this.endSession()
        }
    }

    async #saveInvoiceData(invoice_data) {
        let order = await this.#model_invoice.create([invoice_data], { session: this.session })
        order = order[0]
        if (this.#isValidObjectId((order?._id)) === false) {
            throw new this.#HttpError("El pedido no pudo ser creado.", 400, 'VALIDATION_ERROR')
        }
        this.#order_id = order._id
        this.#company_id = order.company
        return order
    }

    async #saveInvoiceLines(invoice_lines) {
        if (this.#isValidObjectId(this.#company_id) === false) throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')
        if (this.#isValidObjectId(this.#order_id) === false) throw new this.#HttpError("El identificador del pedido es requerido.", 400, 'VALIDATION_ERROR')

        invoice_lines = invoice_lines.map((line) => ({
            ...line,
            company: this.#company_id,
            invoice_id: this.#order_id,
        }))

        const lines = await this.#model_invoice_lines.create(invoice_lines, { session: this.session, ordered: true })

        if (lines.length !== invoice_lines.length) {
            throw new this.#HttpError("El pedido no pudo ser creado.", 400, 'VALIDATION_ERROR')
        }

        const lines_id = lines.map((line) => line._id)
        await this.#model_invoice.updateOne({
            _id: this.#order_id,
            company: this.#company_id,
        }, {
            $set: {
                invoice_lines: lines_id
            }
        }, { session: this.session })

        // Retornar las líneas creadas por si se necesitan en el flujo
        return lines
    }

    async #validateBranchCostSale({ company_id, branch_id }) {
        if (this.#isValidObjectId(company_id) === false) {
            throw new this.#HttpError('El identificador del negocio es requerido.', 400, 'VALIDATION_ERROR')
        }

        if (this.#isValidObjectId(branch_id) === false) {
            throw new this.#HttpError('El identificador de la sucursal es requerido.', 400, 'VALIDATION_ERROR')
        }

        const branch = await this.#model_branch.findOne({
            _id: branch_id,
            company: company_id,
            isArchived: false,
        }).select({ _id: 1 }).lean().session(this.session)

        if (!branch?._id) {
            throw new this.#HttpError('La sucursal no existe o no pertenece al negocio.', 404, 'NOT_FOUND')
        }
    }

    async #applyBranchCostPricing({ company_id, invoice_lines }) {
        if (this.#isValidObjectId(company_id) === false) {
            throw new this.#HttpError('El identificador del negocio es requerido.', 400, 'VALIDATION_ERROR')
        }
        if (!Array.isArray(invoice_lines) || invoice_lines.length === 0) {
            throw new this.#HttpError('Debe añadir al menos un item a la factura.', 400, 'VALIDATION_ERROR')
        }

        const itemIds = [...new Set(invoice_lines.map(l => String(l.item_id)))]
        const products = await this.#model_product.find({
            _id: { $in: itemIds },
            company: company_id,
            isArchived: false
        }).select({ _id: 1, cost: 1 }).lean().session(this.session)

        const costMap = new Map(products.map(p => [String(p._id), Number(p.cost || 0)]))
        if (products.length !== itemIds.length) {
            throw new this.#HttpError('Uno o más productos no existen o están archivados.', 400, 'VALIDATION_ERROR')
        }

        const normalizedLines = invoice_lines.map((line) => {
            const qty = Number(line?.invoiced_quantity || 0)
            if (!(qty > 0)) {
                throw new this.#HttpError('La cantidad facturada debe ser superior a 0', 400, 'VALIDATION_ERROR')
            }

            const unitCost = costMap.get(String(line.item_id))
            const subtotal = unitCost * qty

            return {
                ...line,
                cost: unitCost,
                subtotal,
                total: subtotal,
                profit: 0,
                margin: 0,
                item_totals: {
                    cost: unitCost * qty,
                    subtotal,
                    total: subtotal,
                    discount: 0,
                    profit: 0,
                    margin: 0,
                },
                discount_totals: {
                    base: 0,
                    amount: 0,
                    percentage: 0,
                    total_discount: 0,
                },
            }
        })

        const subtotal = normalizedLines.reduce((acc, l) => acc + Number(l.subtotal || 0), 0)
        const total = subtotal

        return {
            invoice_lines: normalizedLines,
            subtotal,
            total,
        }
    }
}