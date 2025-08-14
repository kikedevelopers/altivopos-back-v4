const getEnv = 

module.exports = class ElectronicBillingCompanyInfo {

    constructor(company_apidian_token){
        this.company_apidian_token = company_apidian_token
    }

    #axios = require('axios')
    #getEnv = require('../../../../utils/getEnv')
    #SequelizeModel = require('../../../../database/mysql/models/SequelizeModel')
    #HttpError = require('../../../../classes/HttpError')
    #UserModel = this.#SequelizeModel("users")
    #CompanyModel = this.#SequelizeModel("companies")
    #ResolutionsModel = this.#SequelizeModel("resolutions")
    #SoftwareModel = this.#SequelizeModel("software")

    HOST_FACELECT = this.#getEnv('HOST_FACELECT')


    async getElectronicBillingUser(){
        try {
            this.#UserModel.hasOne(this.#CompanyModel, { foreignKey: 'user_id' });
            this.#CompanyModel.belongsTo(this.#UserModel, { foreignKey: 'user_id' });

            this.#CompanyModel.hasMany(this.#SoftwareModel, { 
                foreignKey: 'company_id',
                sourceKey: 'id'
            });
            
            this.#SoftwareModel.belongsTo(this.#CompanyModel, { 
                foreignKey: 'company_id',
                targetKey: 'id'
            });

            this.#CompanyModel.hasMany(this.#ResolutionsModel, {
                foreignKey: 'company_id',
                sourceKey: 'id'
            });
            this.#ResolutionsModel.belongsTo(this.#CompanyModel, {
                foreignKey: 'company_id',
                targetKey: 'id'
            });

            const data = await this.#UserModel.findOne({
                where: {
                    api_token: this.company_apidian_token
                },
                attributes: {
                    include: ["name", "email"],
                },
                include: [
                    {
                        model: this.#CompanyModel,
                        attributes: ["identification_number", "dv", "type_document_identification_id", "address", "phone", "type_environment_id"],
                        include: [
                            {
                                model: this.#SoftwareModel,
                                attributes: ["identifier"],
                                required: false
                            },
                            // {
                            //     model: this.#ResolutionsModel,
                            //     attributes: ["resolution", "prefix"],
                            //     required: false
                            // }
                        ]
                    }
                ]
            })

            return data
        } catch (error) {
            throw error
        }
    }

    async getCompanyResolution({ type_document }){
        try {
            const electronic_biller = await this.getElectronicBillingUser()
            const type_environment = electronic_biller['company.type_environment_id'] // 0: test, 1: production

            if( type_environment === 0 ){

            }else if( (type_environment === 1) ){
                const software_identifier = electronic_biller['company.software.identifier'] || ""
                
                if( (software_identifier.trim() === "") ) throw new this.#HttpError("El identificador del software no se encuentra registrado para este modo de facturación.")
                const payload = { IDSoftware: software_identifier }
                const numerical_range = await this.#axios.post(`${this.HOST_FACELECT}/numbering-range`, payload, {
                    headers: {
                        'Authorization': `Bearer ${this.company_apidian_token}`
                    }
                })
                const number_range = numerical_range.data?.ResponseDian?.Envelope?.Body?.GetNumberingRangeResponse?.GetNumberingRangeResult?.ResponseList?.NumberRangeResponse || null
                if( ((number_range === null) || (number_range === undefined)) ) throw new this.#HttpError("No se encontró un rango numérico para este modo de facturación de esta compañía.")
                
                const consecutive = await this.getNextConsecutive({
                    prefix: number_range["Prefix"],
                    type_document
                })

                return {
                    number: consecutive,
                    prefix: number_range["Prefix"],
                    resolution_number: number_range["ResolutionNumber"],
                }

            }else{
                throw new this.#HttpError("El ambiente de facturación electronica configurado no es valido o no existe.")
            }

        } catch (error) {
            throw error
        }
    }

    async getNextConsecutive({ type_document, prefix }){
        try {
            const payload = { type_document_id: type_document, prefix }
            const next_consecutive = await this.#axios.post(`${this.HOST_FACELECT}/next-consecutive`, payload, {
                headers: {
                    'Authorization': `Bearer ${this.company_apidian_token}`
                }
            })
            const { success=false, number } = next_consecutive.data || {}
            if( (success === true) ) {
                return number
            }
            throw new this.#HttpError("No se encontró un consecutivo disponible para la facturación electronica.")
        } catch (error) {
            throw error
        }
    }
}