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

            while (this.skip <= 5) {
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
            const maxAttempts = 10

            while (attempts < maxAttempts) {
                // Obtener el último consecutivo
                const { invoice_type } = this.extend_filter || {}
                const last_record = await this.model.findOne({
                    company: company_id,
                    ...this.extend_filter
                }).sort({
                    ...(["remission", "order"].includes(invoice_type) ? { [`${invoice_type}_number`]: -1 } : { createdAt: -1 })
                }).select({ [this.consecutive_field]: 1 }).lean()

                const lastConsecutive = last_record?.[this.consecutive_field] || 0
                const startConsecutive = lastConsecutive + 1
                const endConsecutive = startConsecutive + count - 1

                console.log(`[assignRange] Intento ${attempts + 1}: Validando rango ${startConsecutive}-${endConsecutive} para ${count} productos`)

                // Validar que todo el rango esté disponible
                const existingInRange = await this.model.findOne({
                    company: company_id,
                    [this.consecutive_field]: {
                        $gte: startConsecutive,
                        $lte: endConsecutive
                    }
                }).lean()

                if (!existingInRange) {
                    // El rango completo está disponible
                    console.log(`[assignRange] ✓ Rango ${startConsecutive}-${endConsecutive} disponible`)
                    return startConsecutive
                }

                // Si hay colisión, incrementar el skip y reintentar
                console.log(`[assignRange] ✗ Colisión detectada en consecutivo ${existingInRange[this.consecutive_field]}`)
                this.skip = existingInRange[this.consecutive_field] - lastConsecutive + 1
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

            const last_record = await this.model.findOne({ company: company_id, ...this.extend_filter }).sort({
                ...(["remission", "order"].includes(invoice_type) ? { [`${invoice_type}_number`]: -1 } : { createdAt: -1 })
            }).select({ [this.consecutive_field]: 1 }).lean()
            console.log("🚀 ~ file: C{ company: company_id, ...this.extend_filter }", { company: company_id, ...this.extend_filter }, {
                ...(["remission", "order"].includes(invoice_type) ? { [`${invoice_type}_number`]: -1 } : { createdAt: -1 })
            }, { [this.consecutive_field]: 1 })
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