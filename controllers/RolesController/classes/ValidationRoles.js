const { z } = require('zod')
const HttpError = require('../../../classes/HttpError')

module.exports = class ValidationRoles {
    constructor() {
        this.mongoose = require('mongoose')
        this.role = null;
        this.role_model = require('../../../database/models/Roles');
        this.isValidObjectId = require('mongoose').isValidObjectId
        this.PERMISSIONS_SET = require('../../../utils/permissions').PERMISSIONS_SET
    }

    validateMetadata(payload) {
        try {
            const schema = z.object({
                role_id: z.string()
                    .trim()
                    .refine(value => !value || this.mongoose.Types.ObjectId.isValid(value), { 
                        message: "El identificador del rol no es válido." 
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
                company: z.any()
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
            company: z.any(),
            name: z.string({ 
                    required_error: "El nombre del rol es requerido.",
                    invalid_type_error: "El nombre debe ser un texto."
                })
                .trim()
                .min(1, { message: "El nombre del rol es requerido." }),
            internalName: z.string({ 
                    invalid_type_error: "El nombre interno debe ser un texto."
                })
                .trim()
                .optional(),
            createdBy: z.enum(['system', 'user'], {
                    required_error: "El creador del rol es requerido.",
                    invalid_type_error: "El creador debe ser 'system' o 'user'."
                })
                .default('user'),
            privileges: z.enum(['all', 'limited'], {
                    required_error: "Los privilegios son requeridos.",
                    invalid_type_error: "Los privilegios deben ser 'all' o 'limited'."
                })
                .default('limited'),
            status: z.enum(['active', 'locked'], {
                    required_error: "El estado es requerido.",
                    invalid_type_error: "El estado debe ser 'active' o 'locked'."
                })
                .default('active'),
            permissions: z.array(
                z.string({
                    invalid_type_error: "Los permisos deben ser textos."
                })
                .trim()
                .refine((val) => this.PERMISSIONS_SET.has(val), {
                    message: "El permiso especificado no es válido."
                })
            ).default([])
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
    
    validateRoleId(role_id) {
        try {
            const schema = z.string()
                .trim()
                .refine(value => this.mongoose.Types.ObjectId.isValid(value), { 
                    message: "El identificador del rol no es válido." 
                })
            
            const result = schema.safeParse(role_id)
            if (!result.success) {
                throw new HttpError(
                    result.error.issues.map(err => err.message).join(', '), 
                    400, 
                    'VALIDATION_ERROR'
                )
            }
            return true
        } catch (error) {
            console.error("Error en validateRoleId:", error)
            throw error
        }
    }
}