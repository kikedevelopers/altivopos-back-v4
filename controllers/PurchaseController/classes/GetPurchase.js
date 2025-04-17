const HttpError = require('../../../classes/HttpError')

module.exports = class GetPurchase {
    constructor() {
        this.purchase_model = require('../../../database/models/Purchases');
        this.provider_model = require('../../../database/models/Provider');
        this.model_product = require('../../../database/models/Product')
        this.model_pocket = require('../../../database/models/Pocket')
        this.model_company_pocket = require('../../../database/models/Company')
        this.model_type_payments = require('../../../database/models/TypePaymentsMode')
        this.mongoose_types = require('mongoose').Types;
        this.purchase = null
    }

    async all({ company_id, archived = 0 }) {
        try {
            this.purchase = await this.purchase_model.find({
                company: company_id,
                ...this.isArchived(archived)
            })
                .select(this.selectFields)
                .lean()
            return this.purchase
        } catch (error) {
            throw error
        }
    }
    async one({ purchase_id, company_id, isArchived }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(purchase_id) === false) throw new HttpError('El identificador de la compra no es valido.', 400, 'INVALID_ID')
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            this.purchase = await this.purchase_model.findOne({
                _id: purchase_id,
                company: company_id,
                ...this.isArchived(isArchived)
            })
                .select(this.selectFields)
                .lean()
            return this.purchase
        } catch (error) {
            throw error
        }
    }

    async providers({ company_id, archived = 0 }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            const providers = await this.provider_model.find({
                company: company_id,
                ...this.isArchived(archived)
            })
                .select({
                    _id: 1,
                    name: 1,
                    balance: 1
                })
                .lean()


            return providers
        } catch (error) {
            throw error
        }
    }
    async productsByPurchase({ company_id, archived = 0 }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
            const products = await this.model_product.find({
                company: company_id,
                isCompound: false,
                ...this.isArchived(archived)
            })
                .select({
                    _id: 1,
                    name: 1,
                    stock: 1,
                    cost: 1
                })
                .lean()

            return products
        } catch (error) {
            throw error
        }
    }

    async pocketPurchase({ company_id, archived = 0 }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
            const pockets = await this.model_pocket.find({
                company: company_id,
                ...this.isArchived(archived)
            })
                .select({
                    _id: 1,
                    name: 1,
                    balance: 1
                })
                .lean()

            return pockets
        } catch (error) {
            throw error
        }
    }

    async companyPocket({ company_id, archived = 0 }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            // Find the company by company_id directly
            const company = await this.model_company_pocket.findById(company_id).lean();

            // Create a pocket-like object from the company data
            const companyPocket = {
                _id: company._id,
                name: company.name,
                balance: company.balance,
            };

            return companyPocket;

        } catch (error) {
            throw error;
        }
    }

    async paymentMethods() {
        try {
            const paymentMethods = await this.model_type_payments.find().lean()
            return paymentMethods
        } catch (error) {
            throw error
        }
    }

    async purchaseReport({ company_id, method_payment = 'credit', archived = 0 }) {
        try {
            this.purchase = await this.purchase_model.find({
                company: company_id,
                method_payment: method_payment,
                ...this.isArchived(archived)
            })
                .select(this.selectFields)
                .populate([
                    {
                        path: 'purchase_lines',
                        select: '-updatedAt -company'
                    },
                    {
                        path: 'purchase_payments',
                        select: '-updatedAt -company'
                    },
                    {
                        path: 'provider',
                        select: '-updatedAt -company'
                    }
                ])
                .lean()

            // Calcular el balance para cada compra (total - suma de pagos)
            this.purchase = this.purchase.map(purchase => {
                // Calcular la suma de todos los pagos realizados
                const totalPayments = purchase.purchase_payments?.reduce((sum, payment) => {
                    return sum + (payment.amount || 0);
                }, 0) || 0;

                // Calcular el balance (total - pagos)
                const balance = purchase.total - totalPayments;

                // Retornar la compra con el balance calculado
                return {
                    ...purchase,
                    balance
                };
            });

            return this.purchase
        } catch (error) {
            throw error
        }
    }


    isArchived(value) {
        if ((value === "0") || (value === 0)) return { isArchived: false }
        if ((value === "1") || (value === 1)) return { isArchived: true }
        return {}
    }

    selectFields = { updatedAt: 0, company: 0 }
}
