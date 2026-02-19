const mongoose = require('mongoose')
const { isValidObjectId } = mongoose
const HttpError = require('../../../classes/HttpError')

module.exports = class SaveDailyCashClose {
    constructor() {
        this.daily_cash_close_model = require('../../../database/models/DailyCashClose')
        this.invoices_model = require('../../../database/models/Invoices')
        this.purchases_model = require('../../../database/models/Purchases')
        this.variable_expense_model = require('../../../database/models/VariableExpense')
        this.invoice_payments_model = require('../../../database/models/InvoicePayments')
        this.purchase_payments_model = require('../../../database/models/PurchasePayments')
        this.movement_model = require('../../../database/models/Movement')
        this.users_model = require('../../../database/models/Users')
        this.employees_model = require('../../../database/models/Employees')

        this.transactions = []
    }

    /**
     * Ejecuta el proceso de guardar un cierre de caja diario
     * @param {Object} payload - Datos para el cierre de caja
     * @param {String} payload.company_id - ID de la compañía
     * @param {String} [payload.daily_cash_close_id] - ID del cierre de caja (para actualización)
     * @param {String} [payload.date] - Fecha específica para el cierre (formato YYYY-MM-DD)
     * @returns {Promise<Object>} - Cierre de caja guardado
     */
    async exec({ user, company_id, daily_cash_close_id, date }) {
        try {
            if (!isValidObjectId(company_id)) {
                throw new HttpError('El ID de la compañía no es válido.', 400)
            }
            
            // Configurar fechas para filtrar transacciones
            // Si se proporciona una fecha específica, usarla; de lo contrario, usar la fecha actual
            const rawDateString = date || new Date().toISOString().split('T')[0];
            const dateString = String(rawDateString).split('T')[0];
            
            
            // Crear fechas sin problemas de zona horaria
            this.today = new Date(dateString + 'T00:00:00.000Z');
            this.tomorrow = new Date(dateString + 'T00:00:00.000Z');
            this.tomorrow.setDate(this.tomorrow.getDate() + 1);

            // Verificar si ya existe un cierre para este usuario en esta fecha (evitar duplicados)
            if (!daily_cash_close_id) {
                const existingClose = await this.daily_cash_close_model.findOne({
                    company: company_id,
                    'created_by._id': user._id,
                    date: { $gte: this.today, $lt: this.tomorrow }
                }).lean()
                if (existingClose) {
                    // Si es un cierre pendiente (fecha específica proporcionada), retornar el existente sin error
                    if (date) {
                        return existingClose
                    }
                    // Si el cierre existente tiene todos los totales en 0 (fue creado automáticamente),
                    // permitir que el usuario lo sobreescriba con el cierre manual
                    const allZero = (
                        (existingClose.total_cash_sales || 0) === 0 &&
                        (existingClose.total_consignment_sales || 0) === 0 &&
                        (existingClose.total_credit_sales || 0) === 0 &&
                        (existingClose.total_credit_payments || 0) === 0 &&
                        (existingClose.total_previous_credit_payments || 0) === 0 &&
                        (existingClose.total_purchase_payments || 0) === 0 &&
                        (existingClose.total_variable_expenses || 0) === 0
                    )
                    if (allZero) {
                        // Reusar el ID del cierre vacío para actualizarlo con los datos reales
                        daily_cash_close_id = existingClose._id.toString()
                    } else {
                        throw new HttpError('Ya existe un cierre de caja para esta fecha.', 400)
                    }
                }
            }

            // Si es una actualización, verificar que el cierre exista
            if (daily_cash_close_id) {
                if (!isValidObjectId(daily_cash_close_id)) {
                    throw new HttpError('El ID del cierre de caja no es válido.', 400)
                }

                const existingClosure = await this.daily_cash_close_model.findOne({
                    _id: daily_cash_close_id,
                    company: company_id
                })

                if (!existingClosure) {
                    throw new HttpError('El cierre de caja no existe.', 404)
                }
            }

            // Recopilar datos para el cierre de caja
            await this.collectCashSales(company_id, user._id)
            await this.collectConsignmentSales(company_id, user._id)
            await this.collectCreditSales(company_id, user._id)
            await this.collectCreditPayments(company_id, user._id)
            await this.collectPreviousCreditPayments(company_id, user._id)
            await this.collectPurchasePayments(company_id, user._id)
            await this.collectVariableExpenses(company_id, user._id)
            await this.collectTransfers(company_id, user._id)

            let dailyCashClose

            if (daily_cash_close_id) {
                dailyCashClose = await this.daily_cash_close_model.findOneAndUpdate(
                    { _id: daily_cash_close_id, company: company_id },
                    {
                        $set: {
                            transactions: this.transactions,
                            status: 'closed'
                        }
                    },
                    { new: true }
                )
            } else {
                // Crear nuevo cierre
                // Diferenciación entre cierres automáticos y manuales
                const rawCloseDate = date || new Date().toISOString().split('T')[0];
                const dateString = String(rawCloseDate).split('T')[0];
                const isAutomaticClose = !!date; // Si se proporciona fecha específica, es automático
                
                let closeDate;
                if (isAutomaticClose) {
                    // Cierre automático: usar medianoche de la fecha especificada (zona horaria local)
                    closeDate = new Date(dateString + 'T00:00:00.000-05:00'); // Medianoche Colombia (UTC-5)
                } else {
                    // Cierre manual: usar la hora actual exacta
                    closeDate = new Date(); // Hora actual del servidor
                }
                
                const userBalance = await this.getUserOrEmployeeBalance(user._id)
                dailyCashClose = await this.daily_cash_close_model.create({
                    company: company_id,
                    created_by: {
                        _id: user._id,
                        name: user.name,
                        balance: userBalance
                    },
                    date: closeDate, // Usar fecha correcta según tipo de cierre
                    status: 'closed',
                    transactions: this.transactions
                })
            }

            // Actualizar progresivamente el cierre total del día correspondiente
            try {
                const closeDateStr = this.today ? this.today.toISOString().split('T')[0] : null
                const SaveTotalDailyCashClose = require('../../TotalDailyCashCloseController/clases/SaveTotalDailyCashClose')
                const saveTotalClose = new SaveTotalDailyCashClose()
                await saveTotalClose.exec({
                    company_id,
                    user_id: user._id,
                    user_name: user.name,
                    auto_update: true,
                    target_date: closeDateStr
                })
            } catch (totalCloseError) {
                // No bloquear el cierre individual si falla la actualización del total
                console.error('[DailyCashClose] Error al actualizar cierre total automáticamente:', totalCloseError.message)
            }

            return dailyCashClose

        } catch (error) {
            throw error
        }
    }

    /**
     * Recopila las ventas en efectivo del día
     * @param {String} company_id - ID de la compañía
     * @param {String} user_id - ID del usuario
     */
    async collectCashSales(company_id, user_id) {
        // Buscar pagos de facturas en efectivo del día actual, excluyendo pagos a facturas a crédito
        const cashPayments = await this.invoice_payments_model.aggregate([
            {
                $match: {
                    company: new mongoose.Types.ObjectId(company_id),
                    'registered_by._id': new mongoose.Types.ObjectId(user_id),
                    createdAt: { $gte: this.today, $lt: this.tomorrow },
                    'means_of_payment.name': 'Efectivo',
                    isArchived: false
                }
            },
            {
                $lookup: {
                    from: 'invoices',
                    localField: 'invoice_id',
                    foreignField: '_id',
                    as: 'invoice'
                }
            },
            {
                $unwind: '$invoice'
            },
            {
                $match: {
                    'invoice.credit_info.is_credit': { $ne: true }, // Excluir facturas a crédito
                    'invoice.branch': null // Excluir ventas a sucursal
                }
            },
            {
                $lookup: {
                    from: 'customers',
                    localField: 'invoice.customer',
                    foreignField: '_id',
                    as: 'customerInfo'
                }
            },
            {
                $unwind: {
                    path: '$customerInfo',
                    preserveNullAndEmptyArrays: true
                }
            },
            {
                $project: {
                    _id: 1,
                    invoice_id: 1,
                    amount: 1,
                    means_of_payment: 1,
                    payment_channel: 1,
                    createdAt: 1,
                    'invoice.remission_number': 1,
                    'invoice.order_number': 1,
                    'invoice.invoice_number': 1,
                    'invoice.discount': 1,
                    'invoice.subtotal': 1,
                    'customerInfo.name': 1
                }
            }
        ])

        if (cashPayments.length > 0) {
            const total = cashPayments.reduce((sum, payment) => sum + payment.amount, 0)

            this.transactions.push({
                closure_of: 'cash_sales',
                total,
                items: cashPayments.map(payment => ({
                    _id: payment._id,
                    remission_number: payment.invoice.remission_number,
                    order_number: payment.invoice.order_number,
                    invoice_number: payment.invoice.invoice_number,
                    total: payment.amount,
                    discount: payment.invoice.discount || 0,
                    subtotal: payment.invoice.subtotal || 0,
                    payment_method: payment.means_of_payment.name,
                    payment_channel: payment.payment_channel ? {
                        _id: payment.payment_channel._id,
                        name: payment.payment_channel.name
                    } : null,
                    client: payment.customerInfo?.name || 'Cliente no especificado',
                    date: payment.createdAt
                }))
            })
        } else {
            this.transactions.push({
                closure_of: 'cash_sales',
                total: 0,
                items: []
            })
        }
    }

    /**
     * Recopila las ventas en consignación del día
     * @param {String} company_id - ID de la compañía
     * @param {String} user_id - ID del usuario
     */
    async collectConsignmentSales(company_id, user_id) {
        // Buscar pagos de facturas en consignación del día actual usando aggregation
        const consignmentPayments = await this.invoice_payments_model.aggregate([
            {
                $match: {
                    company: new mongoose.Types.ObjectId(company_id),
                    'registered_by._id': new mongoose.Types.ObjectId(user_id),
                    createdAt: { $gte: this.today, $lt: this.tomorrow },
                    'means_of_payment.name': 'Consignación',
                    isArchived: false
                }
            },
            {
                $lookup: {
                    from: 'invoices',
                    localField: 'invoice_id',
                    foreignField: '_id',
                    as: 'invoice'
                }
            },
            {
                $unwind: '$invoice'
            },
            {
                $match: {
                    'invoice.branch': null, // Excluir ventas a sucursal
                    'invoice.credit_info.is_credit': { $ne: true } // Excluir pagos a facturas a crédito
                }
            },
            {
                $lookup: {
                    from: 'customers',
                    localField: 'invoice.customer',
                    foreignField: '_id',
                    as: 'customerInfo'
                }
            },
            {
                $unwind: {
                    path: '$customerInfo',
                    preserveNullAndEmptyArrays: true
                }
            },
            {
                $project: {
                    _id: 1,
                    invoice_id: 1,
                    amount: 1,
                    means_of_payment: 1,
                    payment_channel: 1,
                    createdAt: 1,
                    'invoice.remission_number': 1,
                    'invoice.order_number': 1,
                    'invoice.invoice_number': 1,
                    'invoice.discount': 1,
                    'invoice.subtotal': 1,
                    'customerInfo.name': 1
                }
            }
        ])

        if (consignmentPayments.length > 0) {
            const total = consignmentPayments.reduce((sum, payment) => sum + payment.amount, 0)

            this.transactions.push({
                closure_of: 'consignment_sales',
                total,
                items: consignmentPayments.map(payment => ({
                    _id: payment._id,
                    remission_number: payment.invoice?.remission_number,
                    order_number: payment.invoice?.order_number,
                    invoice_number: payment.invoice?.invoice_number,
                    total: payment.amount,
                    discount: payment.invoice?.discount || 0,
                    subtotal: payment.invoice?.subtotal || 0,
                    payment_method: payment.means_of_payment.name,
                    payment_channel: payment.payment_channel ? {
                        _id: payment.payment_channel._id,
                        name: payment.payment_channel.name
                    } : null,
                    client: payment.customerInfo?.name || 'Cliente no especificado',
                    date: payment.createdAt
                }))
            })
        } else {
            this.transactions.push({
                closure_of: 'consignment_sales',
                total: 0,
                items: []
            })
        }
    }

    /**
     * Recopila las ventas a crédito del día
     * @param {String} company_id - ID de la compañía
     * @param {String} user_id - ID del usuario
     */
    async collectCreditSales(company_id, user_id) {
        // Buscar facturas a crédito creadas o convertidas a crédito hoy
        const creditInvoices = await this.invoices_model.aggregate([
            {
                $match: {
                    company: new mongoose.Types.ObjectId(company_id),
                    'credit_info.created_by._id': new mongoose.Types.ObjectId(user_id),
                    $or: [
                        // Facturas creadas hoy como crédito
                        { createdAt: { $gte: this.today, $lt: this.tomorrow } },
                        // Facturas convertidas a crédito hoy (actualizadas hoy)
                        { updatedAt: { $gte: this.today, $lt: this.tomorrow } }
                    ],
                    'credit_info.is_credit': true,
                    branch: null,
                    isArchived: false
                }
            },
            {
                $lookup: {
                    from: 'invoice_payments',
                    let: { invoice_id: '$_id' },
                    pipeline: [
                        {
                            $match: {
                                $expr: { $eq: ['$invoice_id', '$$invoice_id'] },
                                isArchived: false,
                                createdAt: { $gte: this.today, $lt: this.tomorrow }
                            }
                        }
                    ],
                    as: 'payments_today'
                }
            },
            {
                $match: {
                    // Excluir facturas que tienen pagos del día (esos van en credit_payments)
                    payments_today: { $size: 0 }
                }
            },
            {
                $lookup: {
                    from: 'customers',
                    localField: 'customer',
                    foreignField: '_id',
                    as: 'customerInfo'
                }
            },
            {
                $unwind: {
                    path: '$customerInfo',
                    preserveNullAndEmptyArrays: true
                }
            }
        ])

        if (creditInvoices.length > 0) {
            const total = creditInvoices.reduce((sum, invoice) => sum + invoice.total, 0)

            this.transactions.push({
                closure_of: 'credit_sales',
                total,
                items: creditInvoices.map(invoice => ({
                    _id: invoice._id,
                    remission_number: invoice.remission_number,
                    order_number: invoice.order_number,
                    invoice_number: invoice.invoice_number,
                    total: invoice.total,
                    discount: invoice.discount || 0,
                    subtotal: invoice.subtotal || 0,
                    payment_method: 'credit',
                    client: invoice.customerInfo?.name || 'Cliente no especificado',
                    date: invoice.createdAt
                }))
            })
        } else {
            this.transactions.push({
                closure_of: 'credit_sales',
                total: 0,
                items: []
            })
        }
    }

    /**
     * Recopila los abonos a créditos del día actual
     * @param {String} company_id - ID de la compañía
     * @param {String} user_id - ID del usuario
     */
    async collectCreditPayments(company_id, user_id) {
        // Buscar pagos a facturas a crédito donde la factura fue creada hoy
        const todayCreditPayments = await this.invoice_payments_model.aggregate([
            {
                $match: {
                    company: new mongoose.Types.ObjectId(company_id),
                    'registered_by._id': new mongoose.Types.ObjectId(user_id),
                    createdAt: { $gte: this.today, $lt: this.tomorrow },
                    isArchived: false
                }
            },
            {
                $lookup: {
                    from: 'invoices',
                    localField: 'invoice_id',
                    foreignField: '_id',
                    as: 'invoice'
                }
            },
            {
                $unwind: '$invoice'
            },
            {
                $match: {
                    'invoice.credit_info.is_credit': true,
                    'invoice.createdAt': { $gte: this.today, $lt: this.tomorrow },
                    'invoice.branch': null
                }
            },
            {
                $lookup: {
                    from: 'customers',
                    localField: 'invoice.customer',
                    foreignField: '_id',
                    as: 'customerInfo'
                }
            },
            {
                $unwind: {
                    path: '$customerInfo',
                    preserveNullAndEmptyArrays: true
                }
            }
        ])

        if (todayCreditPayments.length > 0) {
            const total = todayCreditPayments.reduce((sum, payment) => sum + payment.amount, 0)

            this.transactions.push({
                closure_of: 'credit_payments',
                total,
                items: todayCreditPayments.map(payment => ({
                    _id: payment._id,
                    remission_number: payment.invoice?.remission_number,
                    order_number: payment.invoice?.order_number,
                    invoice_number: payment.invoice?.invoice_number,
                    total: payment.amount,
                    discount: payment.invoice?.discount || 0,
                    subtotal: payment.invoice?.subtotal || 0,
                    payment_method: payment.means_of_payment.name,
                    payment_channel: payment.payment_channel ? {
                        _id: payment.payment_channel._id,
                        name: payment.payment_channel.name
                    } : null,
                    client: payment.customerInfo?.name || 'Cliente no especificado',
                    date: payment.createdAt
                }))
            })
        } else {
            this.transactions.push({
                closure_of: 'credit_payments',
                total: 0,
                items: []
            })
        }
    }

    /**
     * Recopila los abonos a créditos de días anteriores
     * @param {String} company_id - ID de la compañía
     * @param {String} user_id - ID del usuario
     */
    async collectPreviousCreditPayments(company_id, user_id) {
        // Buscar pagos a facturas a crédito donde la factura fue creada antes de hoy
        const previousCreditPayments = await this.invoice_payments_model.aggregate([
            {
                $match: {
                    company: new mongoose.Types.ObjectId(company_id),
                    'registered_by._id': new mongoose.Types.ObjectId(user_id),
                    createdAt: { $gte: this.today, $lt: this.tomorrow },
                    isArchived: false
                }
            },
            {
                $lookup: {
                    from: 'invoices',
                    localField: 'invoice_id',
                    foreignField: '_id',
                    as: 'invoice'
                }
            },
            {
                $unwind: '$invoice'
            },
            {
                $match: {
                    'invoice.credit_info.is_credit': true,
                    'invoice.createdAt': { $lt: this.today },
                    'invoice.sale_context': { $ne: 'branch_cost' }
                }
            },
            {
                $lookup: {
                    from: 'customers',
                    localField: 'invoice.customer',
                    foreignField: '_id',
                    as: 'customerInfo'
                }
            },
            {
                $unwind: {
                    path: '$customerInfo',
                    preserveNullAndEmptyArrays: true
                }
            }
        ])

        if (previousCreditPayments.length > 0) {
            const total = previousCreditPayments.reduce((sum, payment) => sum + payment.amount, 0)

            this.transactions.push({
                closure_of: 'previous_credit_payments',
                total,
                items: previousCreditPayments.map(payment => ({
                    _id: payment._id,
                    remission_number: payment.invoice?.remission_number,
                    order_number: payment.invoice?.order_number,
                    invoice_number: payment.invoice?.invoice_number,
                    total: payment.amount,
                    discount: payment.invoice?.discount || 0,
                    subtotal: payment.invoice?.subtotal || 0,
                    payment_method: payment.means_of_payment.name,
                    payment_channel: payment.payment_channel ? {
                        _id: payment.payment_channel._id,
                        name: payment.payment_channel.name
                    } : null,
                    client: payment.customerInfo?.name || 'Cliente no especificado',
                    date: payment.createdAt
                }))
            })
        } else {
            this.transactions.push({
                closure_of: 'previous_credit_payments',
                total: 0,
                items: []
            })
        }
    }

    /**
     * Recopila los abonos a compras del día
     * @param {String} company_id - ID de la compañía
     * @param {String} user_id - ID del usuario
     */
    async collectPurchasePayments(company_id, user_id) {
        // Buscar pagos a compras del día actual
        const purchasePayments = await this.purchase_payments_model.find({
            company: company_id,
            'registered_by._id': new mongoose.Types.ObjectId(user_id),
            createdAt: { $gte: this.today, $lt: this.tomorrow },
            isArchived: { $ne: true }
        })
            .populate({
                path: 'purchase_id',
                select: 'purchase_number provider',
                populate: {
                    path: 'provider',
                    select: 'name _id'
                }
            })

        if (purchasePayments.length > 0) {
            const total = purchasePayments.reduce((sum, payment) => sum + payment.amount, 0)

            this.transactions.push({
                closure_of: 'purchase_payments',
                total,
                items: purchasePayments.map(payment => ({
                    _id: payment._id,
                    purchase_number: payment.purchase_id?.purchase_number,
                    total: payment.amount,
                    payment_method: payment.means_of_payment.name,
                    payment_channel: payment.payment_channel ? {
                        _id: payment.payment_channel._id,
                        name: payment.payment_channel.name
                    } : null,
                    supplier: payment.purchase_id?.provider?.name || 'Proveedor no especificado',
                    date: payment.createdAt
                }))
            })
        } else {
            this.transactions.push({
                closure_of: 'purchase_payments',
                total: 0,
                items: []
            })
        }
    }

    /**
     * Recopila los gastos variables del día
     * @param {String} company_id - ID de la compañía
     * @param {String} user_id - ID del usuario
     */
    async collectVariableExpenses(company_id, user_id) {
        // Buscar gastos variables del día actual
        const variableExpenses = await this.variable_expense_model.find({
            company: company_id,
            'created_by._id': new mongoose.Types.ObjectId(user_id),
            createdAt: { $gte: this.today, $lt: this.tomorrow },
            isArchived: { $ne: true }
        })

        if (variableExpenses.length > 0) {
            const total = variableExpenses.reduce((sum, expense) => sum + expense.amount, 0)

            this.transactions.push({
                closure_of: 'variable_expenses',
                total,
                items: variableExpenses.map(expense => ({
                    _id: expense._id,
                    expense_concept: expense.concept,
                    total: expense.amount,
                    payment_method: expense.means_of_payment?.name || 'Efectivo',
                    payment_channel: expense.payment_channel ? {
                        _id: expense.payment_channel._id,
                        name: expense.payment_channel.name
                    } : null,
                    description: expense.description,
                    date: expense.createdAt
                }))
            })
        } else {
            this.transactions.push({
                closure_of: 'variable_expenses',
                total: 0,
                items: []
            })
        }
    }

    /**
     * Recopila traslados de caja (movements: transfer) del día, donde el usuario participe como origen o destino
     */
    async collectTransfers(company_id, user_id) {
        const dayMovements = await this.movement_model.find({
            company: company_id,
            createdAt: { $gte: this.today, $lt: this.tomorrow },
            movement_type: 'transfer',
            isArchived: { $ne: true },
            $or: [ { source: user_id }, { target: user_id } ]
        }).select({ amount: 1, createdAt: 1, source: 1, target: 1, movement_type: 1 }).lean()

        if (Array.isArray(dayMovements) && dayMovements.length > 0) {
            const items = dayMovements.map(mv => ({
                _id: mv._id,
                total: mv.amount,
                direction: String(mv.target) === String(user_id) ? 'in' : 'out',
                date: mv.createdAt,
            }))
            const total = items.reduce((acc, it) => acc + (it.direction === 'in' ? it.total : -it.total), 0)

            this.transactions.push({
                closure_of: 'cash_transfers',
                total,
                items,
            })
        } else {
            this.transactions.push({ closure_of: 'cash_transfers', total: 0, items: [] })
        }
    }

    /** Obtiene el balance actual del usuario (buscando en Users o Employees) */
    async getUserOrEmployeeBalance(user_id) {
        const userDoc = await this.users_model.findOne({ _id: user_id }).select({ balance: 1 }).lean()
        if (userDoc) return userDoc.balance || 0
        const empDoc = await this.employees_model.findOne({ _id: user_id }).select({ balance: 1 }).lean()
        return empDoc ? (empDoc.balance || 0) : 0
    }

    /** Obtiene el nombre del usuario/empleado para created_by.name */
    async getUserOrEmployeeName(user_id) {
        // Buscar primero en Users
        const userDoc = await this.users_model.findOne({ _id: user_id }).select({ name: 1, last_name: 1, full_name: 1 }).lean()
        if (userDoc) {
            if (userDoc.full_name && typeof userDoc.full_name === 'string') return userDoc.full_name
            if (userDoc.name && userDoc.last_name) return `${userDoc.name} ${userDoc.last_name}`.trim()
            if (userDoc.name) return userDoc.name
        }

        // Buscar en Employees
        const empDoc = await this.employees_model.findOne({ _id: user_id }).select({ name: 1, last_name: 1, full_name: 1 }).lean()
        if (empDoc) {
            if (empDoc.full_name && typeof empDoc.full_name === 'string') return empDoc.full_name
            if (empDoc.name && empDoc.last_name) return `${empDoc.name} ${empDoc.last_name}`.trim()
            if (empDoc.name) return empDoc.name
        }

        return 'Usuario'
    }

    /** Verifica si hay actividad del usuario en un rango de fechas */
    async hasActivityBetween(company_id, user_id, from, to) {
        const companyOid = new mongoose.Types.ObjectId(company_id)
        const userOid = new mongoose.Types.ObjectId(user_id)
        const [invPay, invCredit, purchPay, varExp, transfers] = await Promise.all([
            this.invoice_payments_model.countDocuments({ company: companyOid, 'registered_by._id': userOid, createdAt: { $gte: from, $lt: to }, isArchived: { $ne: true } }),
            this.invoices_model.countDocuments({ company: companyOid, 'credit_info.created_by._id': userOid, createdAt: { $gte: from, $lt: to }, 'credit_info.is_credit': true, isArchived: false }),
            this.purchase_payments_model.countDocuments({ company: companyOid, 'registered_by._id': userOid, createdAt: { $gte: from, $lt: to }, isArchived: { $ne: true } }),
            this.variable_expense_model.countDocuments({ company: companyOid, 'created_by._id': userOid, createdAt: { $gte: from, $lt: to }, isArchived: { $ne: true } }),
            this.movement_model.countDocuments({ company: companyOid, createdAt: { $gte: from, $lt: to }, movement_type: 'transfer', isArchived: { $ne: true }, $or: [ { source: userOid }, { target: userOid } ] })
        ])
        console.log(`[hasActivityBetween] ${from.toISOString().split('T')[0]} | invPay:${invPay} invCredit:${invCredit} purchPay:${purchPay} varExp:${varExp} transfers:${transfers}`)
        return (invPay + invCredit + purchPay + varExp + transfers) > 0
    }

    /** Genera automáticamente cierres pendientes (días con actividad sin cierre), hasta el día anterior */
    async generatePendingClosures(user_id, company_id, daily_cash_close_id) {
        // Solo aplica si el cierre es para HOY (comparación en UTC para evitar descalces por zona horaria)
        const isCurrentDayClose = this.today && (this.today.toISOString().split('T')[0] === new Date().toISOString().split('T')[0])
        if (!isCurrentDayClose) return

        const companyOid = new mongoose.Types.ObjectId(company_id)
        const userOid = new mongoose.Types.ObjectId(user_id)

        // Último cierre existente ANTERIOR a hoy (para no saltar días pendientes si ya hay cierre de hoy)
        // Buscar todos los cierres anteriores a hoy y tomar el más reciente por createdAt
        const lastClose = await this.daily_cash_close_model.findOne({
            company: companyOid,
            'created_by._id': userOid,
            createdAt: { $lt: new Date(this.today) }
        }).sort({ createdAt: -1 }).lean()

        console.log('[generatePendingClosures] user_id:', user_id, 'company_id:', company_id)
        console.log('[generatePendingClosures] this.today:', this.today)
        console.log('[generatePendingClosures] lastClose:', lastClose ? { _id: lastClose._id, date: lastClose.date, createdAt: lastClose.createdAt } : null)

        // Empezar desde el día posterior al último cierre; si no hay, limitar búsqueda a últimos 30 días
        const endDate = new Date(this.today) // inicio del día actual (UTC 00:00)

        let cursor
        if (lastClose) {
            // Calcular el inicio del día UTC del lastClose.date (ignorar hora para evitar desfases)
            const lcd = new Date(lastClose.date)
            cursor = new Date(Date.UTC(lcd.getUTCFullYear(), lcd.getUTCMonth(), lcd.getUTCDate() + 1, 0, 0, 0, 0))
        } else {
            cursor = new Date(this.today)
            cursor.setUTCDate(cursor.getUTCDate() - 30)
        }

        console.log('[generatePendingClosures] endDate:', endDate, 'cursor inicial:', cursor)

        while (cursor < endDate) {
            const dayStart = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate(), 0, 0, 0, 0))
            const dayEnd = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate(), 23, 59, 59, 999))

            const hasActivity = await this.hasActivityBetween(company_id, user_id, dayStart, dayEnd)
            // Evitar duplicados si ya existe un cierre para ese día
            const existsClose = await this.daily_cash_close_model.exists({ company: companyOid, 'created_by._id': userOid, date: { $gte: dayStart, $lte: dayEnd } })
            console.log('[generatePendingClosures] día:', dayStart.toISOString().split('T')[0], '| hasActivity:', hasActivity, '| existsClose:', !!existsClose)
            if (hasActivity && !existsClose) {
                // Preparar contexto de fechas y recopilar datos
                const backupToday = this.today
                const backupTomorrow = this.tomorrow
                this.today = dayStart
                this.tomorrow = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1, 0, 0, 0, 0))

                this.transactions = []
                await this.collectCashSales(company_id, user_id)
                await this.collectConsignmentSales(company_id, user_id)
                await this.collectCreditSales(company_id, user_id)
                await this.collectCreditPayments(company_id, user_id)
                await this.collectPreviousCreditPayments(company_id, user_id)
                await this.collectPurchasePayments(company_id, user_id)
                await this.collectVariableExpenses(company_id, user_id)
                await this.collectTransfers(company_id, user_id)

                // Para cierres automáticos pendientes, usar medianoche de la fecha especificada
                const dateWithoutTimezone = new Date(dayStart.toISOString().split('T')[0] + 'T00:00:00.000-05:00')
                const creatorName = await this.getUserOrEmployeeName(user_id)
                const creatorBalance = await this.getUserOrEmployeeBalance(user_id)
                await this.daily_cash_close_model.create({
                    company: company_id,
                    created_by: { _id: user_id, name: creatorName, balance: creatorBalance },
                    date: dateWithoutTimezone,
                    status: 'closed',
                    transactions: this.transactions
                })

                // Restaurar
                this.today = backupToday
                this.tomorrow = backupTomorrow
                this.transactions = []
            }

            // Siguiente día (UTC)
            cursor.setUTCDate(cursor.getUTCDate() + 1)
        }
    }

    /**
     * Punto de entrada público para generar cierres pendientes de un empleado desde el controlador
     * @param {Object} payload
     * @param {String} payload.company_id
     * @param {String} payload.employee_id
     * @returns {Promise<{ generated: number }>}
     */
    async generatePendingClosuresForEmployee({ company_id, employee_id }) {
        const HttpError = require('../../../classes/HttpError')
        if (!employee_id) throw new HttpError('El ID del empleado es requerido.', 400)

        // Obtener la compañía real del empleado (puede diferir de la del admin que hace la petición)
        const employeeDoc = await this.employees_model.findById(employee_id).select('company').lean()
        if (!employeeDoc) throw new HttpError('Empleado no encontrado.', 404)
        const effective_company_id = employeeDoc.company.toString()

        // Fijar this.today = inicio del día actual en UTC para que generatePendingClosures funcione
        const todayStr = new Date().toISOString().split('T')[0]
        this.today = new Date(todayStr + 'T00:00:00.000Z')
        this.tomorrow = new Date(todayStr + 'T00:00:00.000Z')
        this.tomorrow.setDate(this.tomorrow.getDate() + 1)
        this.transactions = []

        let generated = 0

        // Obtener cierres existentes antes para comparar cuáles son nuevos
        const closesBefore = await this.daily_cash_close_model.find(
            { company: effective_company_id, 'created_by._id': employee_id },
            { _id: 1, date: 1 }
        ).lean()
        const closeDatesBefore = new Set(closesBefore.map(c => c._id.toString()))

        await this.generatePendingClosures(employee_id, effective_company_id, null)

        // Obtener cierres después para identificar los recién creados
        const closesAfter = await this.daily_cash_close_model.find(
            { company: effective_company_id, 'created_by._id': employee_id },
            { _id: 1, date: 1 }
        ).lean()
        const newCloses = closesAfter.filter(c => !closeDatesBefore.has(c._id.toString()))
        generated = newCloses.length

        // Disparar actualización del cierre total para cada fecha generada
        if (generated > 0) {
            const SaveTotalDailyCashClose = require('../../TotalDailyCashCloseController/clases/SaveTotalDailyCashClose')
            const employeeName = await this.getUserOrEmployeeName(employee_id)
            for (const close of newCloses) {
                try {
                    const closeDateStr = new Date(close.date).toISOString().split('T')[0]
                    const saveTotalClose = new SaveTotalDailyCashClose()
                    await saveTotalClose.exec({
                        company_id: effective_company_id,
                        user_id: employee_id,
                        user_name: employeeName,
                        auto_update: true,
                        target_date: closeDateStr
                    })
                } catch (totalCloseError) {
                    console.error('[GeneratePendingClosures] Error al actualizar cierre total para fecha', close.date, ':', totalCloseError.message)
                }
            }
        }

        return { generated }
    }

    /**
 * Valida si el usuario tiene cierres pendientes de días anteriores
 * @param {String} user_id - ID del usuario
 * @param {String} company_id - ID de la compañía
 * @param {String} daily_cash_close_id - ID del cierre actual (si es una actualización)
 * @throws {HttpError} - Si el usuario tiene cierres pendientes y está intentando crear un cierre para hoy
 */
    async validatePendingClosures() { return true } // deprecado por generatePendingClosures
}
