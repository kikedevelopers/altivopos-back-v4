const ElectronicBillingCompanyInfo = require('./ElectronicBillingCompanyInfo')

module.exports = class ElectronicCreditNote extends ElectronicBillingCompanyInfo {
    constructor({ company_apidian_token }) {
        super(company_apidian_token)
    }

    #isValidObjectId = require('mongoose').isValidObjectId
    #axios = require('axios')
    #HttpError = require('../../../../classes/HttpError')
    #TYPE_DOCUMENT = 91 // Nota de Credito

    async exec(payload) {
        try {
            let data = this.#format(payload)
            const resolution = await this.getCompanyResolution({ type_document: this.#TYPE_DOCUMENT })

            // For Credit Notes, we might use the same resolution prefix but a different numbering range or logic
            // depending on the provider. Usually, Credit Notes have their own numbering.
            // Assuming getCompanyResolution handles type_document 91 correctly or we reuse the prefix.

            data = {
                ...resolution,
                type_document_id: this.#TYPE_DOCUMENT,
                ...data,
            }
            const invoice_data = await this.#sendCreditNote(data)

            return invoice_data
        } catch (error) {
            throw error
        }
    }

    async #sendCreditNote(invoice) {
        try {
            // Endpoint might be different or same depending on provider API structure
            // Assuming /invoice handles all types or there is a specific /credit-note endpoint
            // Based on ElectronicSaleInvoice, it uses /invoice. Let's assume /invoice can handle type_document_id 91
            // OR check if there is a specific endpoint. Usually it's the same endpoint with different payload.

            const response = await this.#axios.post(`${this.HOST_FACELECT}/invoice`, invoice, {
                headers: {
                    'Authorization': `Bearer ${this.company_apidian_token}`
                }
            })
            const electronic_invoice = (response.data || {})
            const response_dian = (electronic_invoice?.ResponseDian?.Envelope?.Body || {})
            const { IsValid = "" } = (response_dian?.SendBillSyncResponse?.SendBillSyncResult || {})

            if (IsValid === "true") {
                const { cufe = "", QRStr = "", urlinvoicexml = "" } = (electronic_invoice || {})

                // Extract verification URL if present (might differ for CN)
                let verification_url = ""
                if (QRStr) {
                    const invoice_info = QRStr.split("\n")
                    verification_url = invoice_info.at(-1)
                }

                const fac_code = urlinvoicexml ? urlinvoicexml.split(".")[0] : ""

                return {
                    fac_code,
                    cufe, // For CN this is actually CUDE (Código Único de Documento Electrónico) but field name might be same
                    verification_url
                }
            } else {
                throw new this.#HttpError("No se pudo generar la nota de crédito electrónica.")
            }
        } catch (error) {
            throw error
        }
    }

    #schema() {
        const { z } = require('zod')

        return z.object({
            _id: z
                .any()
                .refine((invoice_id) => (this.#isValidObjectId(invoice_id) === true), { message: "El identificador de la nota de crédito es requerido." }),
            customer: z
                .any()
                .transform((customer) => {
                    if (((customer === null) || (customer === undefined))) {
                        return {
                            identification_number: 222222222222,
                            name: "CONSUMIDOR FINAL",
                            merchant_registration: "0000000-00"
                        }
                    }
                    return customer
                }),
            invoice_type: z
                .string()
                .trim()
                .refine((invoice_type) => (invoice_type === "credit_note"), { message: "El tipo de documento debe ser nota de crédito." }),
            total: z
                .number()
                .refine((total) => (total > 0), { message: "El total de la nota de crédito debe ser superior a $ 0." }),
            invoice_lines: z
                .array(z
                    .object({
                        _id: z
                            .any()
                            .refine((line_id) => (this.#isValidObjectId(line_id) === true), { message: "El identificador de la linea es requerido." }),
                        item_id: z
                            .any()
                            .refine((item_id) => (this.#isValidObjectId(item_id) === true), { message: "El identificador del item es requerido." }),
                        name: z
                            .string({ message: "El nombre del item es requerido." })
                            .trim()
                            .min(4, { message: "El nombre del item es muy corto." }),
                        invoiced_quantity: z.number({ message: "La cantidad es requerida" }).refine((invoiced_quantity) => (invoiced_quantity > 0), { message: "La cantidad debe ser superior a 0." }),
                        item_totals: z.object({
                            total: z
                                .number()
                                .refine((total) => (total > 0), { message: "El valor total del item debe ser superior a $ 0" })
                        }),
                    })
                ).min(1, { message: "La nota de crédito no cuenta con items." }),
            billing_reference: z.object({
                invoice_id: z.union([z.string(), z.number()]).optional(),
                cufe: z.string().nullable().optional(),
                issue_date: z.date().or(z.string()),
            }).refine((ref) => ref.cufe || ref.invoice_id, {
                message: "Se requiere CUFE o número de factura en billing_reference"
            }),
            discrepancy_response: z.object({
                correction_concept_id: z.string().min(1, "El concepto de corrección es requerido"),
                description: z.string().min(1, "La descripción de la corrección es requerida")
            })
        })
            .transform((invoice) => {
                const dayjs = require('dayjs')
                const { customer, invoice_lines = [], total, billing_reference, discrepancy_response } = (invoice || {})
                const date = dayjs().tz("America/Bogota").format("YYYY-MM-DD")
                const time = dayjs().tz("America/Bogota").format("hh:mm:ss")

                return {
                    date: date,
                    time: time,
                    sendmail: false, // Usually false for API integrations unless specified
                    customer: customer,
                    payment_form: {
                        payment_form_id: 1, // Contado usually for CN? Or matches original?
                        payment_method_id: 10, // Efectivo? Or matches original?
                        payment_due_date: date,
                        duration_measure: "0"
                    },
                    legal_monetary_totals: {
                        line_extension_amount: String(total),
                        tax_exclusive_amount: "0.00",
                        tax_inclusive_amount: String(total),
                        payable_amount: String(total)
                    },
                    billing_reference: {
                        invoice_document_reference_id: billing_reference.cufe || String(billing_reference.invoice_id),
                        issue_date: dayjs(billing_reference.issue_date).format("YYYY-MM-DD"),
                        uuid: billing_reference.cufe || String(billing_reference.invoice_id)
                    },
                    discrepancy_response: {
                        reference_id: billing_reference.cufe || String(billing_reference.invoice_id),
                        response_code: discrepancy_response.correction_concept_id,
                        description: discrepancy_response.description
                    },
                    invoice_lines: invoice_lines.map((line) => ({
                        unit_measure_id: 70,
                        invoiced_quantity: String(line.invoiced_quantity),
                        line_extension_amount: String(line.item_totals.total),
                        free_of_charge_indicator: false,
                        description: line.name,
                        code: String(line.item_id).slice(-10).toLocaleUpperCase(),
                        type_item_identification_id: 1,
                        price_amount: String(line.item_totals.total),
                        base_quantity: "1"
                    }))

                }
            })
    }

    #format(payload) {
        try {
            const result = this.#schema().safeParse(payload)
            const { success, error, data } = result
            if (success === false) throw new this.#HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }

}
