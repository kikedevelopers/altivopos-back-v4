const mongoose = require('mongoose')

module.exports = class ExportCustomers {
    constructor() {
        this.xlsx = require('xlsx')
        this.HttpError = require('../../../classes/HttpError')
        this.customer_model = require('../../../database/models/Customer')
        this.classification_model = require('../../../database/models/CustomerClassification')
    }

    async exec(payload) {
        try {
            const { company_id } = (payload || {})
            if (!mongoose.Types.ObjectId.isValid(company_id)) {
                throw new this.HttpError('El identificador del negocio no es válido.', 400, 'INVALID_ID')
            }

            const customers = await this.customer_model.find({
                company: company_id,
                isArchived: false
            })
            .select({ name: 1, business_name: 1, document_number: 1, address: 1, phone_number: 1, business_type: 1, customer_type: 1, zone: 1 })
            .sort({ name: 1 })
            .lean()

            // Obtener todas las clasificaciones de la empresa para resolver nombres
            const classificationIds = []
            customers.forEach(c => {
                if (c.business_type) classificationIds.push(c.business_type)
                if (c.customer_type) classificationIds.push(c.customer_type)
                if (c.zone) classificationIds.push(c.zone)
            })

            const classifications = classificationIds.length > 0
                ? await this.classification_model.find({ _id: { $in: classificationIds } }).select({ name: 1 }).lean()
                : []

            const classificationMap = {}
            classifications.forEach(cl => { classificationMap[cl._id.toString()] = cl.name })

            // Construir filas del Excel
            const rows = customers.map(c => ({
                "Dirección": c.address || "",
                "Razón social": c.business_name || "",
                "N° de documento": c.document_number || "",
                "Cliente": c.name || "",
                "Teléfono": c.phone_number || "",
                "Tipo de negocio": c.business_type ? (classificationMap[c.business_type.toString()] || "") : "",
                "Tipo de cliente": c.customer_type ? (classificationMap[c.customer_type.toString()] || "") : "",
                "Zona": c.zone ? (classificationMap[c.zone.toString()] || "") : "",
            }))

            const worksheet = this.xlsx.utils.json_to_sheet(rows)

            // Ajustar ancho de columnas
            worksheet['!cols'] = [
                { wch: 35 }, // Dirección
                { wch: 25 }, // Razón social
                { wch: 20 }, // N° de documento
                { wch: 30 }, // Cliente
                { wch: 15 }, // Teléfono
                { wch: 20 }, // Tipo de negocio
                { wch: 20 }, // Tipo de cliente
                { wch: 20 }, // Zona
            ]

            const workbook = this.xlsx.utils.book_new()
            this.xlsx.utils.book_append_sheet(workbook, worksheet, "Clientes")

            const buffer = this.xlsx.write(workbook, { type: "buffer", bookType: "xlsx" })
            const base64 = buffer.toString("base64")

            return {
                excel: base64,
                filename: `clientes_${Date.now()}.xlsx`,
                total: customers.length
            }
        } catch (error) {
            throw error
        }
    }
}
