const { z } = require('zod')
const HttpError = require('../../../classes/HttpError')

module.exports = class ValidationEmployees {
    constructor() {
        this.mongoose = require('mongoose')
        this.employee = null;
        this.employee_model = require('../../../database/models/Employees');
    }

    validateMetadata(payload) {
        try {
            const schema = z.object({
                employee_id: z.string()
                    .trim()
                    .refine(value => !value || this.mongoose.Types.ObjectId.isValid(value), { 
                        message: "El identificador del empleado no es válido." 
                    })
                    .optional(),
                user: z.object({
                    _id: z.string()
                        .trim()
                        .refine(value => this.mongoose.Types.ObjectId.isValid(value), { 
                            message: "El identificador del usuario no es válido." 
                        }),
                    full_name: z.string()
                        .trim()
                        .min(2, { 
                            message: "El nombre del usuario es requerido." 
                        })
                }),
                company: z.any() // Aceptamos cualquier tipo ya que puede ser un ObjectId
                    .transform(val => val?.toString()) // Convertimos a string si es necesario
                    .refine(val => this.mongoose.Types.ObjectId.isValid(val), {
                        message: "El identificador del negocio no es válido."
                    })
            })

            const result = schema.safeParse(payload)
            if (!result.success) {
                throw new HttpError(
                    result.error.issues.map(err => err.message).join(', '), 
                    400, 
                    'METADATA_VALIDATION_ERROR'
                )
            }
            return true
        } catch (error) {
            console.error("Error en validateMetadata:", error)
            throw error
        }
    }

    schema() {
        return z.object({
            employee_id: z.string()
                .trim()
                .refine(value => !value || this.mongoose.Types.ObjectId.isValid(value), {
                    message: "El identificador del empleado no es válido."
                })
                .optional(),
            name: z.string({ 
                    required_error: "El nombre es requerido.",
                    invalid_type_error: "El nombre debe ser un texto."
                })
                .trim()
                .min(1, { message: "El nombre es requerido." }),
            last_name: z.string({ 
                    required_error: "El apellido es requerido.",
                    invalid_type_error: "El apellido debe ser un texto."
                })
                .trim()
                .min(1, { message: "El apellido es requerido." }),
            email: z.string({ 
                    required_error: "El correo electrónico es requerido.",
                    invalid_type_error: "El correo electrónico debe ser un texto."
                })
                .trim()
                .email({ message: "El correo electrónico no es válido." }),
            number_phone: z.string({ 
                    required_error: "El número de teléfono es requerido.",
                    invalid_type_error: "El número de teléfono debe ser un texto."
                })
                .trim()
                .min(1, { message: "El número de teléfono es requerido." }),
            roles: z.string({ 
                    required_error: "El rol es requerido.",
                    invalid_type_error: "El rol debe ser un texto."
                })
                .trim()
                .min(1, { message: "El rol es requerido." })
                .refine(value => this.mongoose.Types.ObjectId.isValid(value), { 
                    message: "El identificador del rol no es válido." 
                }),
            allow_login: z.boolean({ 
                    required_error: "El permiso de login es requerido.",
                    invalid_type_error: "El permiso de login debe ser un booleano."
                })
                .default(false),
            password: z.union([
                z.string()
                  .trim()
                  .min(6, { message: "La contraseña debe tener al menos 6 caracteres." }),
                z.string().length(0),
                z.null()
            ])
            .optional()
            .superRefine((val, ctx) => {
                // Obtenemos el valor de allow_login directamente del objeto que se está validando
                const data = ctx.parent;
                
                // Si data no existe o no tiene la propiedad allow_login, no validamos
                if (!data) return true;
                
                // Si allow_login es true, la contraseña es requerida SOLO al crear.
                // En edición, permitir contraseña vacía (no cambiarla).
                const isEditing = Boolean(data.employee_id)
                if (data.allow_login === true && isEditing === false && (!val || val === "" || val === null)) {
                    ctx.addIssue({
                        code: z.ZodIssueCode.custom,
                        message: "La contraseña es requerida cuando se permite el inicio de sesión.",
                        path: ["password"]
                    });
                    return false;
                }
                return true;
            })
        })
    }

    validateSchema(payload) {
        try {
            const result = this.schema().safeParse(payload)
            if (!result.success) {
                const errorMessages = result.error.issues.map(issue => {
                    // Mejoramos los mensajes de error
                    if (issue.code === 'too_small' && issue.minimum === 1) {
                        return `El campo ${issue.path.join('.')} es requerido.`
                    }
                    return issue.message
                })
                throw new HttpError(
                    errorMessages.join(', '), 
                    400, 
                    'VALIDATION_ERROR'
                )
            }
            return result
        } catch (error) {
            console.error("Error en validateSchema:", error)
            throw error
        }
    }
}