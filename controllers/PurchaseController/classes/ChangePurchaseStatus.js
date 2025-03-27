const HttpError = require('../../../classes/HttpError')

module.exports = class ChangePurchaseStatus {
    constructor() {
        this.purchase_model = require('../../../database/models/Purchase');
        this.mongoose_types = require('mongoose').Types;
        this.GetPurchase = require('./GetPurchase')
        this.purchase = null
    }

    async exec({ purchase_id, company_id }) {
        try {
            if( this.mongoose_types.ObjectId.isValid(purchase_id) === false ) throw new HttpError('El identificador de la compra no es valido.', 400, 'INVALID_ID')
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            const getPurchase = new this.GetPurchase()
            const purchase = await getPurchase.one({ purchase_id, company_id })

            if(  !purchase ) throw new HttpError('La compra no se encuentra registrado.', 404, 'NOT_FOUND')

            const { isArchived } = purchase

            if( isArchived === true ) {
                await this.toRecover({ purchase_id, company_id })
            }else{
                await this.toArchive({ purchase_id, company_id })
            }
            return this.purchase
        } catch (error) {
            throw error
        }
    }
    
    async toArchive({ purchase_id, company_id }) {
        try {
            this.purchase = await this.purchase_model.findOneAndUpdate({
                _id: purchase_id,
                company: company_id
            }, {
                $set: {
                    isArchived: true
                }
            }, { new: true })
            .select(this.selectFields)
            .lean()
        } catch (error) {
            throw error
        }
    }

    async toRecover({ purchase_id, company_id }) { 
        try {
            this.purchase = await this.purchase_model.findOneAndUpdate({
                _id: purchase_id,
                company: company_id
            }, {
                $set: {
                    isArchived: false
                }
            }, { new: true })
            .select(this.selectFields)
            .lean()
        } catch (error) {
            throw error
        }
    }

    selectFields = { updatedAt: 0, company: 0 }
}