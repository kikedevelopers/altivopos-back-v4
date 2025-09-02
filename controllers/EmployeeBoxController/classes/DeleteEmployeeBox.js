module.exports = class DeleteEmployeeBox {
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
            user: z.object({
                _id: z.any().refine((val) => this.isValidObjectId(val), { 
                    message: "El identificador del usuario no es válido." 
                }),
                user_type: z.string().refine((val) => ['super', 'admin', 'user', 'employee', 'cashier', 'development'].includes(val), {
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
                throw new this.HttpError('La caja especificada no existe o ya está archivada.', 404, 'BOX_NOT_FOUND');
            }
            
            return box;
        } catch (error) {
            throw error;
        }
    }

    async validatePermissions(box, user) {
        try {
            // Solo admin y user pueden eliminar cajas
            if (user.user_type === 'employee' || user.user_type === 'cashier') {
                throw new this.HttpError('No tienes permisos para eliminar cajas.', 403, 'INSUFFICIENT_PERMISSIONS');
            }
            
            return true;
        } catch (error) {
            throw error;
        }
    }

    async checkActiveMovements(box_id) {
        try {
            const Movement = require('../../../database/models/Movement');
            
            // Buscar movimientos recientes (últimos 30 días) para esta caja
            const thirtyDaysAgo = new Date();
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
            
            const recentMovements = await Movement.find({
                entity_type: 'EmployeeBox',
                entity_id: box_id,
                createdAt: { $gte: thirtyDaysAgo }
            }).countDocuments();
            
            if (recentMovements > 0) {
                throw new this.HttpError(
                    `No se puede eliminar la caja porque tiene ${recentMovements} movimiento(s) en los últimos 30 días.`, 
                    400, 
                    'BOX_HAS_ACTIVE_MOVEMENTS'
                );
            }
            
            return true;
        } catch (error) {
            throw error;
        }
    }

    async softDeleteBox(box_id) {
        try {
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            
            const deletedBox = await EmployeeBox.findByIdAndUpdate(
                box_id,
                { isArchived: true },
                { new: true, runValidators: true }
            )
            .populate('company', 'name')
            .populate('assigned_employee', 'name last_name email type_user')
            .lean();
            
            if (!deletedBox) {
                throw new this.HttpError('No se pudo eliminar la caja.', 500, 'DELETE_FAILED');
            }
            
            return deletedBox;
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
            
            // Verificar que no tenga movimientos activos
            await this.checkActiveMovements(validatedData.box_id);
            
            // Realizar soft delete
            const deletedBox = await this.softDeleteBox(validatedData.box_id);
            
            return {
                message: 'Caja eliminada exitosamente.',
                box: deletedBox
            };
        } catch (error) {
            throw error;
        }
    }
}
