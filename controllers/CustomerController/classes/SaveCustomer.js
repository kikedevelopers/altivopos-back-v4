const { z } = require('zod')
const HttpError = require('../../../classes/HttpError')

module.exports = class SaveCustomer {
    constructor(){
        const mongoose = require('mongoose')
        this.mongoose = mongoose;
        this.customer = null;
        this.customer_model = require('../../../database/models/Customer');
    }

    validateMetadata(payload){
        try {

            const schema = z.object({
                customer_id: z.string().trim().refine(value => this.mongoose.Types.ObjectId.isValid(value), { message: "El identificador del cliente no es valido." }).optional(),
                user: z.object({
                    _id: z.string().trim().refine(value => this.mongoose.Types.ObjectId.isValid(value), { message: "El identificador del usuario no es valido." }),
                    full_name: z.string().trim().min(2, { message: "El nombre del usuario es requerido." })
                }),
                company_id: z.string().trim().refine(value => this.mongoose.Types.ObjectId.isValid(value), { message: "El identificador del negocio no es valido." }),
            })

            const { success, error } = schema.safeParse(payload)
            if( !success ) throw new HttpError( error.issues.map(err => err.message).join(', ') , 400, 'METADATA_VALIDATION_ERROR')
            return success
        } catch (error) {
            throw error
        }
    }

    schema(){
        const meta_data = {
            _id: z.string().trim(),
            id: z.number().min(1),
            name: z.string().trim(),
        }
        return z.object({
            name: z
                .string({ message: "El nombre del cliente es requerido." })
                .trim()
                .min(3, { message: "El nombre del cliente es requerido." }),
            document_number: z
                .string({ message: "El numero de documento no tiene un formato valido." })
                .trim()
                .optional(),
            dv: z
                .string({ message: "El dígito de verificación no tiene un formato valido." })
                .trim()
                .min(0)
                .max(2, { message: "El dígito de verificación no puede ser superior a 2 dígitos." })
                .optional(),
            address: z
                .string({ message: "La dirección no tiene un formato valido." })
                .trim()
                .optional(),
            phone_number: z
                .string({ message: "El numero de teléfono no tiene un formato valido." })
                .trim()
                .optional(),
            business_name: z
                .string()
                .trim()
                .optional(),
            type_organization: z.object(meta_data)
                .nullable()
                .optional(),
            type_liability: z.object(meta_data)
                .nullable()
                .optional(),
            type_regime: z.object(meta_data)
                .nullable()
                .optional(),
            type_document_identification: z.object(meta_data)
                .nullable()
                .optional(),
            email: z
                .string()
                .trim()
                .optional(),
            department: z.object(meta_data)
                .nullable()
                .optional(),
            municipality: z.object(meta_data)
                .nullable()
                .optional(),
            city: z
                .string()
                .trim()
                .optional(),
            observations: z
                .string()
                .trim()
                .optional(),
            group: z
                .string()
                .trim()
                .optional(),
            business_type: z
                .string()
                .trim()
                .optional(),
            customer_type: z
                .string()
                .trim()
                .optional(),
            zone: z
                .string()
                .trim()
                .optional(),
            purchase_period_days: z
                .number()
                .min(0, { message: "El periodo de compra debe ser mayor o igual a 0." })
                .optional(),
            high_grace_days: z
                .number()
                .min(0, { message: "Los días de gracia para alto riesgo deben ser mayores o iguales a 0." })
                .optional(),
            has_credit_enabled: z
                .boolean()
                .optional()
                .default(false),
            credit_limit: z
                .number()
                .min(0, { message: "El límite de crédito debe ser mayor o igual a 0." })
                .optional()
                .default(0),
            })
    }

    validateSchema(payload){
        try {
            const result = this.schema().safeParse(payload)
            const { success, error, data } = result
            if( !success ) throw new HttpError( error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
            return result
        } catch (error) {
            throw error
        }
    }

    async exec(payload){
        try {
            const { customer_id, user, company_id, ...customer_data } = payload

            const metadataIsValid = this.validateMetadata({
                customer_id: customer_id?.toString(),
                user: {
                    ...user,
                    _id: user?._id?.toString()
                },
                company_id: company_id?.toString()
            })
            if( !metadataIsValid ) throw new HttpError('Los datos de la metadata no son validos.', 400, 'METADATA_VALIDATION_ERROR')

            const { data } = this.validateSchema(customer_data)

            if( Boolean(customer_id) === false ){
                this.customer = await this.save({ ...data, company_id, user })
            }else{
                this.customer = await this.update({ ...data, customer_id, user })
            }

            return this.customer
        } catch (error) {
            throw error
        }
    }

    async save({ name, business_name, type_organization, type_liability, type_regime, type_document_identification, document_number, dv, email, address, phone_number, department, municipality, user, company_id, city, observations, group, business_type, customer_type, zone, purchase_period_days, high_grace_days, has_credit_enabled, credit_limit }){
        try {
            const customer = await this.customer_model.create({
                name,
                business_name,
                type_organization,
                type_liability,
                type_regime,
                type_document_identification,
                document_number,
                dv,
                email,
                address,
                phone_number,
                department,
                municipality,
                company: company_id,
                city,
                observations,
                group,
                business_type,
                customer_type,
                zone,
                purchase_period_days,
                high_grace_days,
                has_credit_enabled,
                credit_limit,
            })
            return customer
        } catch (error) {
            throw error
        }
    }

    async update({ name, business_name, type_organization, type_liability, type_regime, type_document_identification, document_number, dv, email, address, phone_number, department, municipality, user, customer_id, city, observations, group, business_type, customer_type, zone, purchase_period_days, high_grace_days, has_credit_enabled, credit_limit }){
        try {

            const customer = await this.customer_model.findOneAndUpdate({ _id: customer_id }, {
                $set: {
                    name,
                    business_name,
                    type_organization,
                    type_liability,
                    type_regime,
                    type_document_identification,
                    document_number,
                    dv,
                    email,
                    address,
                    phone_number,
                    department,
                    municipality,
                    city,
                    observations,
                    group,
                    business_type,
                    customer_type,
                    zone,
                    purchase_period_days,
                    high_grace_days,
                    has_credit_enabled,
                    credit_limit,
                }
            }, { new: true })
            .select({ updatedAt: 0, company: 0 })
            .lean()

            return customer
        } catch (error) {
            throw error
        }
    }

}