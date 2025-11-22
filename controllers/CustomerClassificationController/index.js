const HttpError = require('../../classes/HttpError')
const CustomerClassification = require('../../database/models/CustomerClassification')
const { isValidObjectId } = require('mongoose')

module.exports = {
    list: async ({ company_id, type, include_archived = false, q = '' }) => {
        try {
            if (!type) throw new HttpError('El tipo es requerido.', 400, 'VALIDATION_ERROR')
            const filter = {
                company: company_id,
                type,
                ...(include_archived ? {} : { isArchived: false }),
                ...(q ? { name: { $regex: q, $options: 'i' } } : {}),
            }
            const items = await CustomerClassification.find(filter).sort({ name: 1 }).lean()
            return items
        } catch (error) { throw error }
    },

    create: async ({ company_id, user, name, type }) => {
        try {
            if (!name || !type) throw new HttpError('Nombre y tipo son requeridos.', 400, 'VALIDATION_ERROR')
            const item = await CustomerClassification.create({
                name: name.trim(),
                type,
                company: company_id,
                created_by: { _id: user._id, name: (user.full_name || user.name) }
            })
            return item
        } catch (error) { throw error }
    },

    update: async ({ company_id, id, name }) => {
        try {
            if (!isValidObjectId(id)) throw new HttpError('Identificador inválido.', 400, 'VALIDATION_ERROR')
            const item = await CustomerClassification.findOneAndUpdate(
                { _id: id, company: company_id },
                { $set: { name: name?.trim() } },
                { new: true }
            ).lean()
            if (!item) throw new HttpError('No encontrado.', 404, 'NOT_FOUND')
            return item
        } catch (error) { throw error }
    },

    toggleArchive: async ({ company_id, id }) => {
        try {
            if (!isValidObjectId(id)) throw new HttpError('Identificador inválido.', 400, 'VALIDATION_ERROR')
            const current = await CustomerClassification.findOne({ _id: id, company: company_id })
            if (!current) throw new HttpError('No encontrado.', 404, 'NOT_FOUND')
            current.isArchived = !current.isArchived
            await current.save()
            return current.toObject()
        } catch (error) { throw error }
    }
}
