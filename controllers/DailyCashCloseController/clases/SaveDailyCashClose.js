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
       
       // Configurar fechas para filtrar transacciones del día actual
       this.today = new Date()
       this.today.setHours(0, 0, 0, 0)
       
       this.tomorrow = new Date(this.today)
       this.tomorrow.setDate(this.tomorrow.getDate() + 1)
       
       console.log(`Fecha inicio: ${this.today.toISOString()}, Fecha fin: ${this.tomorrow.toISOString()}`)
       
       this.transactions = []
    }

    /**
     * Ejecuta el proceso de guardar un cierre de caja diario
     * @param {Object} payload - Datos para el cierre de caja
     * @returns {Promise<Object>} - Cierre de caja guardado
     */
    async exec({ user, company_id, daily_cash_close_id }) {
        try {
            if (!isValidObjectId(company_id)) {
                throw new HttpError('El ID de la compañía no es válido.', 400)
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
            console.log('Iniciando recopilación de datos para el cierre de caja...')
            await this.collectCashSales(company_id)
            await this.collectConsignmentSales(company_id)
            await this.collectCreditSales(company_id)
            await this.collectCreditPayments(company_id)
            await this.collectPreviousCreditPayments(company_id)
            await this.collectPurchasePayments(company_id)
            await this.collectVariableExpenses(company_id)
            
            console.log('Transacciones recopiladas:', JSON.stringify(this.transactions, null, 2))

            // Crear o actualizar el cierre de caja
            let dailyCashClose
            
            if (daily_cash_close_id) {
                // Actualizar cierre existente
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
                dailyCashClose = await this.daily_cash_close_model.create({
                    company: company_id,
                    created_by: {
                        _id: user._id,
                        name: user.name
                    },
                    date: new Date(),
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
     */
    async collectCashSales(company_id) {
        // Buscar pagos de facturas en efectivo del día actual, excluyendo pagos a facturas a crédito
        const cashPayments = await this.invoice_payments_model.aggregate([
            {
                $match: {
                    company: new mongoose.Types.ObjectId(company_id),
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
        
        console.log(`Pagos en efectivo encontrados (excluyendo créditos): ${cashPayments.length}`)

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
     */
    async collectConsignmentSales(company_id) {
        // Buscar pagos de facturas en consignación del día actual
        const consignmentPayments = await this.invoice_payments_model.find({
            company: company_id,
            createdAt: { $gte: this.today, $lt: this.tomorrow },
            'means_of_payment.name': 'Consignación',  // Nombre exacto según el documento
            isArchived: false
        }).populate('invoice_id', 'invoice_number remission_number order_number customer')
        
        console.log(`Pagos en consignación encontrados: ${consignmentPayments.length}`)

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
     */
    async collectCreditSales(company_id) {
        // Buscar facturas a crédito creadas hoy
        const creditInvoices = await this.invoices_model.aggregate([
            {
                $match: {
                    company: new mongoose.Types.ObjectId(company_id),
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
        
        console.log(`Facturas a crédito encontradas: ${creditInvoices.length}`)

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
     */
    async collectCreditPayments(company_id) {
        // Buscar pagos a facturas a crédito donde la factura fue creada hoy
        const todayCreditPayments = await this.invoice_payments_model.aggregate([
            {
                $match: {
                    company: new mongoose.Types.ObjectId(company_id),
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
        
        console.log(`Pagos a crédito del día encontrados: ${todayCreditPayments.length}`)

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
     */
    async collectPreviousCreditPayments(company_id) {
        // Buscar pagos a facturas a crédito donde la factura fue creada antes de hoy
        const previousCreditPayments = await this.invoice_payments_model.aggregate([
            {
                $match: {
                    company: new mongoose.Types.ObjectId(company_id),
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
        
        console.log(`Pagos a crédito anteriores encontrados: ${previousCreditPayments.length}`)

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
     */
    async collectPurchasePayments(company_id) {
        // Buscar pagos a compras del día actual
        const purchasePayments = await this.purchase_payments_model.find({
            company: company_id,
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
        
        console.log(`Pagos a compras encontrados: ${purchasePayments.length}`)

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
     */
    async collectVariableExpenses(company_id) {
        // Buscar gastos variables del día actual
        const variableExpenses = await this.variable_expense_model.find({
            company: company_id,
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
}
