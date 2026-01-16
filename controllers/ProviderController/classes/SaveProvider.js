const { z } = require('zod')
const HttpError = require('../../../classes/HttpError')

module.exports = class SaveProvider {
    constructor() {
        const mongoose = require('mongoose')
        this.mongoose = mongoose;
        this.provider = null;
        this.provider_model = require('../../../database/models/Provider');
    }

    validateMetadata(payload) {
        try {

            const schema = z.object({
                provider_id: z.string().trim().refine(value => this.mongoose.Types.ObjectId.isValid(value), { message: "El identificador del cliente no es valido." }).optional(),
                user: z.object({
                    _id: z.string().trim().refine(value => this.mongoose.Types.ObjectId.isValid(value), { message: "El identificador del usuario no es valido." }),
                    full_name: z.string().trim().min(2, { message: "El nombre del usuario es requerido." })
                }),
                company_id: z.string().trim().refine(value => this.mongoose.Types.ObjectId.isValid(value), { message: "El identificador del negocio no es valido." }),
            })

            const { success, error } = schema.safeParse(payload)
            if (!success) throw new HttpError(error.issues.map(err => err.message).join(', '), 400, 'METADATA_VALIDATION_ERROR')
            return success
        } catch (error) {
            throw error
        }
    }

    schema() {
        const meta_data = {
            _id: z.string().trim(),
            id: z.number().min(1),
            name: z.string().trim(),
        }
        return z.object({
            name: z
                .string({ message: "El nombre del proveedor es requerido." })
                .trim()
                .min(3, { message: "El nombre del proveedor es requerido." }),
            agent: z
                .string({ message: "El agente no tiene un formato valido." })
                .trim()
                .optional(),
            document_number: z
                .string({ message: "El DNI no tiene un formato valido." })
                .trim()
                .optional(),
            phone_number: z
                .string({ message: "El numero de teléfono no tiene un formato valido." })
                .trim()
                .optional(),
            type_document_identification: z.object(meta_data)
                .nullable()
                .optional(),
            dv: z
                .string({ message: "El dígito de verificación no tiene un formato valido." })
                .trim()
                .min(0)
                .max(2, { message: "El dígito de verificación no puede ser superior a 2 dígitos." })
                .optional(),
            code: z
                .string({ message: "El código no tiene un formato valido." })
                .trim()
                .optional(),
            address: z
                .string({ message: "La dirección no tiene un formato valido." })
                .trim()
                .optional(),
            retefuente: z
                .object({
                    concepto: z.string().trim().optional(),
                    base_minima_pesos: z.number().min(0).optional(),
                    tarifa: z.union([z.number(), z.string()]).optional(),
                })
                .optional(),
            created_by: z
                .object({
                    _id: z
                        .string({ message: "El ID del usuario no tiene un formato valido." })
                        .trim()
                        .min(24, { message: "El ID del usuario es requerido." }),
                    name: z
                        .string({ message: "El nombre del usuario no tiene un formato valido." })
                        .trim()
                        .min(3, { message: "El nombre del usuario es requerido." })
                })
                .optional(),
            company: z
                .string({ message: "El ID de la empresa no tiene un formato valido." })
                .trim()
                .min(24, { message: "El ID de la empresa es requerido." })
                .optional(),
            payment_information: z
                .object({
                    bank: z
                        .string({ message: "El banco no tiene un formato valido." })
                        .trim()
                        .optional(),
                    type_of_bank_account: z
                        .string({ message: "El tipo de cuenta no tiene un formato valido." })
                        .trim()
                        .optional(),
                    bank_account_number: z
                        .string({ message: "El número de cuenta no tiene un formato valido." })
                        .trim()
                        .optional(),
                    bank_agreement_number: z
                        .string({ message: "El número de acuerdo no tiene un formato valido." })
                        .trim()
                        .optional()
                })
                .optional(),
            isArchived: z
                .boolean()
                .optional(),
        })

    }

    validateSchema(payload) {
        try {
            const result = this.schema().safeParse(payload)
            const { success, error, data } = result
            if (!success) throw new HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')
            return result
        } catch (error) {
            throw error
        }
    }

    async exec(payload) {
        try {
            const { provider_id, user, company_id, ...provider_data } = payload

            const metadataIsValid = this.validateMetadata({
                provider_id: provider_id?.toString(),
                user: {
                    ...user,
                    _id: user?._id?.toString()
                },
                company_id: company_id?.toString()
            })
            if (!metadataIsValid) throw new HttpError('Los datos de la metadata no son validos.', 400, 'METADATA_VALIDATION_ERROR')

            const { data } = this.validateSchema(provider_data)

            if (Boolean(provider_id) === false) {
                this.provider = await this.save({ ...data, company_id, user })
            } else {
                this.provider = await this.update({ ...data, provider_id, company_id, user })
            }

            return this.provider
        } catch (error) {
            throw error
        }
    }

    async save({ name, agent, document_number, dv, phone_number, type_document_identification, code, address, retefuente, payment_information, isArchived, company_id, user }) {
        try {
            const provider = await this.provider_model.create({
                name,
                agent,
                document_number,
                dv,
                phone_number,
                type_document_identification,
                code,
                address,
                retefuente,
                payment_information,
                company: company_id,
                created_by: {
                    _id: user?._id,
                    name: user?.name
                },
                isArchived
            })
            return provider
        } catch (error) {
            throw error
        }
    }

    async update({ name, agent, document_number, dv, phone_number, type_document_identification, code, address, retefuente, payment_information, isArchived, company_id, user, provider_id }) {
        try {
            const provider = await this.provider_model.findOneAndUpdate({ _id: provider_id }, {
                $set: {
                    name,
                    agent,
                    document_number,
                    dv,
                    phone_number,
                    type_document_identification,
                    code,
                    address,
                    retefuente,
                    payment_information,
                    isArchived,
                    company: company_id,
                    created_by: {
                        _id: user?._id,
                        name: user?.name
                    }
                }
            }, { new: true })
                .select({ updatedAt: 0, company: 0 })
                .lean()

            return provider
        } catch (error) {
            throw error
        }
    }

}