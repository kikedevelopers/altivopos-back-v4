module.exports = class QueryConstructor {
    constructor({ company_id, product_id, isArchived, compound }){
        this.company_id = company_id;
        this.product_id = product_id;
        this.isArchived = isArchived;
        this.compound = compound;
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
    }

    query(){
        let query = {}
        if( this.isValidObjectId(this.company_id) === false ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

        // Añadir filtro por producto
        if( ((this.product_id !== undefined) && (this.product_id !== null)) ){
            if( this.isValidObjectId() === false ) throw new this.HttpError('El identificador del producto no es valido.', 400, 'INVALID_ID')
            query._id = this.product_id
        }

        query.company = this.company_id

        //Añadir filtro productos compuestos
        if( this.compound !== undefined && this.compound !== null ){
            query.isCompound = ["1", 1, "true", true].includes(this.compound)
            if( query.isCompound === true ) {
                query.$and = query.$and || [];
                query.$and.push({
                    $or: [
                        { recipes: { $exists: false } },
                        { $expr: { $gte: [{ $size: "$recipes" }, 1] } }
                    ]
                });
            }
        }


        //Añadir filtro archivado
        if( this.isArchived !== undefined && this.isArchived !== null ){
            query.isArchived = ["1", 1, "true", true].includes(this.isArchived)
        }

        return query
    }
}