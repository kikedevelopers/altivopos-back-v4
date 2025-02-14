module.exports = class UpdateProduct {
    constructor(){
        this.model_product = require('../../../database/models/Product');
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.getEnv = require('../../../utils/getEnv');
    }

    async exec(payload={}){
        const  session = await require('mongoose').startSession()
        await session.startTransaction();

        try {
            const { product_id, name, description, stock, min_stock, skucode, barcode, cost, prices, recipes, isCompound, category, company_id } = (payload || {})

            // Actualizar producto
            const result = await this.model_product.findOneAndUpdate({ _id: product_id, company: company_id },{
                $set: { name, description, stock, min_stock, skucode, barcode, cost, prices, recipes, isCompound, category }
            }, { new: true, session })
            if( this.isValidObjectId(result?._id) === false ) throw new this.HttpError('Error al actualizar el producto.', 404, 'UNFINISHED_OPERATION')

            await session.commitTransaction();
            return result
        } catch (error) {
            await session.abortTransaction()
            throw error
        } finally {
            await session.endSession()
        }
    }
}