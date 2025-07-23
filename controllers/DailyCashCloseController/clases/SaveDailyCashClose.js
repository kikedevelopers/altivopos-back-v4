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
            const dateString = date || new Date().toISOString().split('T')[0];
            console.log('Fecha recibida para cierre:', dateString);
            
            // Crear fechas sin problemas de zona horaria
            this.today = new Date(dateString + 'T00:00:00.000Z');
            this.tomorrow = new Date(dateString + 'T00:00:00.000Z');
            this.tomorrow.setDate(this.tomorrow.getDate() + 1);
            
            console.log('Fecha inicio para filtros:', this.today);
            console.log('Fecha fin para filtros:', this.tomorrow);

            // Verificar si el usuario tiene cierres pendientes de días anteriores
            await this.validatePendingClosures(user._id, company_id, daily_cash_close_id)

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
                // Crear una fecha ISO sin ajuste de zona horaria para evitar problemas
                const dateString = date || new Date().toISOString().split('T')[0];
                const dateWithoutTimezone = new Date(dateString + 'T12:00:00.000Z');
                
                console.log('Fecha para cierre de caja:', dateString);
                console.log('Fecha formateada para guardar:', dateWithoutTimezone);
                
                dailyCashClose = await this.daily_cash_close_model.create({
                    company: company_id,
                    created_by: {
                        _id: user._id,
                        name: user.name
                    },
                    date: dateWithoutTimezone, // Usar fecha sin ajuste de zona horaria
                    status: 'closed',
                    transactions: this.transactions
                })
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
                    'invoice.credit_info.is_credit': { $ne: true } // Excluir facturas a crédito
                }
            },
            {
                $project: {
                    _id: 1,
                    invoice_id: 1,
                    amount: 1,
                    means_of_payment: 1,
                    createdAt: 1,
                    'invoice.remission_number': 1,
                    'invoice.order_number': 1,
                    'invoice.invoice_number': 1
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
                    payment_method: payment.means_of_payment.name,
                    payment_channel: payment.payment_channel ? {
                        _id: payment.payment_channel._id,
                        name: payment.payment_channel.name
                    } : null,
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
        // Buscar pagos de facturas en consignación del día actual
        const consignmentPayments = await this.invoice_payments_model.find({
            company: company_id,
            'registered_by._id': new mongoose.Types.ObjectId(user_id),
            createdAt: { $gte: this.today, $lt: this.tomorrow },
            'means_of_payment.name': 'Consignación',  // Nombre exacto según el documento
            isArchived: false
        }).populate('invoice_id', 'invoice_number remission_number order_number customer')

        if (consignmentPayments.length > 0) {
            const total = consignmentPayments.reduce((sum, payment) => sum + payment.amount, 0)

            this.transactions.push({
                closure_of: 'consignment_sales',
                total,
                items: consignmentPayments.map(payment => ({
                    _id: payment._id,
                    remission_number: payment.invoice_id?.remission_number,
                    order_number: payment.invoice_id?.order_number,
                    invoice_number: payment.invoice_id?.invoice_number,
                    total: payment.amount,
                    payment_method: payment.means_of_payment.name,
                    payment_channel: payment.payment_channel ? {
                        _id: payment.payment_channel._id,
                        name: payment.payment_channel.name
                    } : null,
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
        // Buscar facturas a crédito creadas hoy
        const creditInvoices = await this.invoices_model.aggregate([
            {
                $match: {
                    company: new mongoose.Types.ObjectId(company_id),
                    'created_by._id': new mongoose.Types.ObjectId(user_id),
                    createdAt: { $gte: this.today, $lt: this.tomorrow },
                    'credit_info.is_credit': true,
                    isArchived: false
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
                    'invoice.createdAt': { $gte: this.today, $lt: this.tomorrow }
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
                    'invoice.createdAt': { $lt: this.today }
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
 * Valida si el usuario tiene cierres pendientes de días anteriores
 * @param {String} user_id - ID del usuario
 * @param {String} company_id - ID de la compañía
 * @param {String} daily_cash_close_id - ID del cierre actual (si es una actualización)
 * @throws {HttpError} - Si el usuario tiene cierres pendientes y está intentando crear un cierre para hoy
 */
    async validatePendingClosures(user_id, company_id, daily_cash_close_id) {
        // Verificar si estamos creando un cierre para una fecha anterior o para hoy
        // this.today ya debe estar inicializado en el método exec
        const isCurrentDayClose = this.today && this.today.toDateString() === new Date().toDateString();
        
        // Si no es un cierre para el día actual, permitir la creación sin validaciones adicionales
        // Esto permite crear cierres para fechas anteriores incluso si hay cierres pendientes
        if (!isCurrentDayClose) {
            return;
        }

        // Obtener la fecha de ayer
        const yesterday = new Date(new Date())
        yesterday.setDate(yesterday.getDate() - 1)
        yesterday.setHours(0, 0, 0, 0)

        // Verificar si existe un cierre del día anterior para este usuario
        const yesterdayClose = await this.daily_cash_close_model.findOne({
            company: company_id,
            'created_by._id': user_id,
            date: { $gte: yesterday, $lt: new Date().setHours(0, 0, 0, 0) },
            _id: { $ne: daily_cash_close_id } // Excluir el cierre actual si es una actualización
        })

        // Si no existe un cierre de ayer, verificar si hay transacciones de ayer que requieran cierre
        if (!yesterdayClose) {

            // Verificar si hay facturas creadas ayer por este usuario
            const yesterdayInvoices = await this.invoices_model.findOne({
                company: company_id,
                'created_by._id': user_id,
                createdAt: { $gte: yesterday, $lt: new Date().setHours(0, 0, 0, 0) },
                isArchived: { $ne: true }
            })

            // Verificar si hay pagos de facturas registrados ayer por este usuario
            const yesterdayInvoicePayments = await this.invoice_payments_model.findOne({
                company: company_id,
                'registered_by._id': user_id,
                createdAt: { $gte: yesterday, $lt: new Date().setHours(0, 0, 0, 0) },
                isArchived: { $ne: true }
            })

            // Verificar si hay pagos de compras registrados ayer por este usuario
            const yesterdayPurchasePayments = await this.purchase_payments_model.findOne({
                company: company_id,
                'registered_by._id': user_id,
                createdAt: { $gte: yesterday, $lt: new Date().setHours(0, 0, 0, 0) },
                isArchived: { $ne: true }
            })

            // Verificar si hay gastos variables registrados ayer por este usuario
            const yesterdayExpenses = await this.variable_expense_model.findOne({
                company: company_id,
                'created_by._id': user_id,
                createdAt: { $gte: yesterday, $lt: new Date().setHours(0, 0, 0, 0) },
                isArchived: { $ne: true }
            })

            // Si hay alguna transacción de ayer, el usuario debe hacer el cierre de ayer primero
            // pero solo si está intentando crear un cierre para hoy
            if (yesterdayInvoices || yesterdayInvoicePayments || yesterdayPurchasePayments || yesterdayExpenses) {
                throw new HttpError(
                    'Debes realizar el cierre del día anterior antes de hacer el cierre de hoy.',
                    400
                )
            }
        }
    }
}
