module.exports = class Restaurant {
    constructor() { }

    static async saveOrder(payload) {
        try {
            const Order = require('./Order')
            const order = new Order()
            return await order.save(payload)
        } catch (error) {
            throw error
        }
    }

    static async updateOrder(payload) {
        try {
            const Order = require('./Order')
            const order = new Order()
            return await order.update(payload)
        } catch (error) {
            throw error
        }
    }

    static async closeOrder(payload) {
        const redis = require('../../../../classes/Redis')
        const HttpError = require('../../../../classes/HttpError')
        const {
            order_id,
            company_id,
            amount = 0,
            tip = 0,
            is_credit = false,
            expiration_date,
            returned = 0,
            observations = "",
            ...data
        } = (payload || {})
        const REDIS_KEY_ORDER_DATA = `REDIS_KEY_ORDER_DATA:${order_id}:${company_id}`
        try {
            // start close order
            const Order = require('./Order')
            const order = new Order()

            // VALIDAR LÍMITE DE CRÉDITO ANTES DE CONVERTIR A REMISIÓN
            if (is_credit === true) {
                if (!expiration_date) {
                    throw new HttpError('La fecha de vencimiento es requerida para ventas a crédito', 400, 'MISSING_EXPIRATION_DATE');
                }

                // Obtener la información de la orden para verificar si tiene cliente
                const orderData = await Order.getOne({ order_id, company_id })
                if (!orderData?.customer) {
                    throw new HttpError('No se puede realizar una venta a crédito sin un cliente asociado', 400, 'MISSING_CUSTOMER_FOR_CREDIT')
                }

                const customer = orderData.customer;
                const orderBalance = orderData.total || orderData.subtotal || 0;

                // Obtener configuración de la empresa para validación de crédito
                const CompanyConfig = require('../../../../database/models/CompanyConfig');
                const companyConfig = await CompanyConfig.findOne({ company: company_id })
                    .select({ enforce_customer_credit: 1 })
                    .lean();
                const enforceCustomerCredit = companyConfig?.enforce_customer_credit !== false;

                // Validaciones de crédito por cliente
                if (enforceCustomerCredit && customer?._id) {
                    if (!customer.has_credit_enabled) {
                        throw new HttpError(
                            'El cliente seleccionado no tiene crédito habilitado.',
                            400,
                            'CUSTOMER_CREDIT_DISABLED'
                        );
                    }

                    // Calcular la deuda real del cliente desde las facturas a crédito pendientes
                    const Invoices = require('../../../../database/models/Invoices');
                    const Validation = require('../../../../classes/Validation');
                    const creditInvoices = await Invoices.aggregate([
                        {
                            $match: {
                                customer: customer._id,
                                company: Validation.oid(company_id),
                                invoice_type: 'remission',
                                'credit_info.is_credit': true,
                                isArchived: false,
                                balance: { $gt: 0 }
                            }
                        },
                        {
                            $group: {
                                _id: null,
                                total_pending: { $sum: '$balance' }
                            }
                        }
                    ]);

                    const currentDebt = creditInvoices[0]?.total_pending || 0;
                    const newDebt = currentDebt + orderBalance;
                    const creditLimit = customer.credit_limit || 0;

                    if (newDebt > creditLimit) {
                        throw new HttpError(
                            `El cliente excedería su límite de crédito. Límite: $${creditLimit.toLocaleString()}, Deuda actual: $${currentDebt.toLocaleString()}, Nueva deuda: $${newDebt.toLocaleString()}`,
                            400,
                            'CREDIT_LIMIT_EXCEEDED'
                        );
                    }
                }
            }

            // Guardar propina si existe
            if (tip > 0) {
                await Order.updateTip({ order_id, company_id, tip })
            }

            // Cerrar la orden (solo si las validaciones pasaron)
            await order.closeOrder({ order_id, company_id, observations }, { REDIS_KEY_ORDER_DATA })
            // end close order

            const exist_order_data = await redis.exists(REDIS_KEY_ORDER_DATA)

            // start register payment(s)
            const payments = Array.isArray((data || {}).payments) ? data.payments : []
            const can_process_multi = (payments.length > 0) && (is_credit === false)
            const can_process_single = (payments.length === 0) && (amount > 0)

            if (can_process_multi) {
                const Movement = require('../../../MovementsController/classes')
                const movement = new Movement()
                for (const p of payments) {
                    const { means_of_payment, payment_channel, amount: p_amount } = (p || {})
                    if (p_amount && p_amount > 0 && means_of_payment) {
                        await movement.registerPaymentPosInvoice({
                            means_of_payment,
                            payment_channel,
                            amount: p_amount,
                            invoice_id: order_id,
                            company_id,
                            user: data?.user,
                        }, {
                            use_redis: exist_order_data,
                            REDIS_KEY_ORDER_DATA,
                        })
                    }
                }
            } else if (can_process_single) {
                const Movement = require('../../../MovementsController/classes')
                const movement = new Movement()
                await movement.registerPaymentPosInvoice({ ...data, amount, returned, invoice_id: order_id, company_id }, {
                    use_redis: exist_order_data,
                    REDIS_KEY_ORDER_DATA,
                })
            }
            // end register payment(s)

            // Procesar crédito si se requiere (la validación de límite ya se hizo antes de convertir a remisión)
            if (is_credit === true) {
                const Remission = require('./Remission')
                await Remission.assignCreditDueDate({
                    invoice_id: order_id,
                    company_id,
                    expiration_date,
                    user: data.user || {}
                });

                // Actualizar la información en Redis para reflejar los cambios de crédito
                let order_data = await redis.get(REDIS_KEY_ORDER_DATA)
                if (order_data) {
                    // Actualizar la información de crédito en el objeto de Redis
                    order_data.credit_info = {
                        is_credit: true,
                        expiration_date: expiration_date
                    };
                    // Guardar los cambios en Redis
                    await redis.set(REDIS_KEY_ORDER_DATA, order_data, 300)
                }
            }
            const order_data = await redis.get(REDIS_KEY_ORDER_DATA)
            
            return order_data
        } catch (error) {
            throw error
        } finally {
            await redis.delete(REDIS_KEY_ORDER_DATA)
        }
    }

    static async archiveOrder(payload) {
        try {
            const ArchiveOrder = require('./Order/ArchiveOrder')
            const archiveOrder = new ArchiveOrder()
            return await archiveOrder.exec(payload)
        } catch (error) {
            throw error
        }
    }

    static async getRestaurantOrders(payload) {
        try {
            const Order = require('./Order')
            return await Order.getRestaurantOrders(payload)
        } catch (error) {
            throw error
        }
    }

    static async getOrders(payload) {
        try {
            const Order = require('./Order')
            return await Order.getOrders(payload)
        } catch (error) {
            throw error
        }
    }

    static async getOrder(payload) {
        try {
            const Order = require('./Order')
            return await Order.getOne(payload)
        } catch (error) {
            throw error
        }
    }

    static async getRemissionById(payload) {
        try {
            const Order = require('./Order')
            return await Order.getRemissionById(payload)
        } catch (error) {
            throw error
        }
    }

    static async findAllTables(payload) {
        try {
            const Table = require('./Tables')
            let tables = await Table.findAll(payload)
            return tables
        } catch (error) {
            throw error
        }
    }

    static async findTable(payload) {
        try {
            const Table = require('./Tables')
            let tables = await Table.findOne(payload)
            return tables
        } catch (error) {
            throw error
        }
    }

    static async findAllTableCategories(payload) {
        try {
            const Table = require('./Tables')
            let categories = await Table.findAllCategories(payload)
            return categories
        } catch (error) {
            throw error
        }
    }

    static async findTableCategory(payload) {
        try {
            const Table = require('./Tables')
            let category = await Table.findOneCategory(payload)
            return category
        } catch (error) {
            throw error
        }
    }

    static async saveTable(payload) {
        try {
            const Table = require('./Tables')
            let table = null
            if ((Boolean(payload?.table_id) === false)) {
                table = await Table.save(payload)
            } else {
                table = await Table.update(payload)
            }
            return table
        } catch (error) {
            throw error
        }
    }

    static async saveTableCategory(payload) {
        try {
            const Table = require('./Tables')
            let table = null
            if ((Boolean(payload?.table_category_id) === false)) {
                table = await Table.saveCategory(payload)
            } else {
                table = await Table.updateCategory(payload)
            }
            return table
        } catch (error) {
            throw error
        }
    }

    static async saveFoodStation(payload) {
        try {
            const FoodStations = require('./FoodStations')
            const foodStations = new FoodStations()
            return await foodStations.save(payload)
        } catch (error) {
            throw error
        }
    }

    static async getAllFoodStations(payload) {
        try {
            const FoodStations = require('./FoodStations')
            return await FoodStations.get(payload)
        } catch (error) {
            throw error
        }
    }
}