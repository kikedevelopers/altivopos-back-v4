const dayjs = require('dayjs')

module.exports = class QueryConstructor {
    constructor({
        _id,
        company_id = undefined,
        is_archived,
        date_range={
            min_date: null,
            max_date: null,
        }
    }){
        this._id = _id
        this.company_id = company_id
        this.is_archived = is_archived
        this.date_range = date_range
    }

    #Validation = require('../classes/Validation')
    #Time = require('../classes/Time')
    #HttpError = require('../classes/HttpError')
    #isValidObjectId = require('mongoose').isValidObjectId

    exec(){
        const company_oid = this.#Validation.oid(this.company_id, "El identificador del negocio no es valido.")

        let query = {
            ...this.#oid(),
            company: company_oid,
            ...this.#isArchived(),
            ...this.#dateRangeQuery()
        }

        return query
    }

    static selectField(field, default_select){
        const isValidDataFields = ((typeof field === "string") && (field.trim() !== ""))
        if( isValidDataFields === false ) return default_select

        const fields = field.split("&")

        if( (fields.length <= 0) ) return default_select

        return fields.reduce((acc, key) => ({...acc, [key]: 1 }), {})
    }

    #oid(){
        if( this.#isValidObjectId(this._id) === true ){
            const q_oid = this.#Validation.oid(this._id, "El identificador principal de la consulta no es valido.")
            return {_id: q_oid}
        }
    }

    #dateRangeQuery(){
        try {
            const date_range = this.date_range
            if( ((date_range?.min_date !== null) && (date_range?.min_date !== undefined)) && ((date_range?.max_date !== null) && (date_range?.max_date !== undefined)) ){

                const isValidMinDate = this.#Time.use(date_range.min_date).isValid()
                const isValidMaxDate = this.#Time.use(date_range.max_date).isValid()

                if( isValidMinDate === false ) throw new this.#HttpError(400, "La fecha minima no es valida.")

                if( isValidMaxDate === false ) throw new this.#HttpError(400, "La fecha maxima no es valida.")

                return {
                    createdAt: {
                        $gte: this.#Time.use(date_range.min_date).startOf('day').toDate(),
                        $lte: this.#Time.use(date_range.max_date).endOf('day').toDate()
                    }
                }
            }

        } catch (error) {
            throw error
        }
        

    }

    #isArchived(){
        if( this.is_archived !== null && this.is_archived !== undefined ){
            if( typeof this.is_archived !== 'boolean' ) throw new this.#HttpError(400, "El estado de archivado no es valido.")
            return { isArchived: this.is_archived }
        }
    }
}