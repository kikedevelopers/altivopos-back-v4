module.exports = class Util {
    constructor(){
        this.country_model = require('../../../database/models/Country');
        this.department_model = require('../../../database/models/Department');
        this.municipality_model = require('../../../database/models/Municipality');
        this.typeDocumentIdentifications_model = require('../../../database/models/TypeDocumentIdentifications');
        this.typeLiability_model = require('../../../database/models/TypeLiability');
        this.typeOrganization_model = require('../../../database/models/TypeOrganization');
        this.typeRegime_model = require('../../../database/models/TypeRegime');
        this.typePaymentsMode_model = require('../../../database/models/TypePaymentsMode');
        this.mongoose_types = require('mongoose').Types;
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this._ = require('lodash');
    }

    getCountries = async ({ country_id }) => { // Obtener listado de países
        try {
            let resp = null
            if( this._.isNumber( parseInt(country_id) ) && this._.isFinite( parseInt(country_id) ) ){
                resp = await this.country_model.findOne({
                    id: parseInt(country_id)
                })
                .lean()
            }else{
                resp = await this.country_model.find({})
                    .lean()
            }
            return resp
        } catch (error) {
            throw error
        }
    }
    
    getDepartments = async ({ country_id, department_id }) => { // Obtener listado de departamentos
        try {
            let resp = null
            if( this._.isNumber( parseInt(department_id) ) && this._.isFinite( parseInt(department_id) ) ){
                resp = await this.department_model.findOne({
                    id: parseInt(department_id)
                })
                .lean()
            }else if( this._.isNumber( parseInt(country_id) ) && this._.isFinite( parseInt(country_id) ) ){
                resp = await this.department_model.find({
                    country_id: parseInt(country_id)
                })
                .lean()
            }else{
                resp = await this.department_model.find({})
                    .lean()
            }
            return resp
        } catch (error) {
            throw error
        }
    }
    
    getMunicipalities = async ({ department_id, municipality_id }) => { // Obtener listado de municipios
        try {
            let resp = null
            if( this._.isNumber( parseInt(municipality_id) ) && this._.isFinite( parseInt(municipality_id) ) ){
                resp = await this.municipality_model.findOne({
                    id: parseInt(municipality_id)
                })
                .lean()
            }else if( this._.isNumber( parseInt(department_id) ) && this._.isFinite( parseInt(department_id) ) ){
                resp = await this.municipality_model.find({
                    department_id: parseInt(department_id)
                })
                .lean()
            }else{
                resp = await this.municipality_model.find({})
                    .lean()
            }
            return resp
        } catch (error) {
            throw error
        }
    }
    
    getTypeDocumentIdentifications = async ({ type_document_identification_id }) => { // Obtener listado de tipos de documento de identidad
        try {
            let resp = null
            if( this._.isNumber( parseInt(type_document_identification_id) ) && this._.isFinite( parseInt(type_document_identification_id) ) ){
                resp = await this.typeDocumentIdentifications_model.findOne({
                    id: parseInt(type_document_identification_id)
                })
                .lean()
            }else{
                resp = await this.typeDocumentIdentifications_model.find({})
                    .lean()
            }
            return resp
        } catch (error) {
            throw error
        }
    }

    getTypeLiabilities = async ({ type_liabilities_id }) => { // Obtener listado de tipos de obligaciones tributarias
        try {
            let resp = null
            if( this._.isNumber( parseInt(type_liabilities_id) ) && this._.isFinite( parseInt(type_liabilities_id) ) ){
                resp = await this.typeLiability_model.findOne({
                    id: parseInt(type_liabilities_id)
                })
                .lean()
            }else{
                resp = await this.typeLiability_model.find({})
                    .lean()
            }
            return resp
        } catch (error) {
            throw error
        }
    }
    
    getTypeOrganizations = async ({ type_organization_id }) => { // Obtener listado de tipos de organización
        try {
            let resp = null
            if( this._.isNumber( parseInt(type_organization_id) ) && this._.isFinite( parseInt(type_organization_id) ) ){
                resp = await this.typeOrganization_model.findOne({
                    id: parseInt(type_organization_id)
                })
                .lean()
            }else{
                resp = await this.typeOrganization_model.find({})
                    .lean()
            }
            return resp
        } catch (error) {
            throw error
        }
    }

    getTypeRegimes = async ({ type_regime_id }) => { // Obtener listado de tipos de regimen
        try {
            let resp = null
            if( this._.isNumber( parseInt(type_regime_id) ) && this._.isFinite( parseInt(type_regime_id) ) ){
                resp = await this.typeRegime_model.findOne({
                    id: parseInt(type_regime_id)
                })
                .lean()
            }else{
                resp = await this.typeRegime_model.find({})
                    .lean()
            }
            return resp
        } catch (error) {
            throw error
        }
    }

    getTypePaymentsMode = async ({ type_payment_id }) => { // Obtener listado de tipos de pago
        try {
            let resp = null
            if( (this.isValidObjectId(type_payment_id) === true) ){
                resp = await this.typePaymentsMode_model.findOne({
                    _id: type_payment_id
                })
                .lean()
            }else{
                resp = await this.typePaymentsMode_model.find({}).lean()
            }
            return resp
        } catch (error) {
            throw error
        }
    }

}