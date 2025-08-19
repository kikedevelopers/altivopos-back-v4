module.exports = class UpdateEmployeeBox {
    constructor() {
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.lodash = require('lodash');
    }

    validateSchema(payload) {
        const { z } = require('zod');
        
        const schema = z.object({
            box_id: z.any().refine((val) => this.isValidObjectId(val), { 
                message: "El identificador de la caja no es válido." 
            }),
            company_id: z.any().refine((val) => this.isValidObjectId(val), { 
                message: "El identificador de la empresa no es válido." 
            }),
            name: z.string({ required_error: "El nombre de la caja es requerido." })
                .trim()
                .min(2, { message: "El nombre de la caja debe tener al menos 2 caracteres." })
                .optional(),
            balance: z.number({ message: "El balance no tiene un formato válido." })
                .min(0, { message: "El balance no puede ser menor a 0." })
                .optional(),
            user: z.object({
                _id: z.any().refine((val) => this.isValidObjectId(val), { 
                    message: "El identificador del usuario no es válido." 
                }),
                user_type: z.string().refine((val) => ['admin', 'user', 'employee', 'cashier', 'development'].includes(val), {
                    message: "El tipo de usuario debe ser 'admin', 'user', 'employee', 'cashier' o 'development'"
                }),
                name: z.string().trim(),
                last_name: z.string().trim()
            })
        });

        return schema.parse(payload);
    }

    async getBox(box_id, company_id) {
        try {
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            
            const box = await EmployeeBox.findOne({
                _id: box_id,
                company: company_id,
                isArchived: false
            }).lean();
            
            if (!box) {
                throw new this.HttpError('La caja especificada no existe o está archivada.', 404, 'BOX_NOT_FOUND');
            }
            
            return box;
        } catch (error) {
            throw error;
        }
    }

    async validatePermissions(box, user) {
        try {
            // Solo admin y user pueden actualizar cajas
            if (user.user_type === 'employee' || user.user_type === 'cashier') {
                throw new this.HttpError('No tienes permisos para actualizar cajas.', 403, 'INSUFFICIENT_PERMISSIONS');
            }
            
            return true;
        } catch (error) {
            throw error;
        }
    }

    async validateBoxName(name, company_id, box_id) {
        try {
            if (!name) return;
            
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            const existingBox = await EmployeeBox.findOne({
                name: name,
                company: company_id,
                _id: { $ne: box_id }, // Excluir la caja actual
                isArchived: false
            }).lean();
            
            if (existingBox) {
                throw new this.HttpError('Ya existe una caja con este nombre en la empresa.', 400, 'BOX_NAME_EXISTS');
            }
        } catch (error) {
            throw error;
        }
    }

    async updateBox(box_id, updateData) {
        try {
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            
            const updatedBox = await EmployeeBox.findByIdAndUpdate(
                box_id,
                updateData,
                { new: true, runValidators: true }
            )
            .populate('company', 'name')
            .populate('assigned_employee', 'name last_name email type_user')
            .lean();
            
            if (!updatedBox) {
                throw new this.HttpError('No se pudo actualizar la caja.', 500, 'UPDATE_FAILED');
            }
            
            return updatedBox;
        } catch (error) {
            throw error;
        }
    }

    async exec(payload) {
        try {
            // Validar datos de entrada
            const validatedData = this.validateSchema(payload);
            
            // Obtener la caja actual
            const currentBox = await this.getBox(validatedData.box_id, validatedData.company_id);
            
            // Validar permisos del usuario
            await this.validatePermissions(currentBox, validatedData.user);
            
            // Validar nombre único si se está actualizando
            if (validatedData.name) {
                await this.validateBoxName(validatedData.name, validatedData.company_id, validatedData.box_id);
            }
            
            // Preparar datos de actualización
            const updateData = {};
            if (validatedData.name) updateData.name = validatedData.name;
            if (validatedData.balance !== undefined) updateData.balance = validatedData.balance;
            
            // Actualizar la caja
            const updatedBox = await this.updateBox(validatedData.box_id, updateData);
            
            return updatedBox;
        } catch (error) {
            throw error;
        }
    }
}
