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

    async save({ name, document_number, dv, address, phone_number, user, company_id }){
        try {
            const customer = await this.customer_model.create({
                name,
                document_number,
                dv,
                address,
                phone_number,
                company: company_id,
            })
            return customer
        } catch (error) {
            throw error
        }
    }

    async update({ name, document_number, dv, address, phone_number, user, customer_id }){
        try {

            const customer = await this.customer_model.findOneAndUpdate({ _id: customer_id }, {
                $set: {
                    name,
                    document_number,
                    dv,
                    address,
                    phone_number
                }
            }, { new: true })
            .select({ updatedAt: 0 })
            .lean()

            return customer
        } catch (error) {
            throw error
        }
    }

}