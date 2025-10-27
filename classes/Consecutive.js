module.exports = class Consecutive {
    constructor({ mongoose_model, consecutive_field = "consecutive", extend_filter = {} }) {
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.model = mongoose_model;
        this.HttpError = require('./HttpError');
        this.company_id = "";
        this.skip = 1
        this.consecutive_field = consecutive_field;
        this.extend_filter = extend_filter
    }

    async assign(company_id) {
        try {
            if (this.isValidObjectId(company_id) === false) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            this.company_id = company_id

            while (this.skip <= 7) {
                const consecutive = await this.get()
                const isValid = await this.validateConsecutive(consecutive)
                if (isValid === true) {
                    return consecutive
                } else {
                    this.skip += 1
                }
            }
            throw new this.HttpError('No se pudo asignar el consecutivo, limite de intentos alcanzado.', 500, 'UNFINISHED_OPERATION')
        } catch (error) {
            throw error
        }
    }

     /**
     * Asigna un rango de consecutivos validando que todos estén disponibles
     * @param {string} company_id - ID de la compañía
     * @param {number} count - Cantidad de consecutivos a reservar
     * @returns {Promise<number>} - Consecutivo inicial del rango
     */
    async assignRange(company_id, count) {
        try {
            if (this.isValidObjectId(company_id) === false) {
                throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
            }

            if (!count || count < 1) {
                throw new this.HttpError('La cantidad de consecutivos debe ser mayor a 0.', 400, 'INVALID_COUNT')
            }

            this.company_id = company_id

            let attempts = 0
            const maxAttempts = 20 // Aumentado de 10 a 20 para rangos grandes
            let startFrom = 0 // Punto de inicio para buscar el siguiente rango

            while (attempts < maxAttempts) {
                // CORRECCIÓN 1: Ordenar por consecutive, NO por createdAt
                const last_record = await this.model.findOne({
                    company: company_id,
                    ...this.extend_filter,
                    [this.consecutive_field]: { $gte: startFrom } // Buscar desde el punto de inicio
                }).sort({ 
                    [this.consecutive_field]: -1 // ORDENAR POR EL CAMPO CONSECUTIVE
                }).select({ [this.consecutive_field]: 1 }).lean()

                const lastConsecutive = last_record?.[this.consecutive_field] || 0
                const startConsecutive = Math.max(lastConsecutive + 1, startFrom)
                const endConsecutive = startConsecutive + count - 1

                console.log(`[assignRange] Intento ${attempts + 1}: Validando rango ${startConsecutive}-${endConsecutive} (${count} productos)`)

                // Validar que todo el rango esté disponible
                const existingInRange = await this.model.findOne({
                    company: company_id,
                    [this.consecutive_field]: {
                        $gte: startConsecutive,
                        $lte: endConsecutive
                    }
                }).sort({ [this.consecutive_field]: 1 }).lean()

                if (!existingInRange) {
                    // El rango completo está disponible
                    console.log(`[assignRange] ✓ Rango ${startConsecutive}-${endConsecutive} disponible`)
                    return startConsecutive
                }

                // CORRECCIÓN 2: Si hay colisión, buscar desde DESPUÉS del consecutivo que causó la colisión
                console.log(`[assignRange] ✗ Colisión en consecutivo ${existingInRange[this.consecutive_field]}, buscando siguiente rango...`)
                startFrom = existingInRange[this.consecutive_field] + 1
                attempts++
            }

            throw new this.HttpError(
                `No se pudo asignar el rango de ${count} consecutivos después de ${maxAttempts} intentos.`,
                500,
                'UNFINISHED_OPERATION'
            )
        } catch (error) {
            throw error
        }
    }

    async get() {
        try {
            const company_id = this.company_id
            const skip = this.skip
            const { invoice_type } = this.extend_filter || {}

            // Para documentos con invoice_type específico (remission/order) usar su número;
            // para el resto (ej. Product) ordenar por el propio campo consecutivo
            const sort = (["remission", "order"].includes(invoice_type))
                ? { [`${invoice_type}_number`]: -1 }
                : { [this.consecutive_field]: -1 };

            const last_record = await this.model
                .findOne({ company: company_id, ...this.extend_filter })
                .sort(sort)
                .select({ [this.consecutive_field]: 1 })
                .lean()

            const data = (last_record || {})
            const consecutive = data[this.consecutive_field]

            if (Boolean(consecutive)) {
                return (consecutive + skip)
            } else {
                return 1
            }
        } catch (error) {
            throw error
        }
    }

    async validateConsecutive(consecutive) {
        try {
            const company_id = this.company_id
            const itExist = await this.model.findOne({ company: company_id, [this.consecutive_field]: consecutive }).lean()
            return !Boolean(itExist?._id)
        } catch (error) {
            throw error
        }
    }
}