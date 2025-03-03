module.exports = class Validation {
    constructor(){}
    
    static metadataTransform(data){
        const { user, company_id } = (data || {})
        
        if( Boolean(data?.company_id) === true ){
            data.company = company_id
        }

        if( Boolean(data?.user?._id) === true ){
            data.created_by = {
                _id: user._id,
                name: `${user.name} ${(user?.last_name || "")}`.trim()
            }
        }

        delete data.user
        delete data.company_id

        return { ...((data || {})) }
    }

    static oid (objectId, message="El identificador no es valido."){
        const isValidObjectId = require('mongoose').isValidObjectId
        if( (isValidObjectId(objectId) === true) ){
            return objectId
        }else{
            throw message
        }
    }

    static isNumber(value){
        const _ = require('lodash')
        return ((!_.isNumber(value) || _.isNaN(value) || !_.isFinite(value)) === true) ? false : true
    }
}