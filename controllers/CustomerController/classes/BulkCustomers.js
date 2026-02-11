const mongoose = require('mongoose')
const Redis = require('../../../classes/Redis')

module.exports = class BulkCustomers {
    constructor() {
        this.xlsx = require('xlsx')
        this.HttpError = require('../../../classes/HttpError')
        this.customer_model = require('../../../database/models/Customer')
        this.classification_model = require('../../../database/models/CustomerClassification')
        this.isValidObjectId = mongoose.isValidObjectId
        this.valid_fields = {
            "cliente": "name",
            "nombre": "name",
            "razon_social": "business_name",
            "n_de_documento": "document_number",
            "numero_de_documento": "document_number",
            "documento": "document_number",
            "direccion": "address",
            "telefono": "phone_number",
            "n_telefono": "phone_number",
            "tipo_de_negocio": "business_type",
            "tipo_negocio": "business_type",
            "tipo_de_cliente": "customer_type",
            "tipo_cliente": "customer_type",
            "zona": "zone",
        }
    }

    validate(payload) {
        const { z } = require('zod')
        const schema = z.string().base64().min(1, { message: "El archivo es requerido." })
        const { success, error, data } = schema.safeParse(payload)
        if (success === false) throw new this.HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')
        return data
    }

    getData(data) {
        const file_buffer = Buffer.from(data, "base64")
        const workbook = this.xlsx.read(file_buffer, { type: "buffer" })
        const sheet_name = workbook.SheetNames[0]
        const sheet = workbook.Sheets[sheet_name]
        const json_data = this.xlsx.utils.sheet_to_json(sheet, { defval: "" })
        return json_data
    }

    clearFields(collection) {
        let new_collection = []
        let skipped = []
        if (Array.isArray(collection) && collection.length >= 1) {
            for (let i = 0; i < collection.length; i++) {
                let item = collection[i]
                let keys = Object.keys(item)
                let new_object = {}

                for (let key of keys) {
                    const normalize_key = String(key)
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "")
                        .replace(/[^a-zA-Z0-9\s]/g, "")
                        .trim()
                        .replace(/\s+/g, "_")
                        .toLowerCase()

                    const new_key = this.valid_fields[normalize_key]
                    if (new_key) {
                        const value = item[key]
                        new_object[new_key] = (typeof value === 'string') ? value.trim() : value
                    }
                }

                // Solo agregar si tiene nombre
                if (new_object.name && String(new_object.name).trim().length >= 1) {
                    // Normalizar phone_number a string
                    if (new_object.phone_number !== undefined && new_object.phone_number !== null) {
                        new_object.phone_number = String(new_object.phone_number).trim()
                    }
                    // Normalizar document_number a string
                    if (new_object.document_number !== undefined && new_object.document_number !== null) {
                        new_object.document_number = String(new_object.document_number).trim()
                        // Asignar tipo de documento por defecto si tiene número de documento
                        if (new_object.document_number.length > 0) {
                            new_object.type_document_identification = {
                                _id: new mongoose.Types.ObjectId('67812f518cf3efb7f6443fe4'),
                                id: 3,
                                name: 'Cédula de ciudadanía'
                            }
                        }
                    }
                    // Eliminar campos vacíos que son referencias ObjectId
                    for (const refField of ['business_type', 'customer_type', 'zone']) {
                        if (new_object[refField] !== undefined && String(new_object[refField]).trim() === '') {
                            delete new_object[refField]
                        }
                    }
                    // Eliminar cualquier campo con valor vacío
                    for (const key of Object.keys(new_object)) {
                        if (typeof new_object[key] === 'string' && new_object[key].trim() === '' && key !== 'name') {
                            delete new_object[key]
                        }
                    }
                    new_collection.push(new_object)
                } else {
                    skipped.push({ row: i + 2, name: '(vacío)', reason: 'Fila sin nombre de cliente' })
                }
            }
        }
        return { data: new_collection, skipped }
    }

    async findOrCreateClassification(name, type, company_id, user) {
        try {
            if (!name || !company_id) return undefined

            const normalizedName = String(name).trim()
            if (!normalizedName) return undefined

            let classification = await this.classification_model.findOne({
                name: { $regex: new RegExp(`^${normalizedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
                type,
                company: company_id,
                isArchived: false
            })

            if (classification) {
                return classification._id.toString()
            }

            classification = await this.classification_model.create({
                name: normalizedName,
                type,
                company: company_id,
                created_by: user ? {
                    _id: user._id,
                    name: `${user.name || user.full_name || ''}`.trim()
                } : undefined
            })

            return classification._id.toString()
        } catch (error) {
            return undefined
        }
    }

    async resolveReferences(collection, company_id, user) {
        if (!Array.isArray(collection) || collection.length === 0) return collection

        const processedCollection = []
        const cache = { business_type: {}, customer_type: {}, zone: {} }

        for (const item of collection) {
            const processedItem = { ...item }

            for (const field of ['business_type', 'customer_type', 'zone']) {
                if (processedItem[field] && !this.isValidObjectId(processedItem[field])) {
                    const name = processedItem[field]
                    if (!cache[field][name]) {
                        cache[field][name] = await this.findOrCreateClassification(name, field, company_id, user)
                    }
                    if (cache[field][name]) {
                        processedItem[field] = cache[field][name]
                    } else {
                        delete processedItem[field]
                    }
                }
            }

            processedCollection.push(processedItem)
        }

        return processedCollection
    }

    deduplicateByName(collection) {
        const map = new Map()
        const duplicates = []
        for (const item of collection) {
            const key = item.name.toLowerCase().trim()
            const existing = map.get(key)
            if (existing) {
                duplicates.push({ name: item.name, reason: `Nombre duplicado en el archivo (se fusionó con otra fila "${existing.name}")` })
                map.set(key, { ...existing, ...Object.fromEntries(Object.entries(item).filter(([, v]) => v !== undefined && v !== '')) })
            } else {
                map.set(key, item)
            }
        }
        return { data: Array.from(map.values()), duplicates }
    }

    async bulkOps(collection, company_id) {
        try {
            let bulkOps = []
            if (!Array.isArray(collection) || collection.length === 0) return { ops: bulkOps, duplicates: [] }

            // Deduplicar por nombre para evitar errores de clave duplicada
            const { data: deduplicated, duplicates } = this.deduplicateByName(collection)
            collection = deduplicated

            const customerNames = collection.map(item => item.name)
            const existingCustomers = await this.customer_model.find({
                company: company_id,
                name: { $in: customerNames }
            }).lean()

            const existingByNameMap = {}
            existingCustomers.forEach(c => { existingByNameMap[c.name.toLowerCase()] = c })

            let newCustomers = []
            let updateCustomers = []

            collection.forEach(item => {
                const existing = existingByNameMap[item.name.toLowerCase()]
                if (existing) {
                    updateCustomers.push({ item, existingCustomer: existing })
                } else {
                    newCustomers.push(item)
                }
            })

            if (newCustomers.length > 0) {
                const insertOps = newCustomers.map(item => {
                    const document = { ...item, company: company_id }
                    return { insertOne: { document } }
                })
                bulkOps = [...insertOps]
            }

            if (updateCustomers.length > 0) {
                const updateOps = updateCustomers.map(({ item, existingCustomer }) => {
                    const set = {}
                    if (item.name) set.name = item.name
                    if (item.business_name) set.business_name = item.business_name
                    if (item.document_number) set.document_number = item.document_number
                    if (item.address) set.address = item.address
                    if (item.phone_number) set.phone_number = item.phone_number
                    if (item.business_type) set.business_type = item.business_type
                    if (item.customer_type) set.customer_type = item.customer_type
                    if (item.zone) set.zone = item.zone

                    return {
                        updateOne: {
                            filter: { _id: existingCustomer._id },
                            update: { $set: set }
                        }
                    }
                })
                bulkOps = [...bulkOps, ...updateOps]
            }

            return { ops: bulkOps, duplicates }
        } catch (error) {
            throw error
        }
    }

    async bulkWrite(bulkOps) {
        const BATCH_SIZE = 500
        let totalInserted = 0
        let totalModified = 0

        const session = await mongoose.startSession()
        session.startTransaction()
        try {
            for (let i = 0; i < bulkOps.length; i += BATCH_SIZE) {
                const batch = bulkOps.slice(i, i + BATCH_SIZE)
                const result = await this.customer_model.bulkWrite(batch, { session, ordered: false })
                totalInserted += result?.insertedCount || 0
                totalModified += result?.modifiedCount || 0
            }
            await session.commitTransaction()
            return { insertedCount: totalInserted, modifiedCount: totalModified }
        } catch (error) {
            await session.abortTransaction()
            throw error
        } finally {
            await session.endSession()
        }
    }

    async exec(payload) {
        try {
            const { data, company_id, user } = (payload || {})
            const base64 = this.validate(data)
            const raw_collection = this.getData(base64)
            const totalRows = raw_collection.length

            const { data: normalize_data, skipped } = this.clearFields(raw_collection)
            const failed_details = [...skipped]

            if (normalize_data.length === 0) {
                throw new this.HttpError('No se encontraron clientes válidos en el archivo. Verifique que la columna "Cliente" tenga datos.', 400, 'VALIDATION_ERROR')
            }

            const resolvedData = await this.resolveReferences(normalize_data, company_id, user)
            const { ops: bulkOps, duplicates } = await this.bulkOps(resolvedData, company_id)
            failed_details.push(...duplicates)

            if (bulkOps.length === 0) {
                throw new this.HttpError('No se generaron operaciones. Todos los clientes ya existen sin cambios.', 400, 'VALIDATION_ERROR')
            }

            const bulkWrite = await this.bulkWrite(bulkOps)

            try {
                await Redis.delete(`${company_id}:pos_customers`)
            } catch (cacheError) {
                console.error('Error al limpiar el caché de clientes:', cacheError)
            }

            const created = bulkWrite?.insertedCount || 0
            const updated = bulkWrite?.modifiedCount || 0
            const failed = totalRows - created - updated - duplicates.length

            return {
                total: totalRows,
                created,
                updated,
                failed: failed_details.length,
                failed_details
            }
        } catch (error) {
            throw error
        }
    }
}
