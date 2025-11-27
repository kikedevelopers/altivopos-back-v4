module.exports = class FindCompany {
    constructor(props) {
        const { company_id } = (props || {});
        this.company_id = company_id;
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.model_company = require('../../../database/models/Company');
        this.model_company_config = require('../../../database/models/CompanyConfig');
    }
    
    #Validation = require('../../../classes/Validation')
    #QueryConstructor = require('../../../classes/QueryConstructor')
    #model_movement = require('../../../database/models/Movement')

    async getConfig(company_id){
        try {
            const company_oid = this.#company_oid(company_id);
            const config = await this.model_company_config.findOne({ company: company_oid })
                .select({ updatedAt: 0, })
                .populate({ path: 'company', select: { name: 1 } })
                .populate({ path: 'pos' })
                .lean()
            return config
        } catch (error) {
            throw error
        }
    }

    async getInfoAndCashFlow({ company_id, min_date, max_date }){
        try {
            const company_oid = this.#Validation.oid(company_id, 'Identificador del negocio invalido.')

            const company = await this.model_company.findOne({ _id: company_oid })
               .select({ name: 1, balance: 1 })
               .lean()

            company.business_name = company.name 
            company.name = "Caja principal"

            const movement_query = new this.#QueryConstructor({
                company_id,
                date_range: { min_date, max_date }
            }).exec()

            const movements = await this.#model_movement.find({
                ...movement_query,
                $or: [
                    {target: company_oid},
                    {source: company_oid},
                ]
            })
            .populate({ path: 'target', select: { name: 1, _id: 1 } })
            .populate({ path: 'source', select: { name: 1, _id: 1 } })
            .select({ target: 1, target_entity: 1, movement_type: 1, amount: 1, source: 1, source_entity: 1, isArchived: 1, created_by: 1, createdAt: 1 })
            .sort({ createdAt: -1 })
            .lean()

            movements.forEach(movement => {
                if( (movement?.movement_type === "variable_expense") ) movement.target.name = "Gasto variable"
                const target_id = movement?.target?._id
                movement.is_income = company._id.equals(target_id)
                // Para notas de crédito (devolución al cliente), mostrar siempre como salida
                if (movement?.movement_type === 'customer_refund') {
                    movement.is_income = false
                }
                delete movement.target_entity
                delete movement.source_entity
            })

            company.movements = movements

            return company
        } catch (error) {
            throw error
        }
    }

    #company_oid(company_id) {
        const company_oid = this.company_id || company_id
        if( this.isValidObjectId(company_oid) === false ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
        return company_oid
    }
}