const ElectronicBillingCompanyInfo = require('./ElectronicBillingCompanyInfo')

module.exports = class ElectronicSaleInvoice extends ElectronicBillingCompanyInfo {
    constructor({ company_apidian_token }) {
        super(company_apidian_token)
    }

    #isValidObjectId = require('mongoose').isValidObjectId
    #axios = require('axios')
    #HttpError = require('../../../../classes/HttpError')
    #TYPE_DOCUMENT = 1 // Factura de venta electronica

    async exec(payload) {
        try {
            let data = this.#format(payload)
            const resolution = await this.getCompanyResolution({ type_document: this.#TYPE_DOCUMENT })
            data = {
                ...resolution,
                type_document_id: this.#TYPE_DOCUMENT,
                ...data,
            }
            const invoice_data = await this.#sendInvoice(data)

            return invoice_data
        } catch (error) {
            throw error
        }
    }

    async #sendInvoice(invoice) {
        try {
            console.log("invoice___>", invoice)
            const response = await this.#axios.post(`${this.HOST_FACELECT}/invoice`, invoice, {
                headers: {
                    'Authorization': `Bearer ${this.company_apidian_token}`
                }
            })
            const electronic_invoice = (response.data || {})
            const response_dian = (electronic_invoice?.ResponseDian?.Envelope?.Body || {})
            const { IsValid="" } = (response_dian?.SendBillSyncResponse?.SendBillSyncResult || {})
            console.log("------>", response_dian?.SendBillSyncResponse)
            console.log("------>", response_dian?.SendBillSyncResponse?.SendBillSyncResult)
            if( IsValid === "true" ){
                const { cufe="", QRStr="", urlinvoicexml="" } = (electronic_invoice || {})
                
                const invoice_info = QRStr.split("\n")
                const verification_url = invoice_info.at(-1)
                const fac_code = urlinvoicexml.split(".")[0]

                return {
                    fac_code,
                    cufe,
                    verification_url
                }
            }else{
                throw new this.#HttpError("No se pudo generar la factura electronica.")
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
                .refine((invoice_id) => (this.#isValidObjectId(invoice_id) === true), { message: "El identificador de la remisión es requerido." }),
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
                }),
            invoice_type: z
                .string()
                .trim()
                .refine((invoice_type) => (invoice_type === "remission"), { message: "La factura debe ser una remisión para poder facturar electrónicamente." }),
            total: z
                .number()
                .refine((total) => (total > 0), { message: "El total de la factura debe ser superior a $ 0." }),
            invoice_lines: z
                .array(z
                    .object({
                        _id: z
                            .any()
                            .refine((line_id) => (this.#isValidObjectId(line_id) === true), { message: "El identificador de la linea de la factura es requerido." }),
                        item_id: z
                            .any()
                            .refine((item_id) => (this.#isValidObjectId(item_id) === true), { message: "El identificador del item es requerido." }),
                        name: z
                            .string({ message: "El nombre del item es requerido." })
                            .trim()
                            .min(4, { message: "El nombre del item es muy corto." }),
                        invoiced_quantity: z.number({ message: "La cantidad facturada es requerida" }).refine((invoiced_quantity) => (invoiced_quantity > 0), { message: "La cantidad facturada debe ser superior a 0." }),
                        item_totals: z.object({
                            total: z
                                .number()
                                .refine((total) => (total > 0), { message: "El valor total del item debe ser superior a $ 0" })
                        }),
                    })
                ).min(1, { message: "La factura no cuenta con productos disponibles." }),
            remission_number: z
                .number()
                .refine((remission_number) => (remission_number > 0), { message: "El numero de remisión es requerido." }),
        })
            .transform((invoice) => {
                const dayjs = require('dayjs')
                const { customer, invoice_lines = [], total } = (invoice || {})
                const date = dayjs().tz("America/Bogota").format("YYYY-MM-DD")
                const time = dayjs().tz("America/Bogota").format("hh:mm:ss")

                return {
                    // "number": 1,
                    // "type_document_id": 1,
                    // "resolution_number": "18764085174888",
                    // "prefix": "ALT",
                    date: date,
                    time: time,
                    sendmail: false,
                    customer: customer,
                    // "customer": {
                    //     "identification_number": 901869900,
                    //     "dv": 2,
                    //     "name": "FINANCIA LIBRANZAS VIRTUALES S.A.S",
                    //     "phone": "3183402284",
                    //     "address": "CR 17 13 06",
                    //     "email": "financiavirtual@gmail.com",
                    //     "merchant_registration": "0000000-00",
                    //     "type_document_identification_id": 6,
                    //     "type_organization_id": 1,
                    //     "type_liability_id": 7,
                    //     "municipality_id": 832,
                    //     "type_regime_id": 1
                    // },
                    payment_form: {
                        payment_form_id: 1,
                        payment_method_id: 10,
                        payment_due_date: date,
                        duration_measure: "0"
                    },
                    legal_monetary_totals: {
                        line_extension_amount: String(total),
                        tax_exclusive_amount: "0.00",
                        tax_inclusive_amount: String(total),
                        payable_amount: String(total)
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