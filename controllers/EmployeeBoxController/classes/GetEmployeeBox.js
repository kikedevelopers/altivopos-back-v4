module.exports = class GetEmployeeBox {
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
                user_type: z.string().refine((val) => ['super','admin', 'user', 'employee', 'cashier', 'development'].includes(val), {
                    message: "El tipo de usuario debe ser 'admin', 'user', 'employee', 'cashier' o 'development'"
                }),
                name: z.string().trim(),
                last_name: z.string().trim()
            }),
            permissions: z.any().optional(),
            include_movements: z.string().transform((val) => val === 'true').default('false').optional(),
            movements_limit: z.string().transform((val) => parseInt(val, 10)).refine((val) => !isNaN(val) && val >= 1 && val <= 50, {
                message: "El límite de movimientos debe ser un número entre 1 y 50"
            }).default('10').optional()
        });

        return schema.parse(payload);
    }

    async getBox(box_id, company_id) {
        try {
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            
            const box = await EmployeeBox.findOne({
                _id: box_id,
                company: company_id
            })
            .populate('company', 'name')
            .populate('assigned_employee', 'name last_name email type_user')
            .lean();
            
            if (!box) {
                throw new this.HttpError('La caja especificada no existe.', 404, 'BOX_NOT_FOUND');
            }
            
            return box;
        } catch (error) {
            throw error;
        }
    }

    async validatePermissions(box, user, permissions) {
        try {
            const isAdmin = user.user_type === 'admin' || user.user_type === 'development';
            const userPermissions = permissions || new Set();

            if (isAdmin) {
                return true;
            }

            if (userPermissions.has('view_all_employee_boxes')) {
                return true;
            } else if (userPermissions.has('view_employee_box')) {
                // Solo puede ver su propia caja asignada
                if (!box.assigned_employee || box.assigned_employee._id.toString() !== user._id.toString()) {
                    throw new this.HttpError('No tienes permisos para ver esta caja.', 403, 'INSUFFICIENT_PERMISSIONS');
                }
            } else {
                throw new this.HttpError('No tienes permisos para ver cajas de empleados.', 403, 'INSUFFICIENT_PERMISSIONS');
            }
            
            return true;
        } catch (error) {
            throw error;
        }
    }

    async getBoxMovements(box_id, limit) {
        try {
            const Movement = require('../../../database/models/Movement');
            
            const movements = await Movement.find({
                entity_type: 'EmployeeBox',
                entity_id: box_id
            })
            .sort({ createdAt: -1 })
            .limit(limit)
            .populate('created_by', 'name last_name')
            .lean();
            
            return movements;
        } catch (error) {
            throw error;
        }
    }

    async exec(payload) {
        try {
            // Validar datos de entrada
            const validatedData = this.validateSchema(payload);
            
            // Obtener la caja
            const box = await this.getBox(validatedData.box_id, validatedData.company_id);
            
            // Validar permisos del usuario
            await this.validatePermissions(box, validatedData.user, validatedData.permissions);
            
            // Incluir movimientos si se solicita
            if (validatedData.include_movements) {
                const movements = await this.getBoxMovements(validatedData.box_id, validatedData.movements_limit);
                box.movements = movements;
            }
            
            return box;
        } catch (error) {
            throw error;
        }
    }
}
