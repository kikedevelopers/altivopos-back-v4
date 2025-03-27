

const HttpError = require('../../../classes/HttpError')


module.exports = class GetPurchase {
    constructor() {
        this.purchase_model = require('../../../database/models/Purchases');
        this.mongoose_types = require('mongoose').Types;
        this.purchase = null
    }

    async all({ company_id, archived=0 }) {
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

    isArchived(value){
        if( (value === "0") || (value === 0) ) return {isArchived: false}
        if( (value === "1") || (value === 1) ) return {isArchived: true}
        return {}
    }

    selectFields = { updatedAt: 0, company: 0 }
}