const HttpError = require('../../../classes/HttpError')
const Roles = require('../../../database/models/Roles')
const { DEFAULT_ROLE_PERMISSIONS } = require('../../../utils/permissions')

module.exports = class RegisterAdmin {
    constructor() {
        this.user_model = require('../../../database/models/Users'),
            this.company_model = require('../../../database/models/Company'),
            this.pass = require('../../../utils/Password')
    }

    schema() {
        const { z } = require('zod')
        return z.object({
            name: z
                .string({ message: "El nombre es requerido." })
                .trim()
                .min(3, { message: "El nombre es requerido." })
                .optional(),
            last_name: z
                .string()
                .trim()
                .optional(),
            email: z
                .string({ message: "El correo electrónico es requerido." })
                .trim()
                .email({ message: "El correo electrónico no tiene un formato válido." })
                .min(5, { message: "El correo electrónico es requerido." }),
            password: z
                .string({ message: "La contraseña es requerida." })
                .trim()
                .min(8, { message: "La contraseña debe tener al menos 8 caracteres." }),
            company_name: z
                .string({ message: "La razón social es requerida." })
                .trim()
                .min(2, { message: "La razón social es requerida." }),
            type_point_of_sale: z
                .string({ message: "El tipo de punto de venta es requerido." })
                .trim()
                .min(1, { message: "El tipo de punto de venta es requerido." }),
            phone_number: z
                //.string({ message: "El número de teléfono es requerido." })
                //.trim()
                //.min(10, { message: "El número de teléfono es requerido." })
                .optional(),
        })
    }

    async exec(payload) {
        const session = await this.user_model.startSession()

        try {
            const registerAdmin_schema = this.schema()
            const { success, data, error } = registerAdmin_schema.safeParse(payload)
            if (!success) throw new HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')

            let { name, last_name, email, password, company_name,  type_point_of_sale, phone_number, } = (data || {})
            console.log("🚀 ~ file: RegisterAdmin.js:58 ~ data:", data)
            password = await this.pass.encrypt(password)

            session.startTransaction()

            const user = new this.user_model()
            user.name = name
            user.last_name = last_name
            user.email = email
            user.password = password
            user.phone_number = phone_number
            await user.save({ session })
            const user_id = user._id
            if (!Boolean(user_id)) throw new HttpError('Error al registrar el usuario.', 404, 'UNFINISHED_OPERATION')

            const company = new this.company_model()
            company.name = company_name
            await company.save({ session })

            user.company = company._id
            await user.save({ session })

            // Crear configuración por defecto de la compañía según el POS seleccionado (por defecto retail1)
            const CompanyConfig = require('../../../database/models/CompanyConfig')
            const TypePointOfSales = require('../../../database/models/TypePointOfSales')

            // Normalizar: si trae algo de restaurant -> 'restaurant1', por defecto 'retail1'
            const desired = String(type_point_of_sale || '').toLowerCase()
            const valueKey = desired.includes('rest') ? 'rest1' : 'retail1'

            const point_of_sale = await TypePointOfSales.findOne({ value: valueKey }).session(session)
            if (!point_of_sale) throw new HttpError('Error al registrar el punto de venta', 500, 'SAVE_POINT_OF_SALE_ERROR')

            const createdConfig = await CompanyConfig.create([{
                company: company._id,
                pos: point_of_sale._id,
                is_electronic_billing_active: false
            }], { session })
            if (!createdConfig) throw new HttpError('Error al crear la configuración de la empresa', 500, 'SAVE_COMPANY_CONFIG_ERROR')

            // Crear registros por defecto: Categoría "VARIOS" y Empaque "UNIDAD"
            const Category = require('../../../database/models/Category')
            const Packaging = require('../../../database/models/Packaging')

            // Asegurar idempotencia por si se reintenta la transacción
            const existingDefaultCategory = await Category.countDocuments({
                name: { $regex: '^VARIOS$', $options: 'i' },
                company: company._id,
                isArchived: false,
            }).session(session)

            if (existingDefaultCategory === 0) {
                await Category.create([
                    {
                        name: 'VARIOS',
                        company: company._id,
                        created_by: {
                            _id: user._id,
                            name: [user.name, user.last_name].filter(Boolean).join(' '),
                        },
                    },
                ], { session })
            }

            const existingDefaultPackaging = await Packaging.countDocuments({
                name: { $regex: '^UNIDAD$', $options: 'i' },
                company: company._id,
                isArchived: false,
            }).session(session)

            if (existingDefaultPackaging === 0) {
                await Packaging.create([
                    {
                        name: 'UNIDAD',
                        value: 1,
                        company: company._id,
                    },
                ], { session })
            }

            // Crear roles por defecto: Vendedor y Cajero (idempotente)
            const baseRoleMeta = {
                company: company._id,
                createdBy: 'system',
                privileges: 'limited',
                status: 'active',
            }
            const rolesToEnsure = [
                { name: 'Vendedor', internalName: 'seller', permissions: DEFAULT_ROLE_PERMISSIONS.seller },
                { name: 'Cajero', internalName: 'cashier', permissions: DEFAULT_ROLE_PERMISSIONS.cashier },
            ]

            for (const role of rolesToEnsure) {
                const exists = await Roles.countDocuments({ company: company._id, internalName: role.internalName }).session(session)
                if (exists === 0) {
                    await Roles.create([{ ...baseRoleMeta, ...role }], { session })
                }
            }

            const resp = {
                ...user.toJSON(),
                company: { ...company.toJSON() }
            }
            delete resp.password

            await session.commitTransaction();

            return resp
        } catch (error) {
            await session.abortTransaction();
            throw error
        } finally {
            await session.endSession();
        }
    }
}