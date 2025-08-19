module.exports = class GetEmployeeBoxes {
    constructor() {
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.lodash = require('lodash');
    }

    validateSchema(payload) {
        const { z } = require('zod');
        
        const schema = z.object({
            company_id: z.any().refine((val) => this.isValidObjectId(val), { 
                message: "El identificador de la empresa no es válido." 
            }),
            user: z.object({
                _id: z.any().refine((val) => this.isValidObjectId(val), { 
                    message: "El identificador del usuario no es válido." 
                }),
                user_type: z.string().refine((val) => ['admin', 'user', 'employee', 'cashier', 'development'].includes(val), {
                    message: "El tipo de usuario debe ser 'admin', 'user', 'employee', 'cashier' o 'development'"
                }),
                name: z.string().trim(),
                last_name: z.string().trim()
            }),
            include_archived: z.string().transform((val) => val === 'true').default('false').optional(),
            limit: z.string().transform((val) => parseInt(val, 10)).refine((val) => !isNaN(val) && val >= 1 && val <= 100, {
                message: "El límite debe ser un número entre 1 y 100"
            }).default('50').optional(),
            skip: z.string().transform((val) => parseInt(val, 10)).refine((val) => !isNaN(val) && val >= 0, {
                message: "El skip debe ser un número mayor o igual a 0"
            }).default('0').optional(),
            search: z.string().trim().optional()
        });

        return schema.parse(payload);
    }

    buildQuery(validatedData) {
        const query = {
            company: validatedData.company_id
        };

        // Filtrar por estado archivado
        if (!validatedData.include_archived) {
            query.isArchived = false;
        }

        // Filtrar por búsqueda en nombre
        if (validatedData.search && validatedData.search.trim()) {
            query.name = { $regex: validatedData.search.trim(), $options: 'i' };
        }

        // Lógica de permisos según tipo de usuario
        if (validatedData.user.user_type === 'employee' || validatedData.user.user_type === 'cashier') {
            // Empleados y cajeros pueden ver su caja asignada O cajas sin asignar
            query.$or = [
                { assigned_employee: validatedData.user._id },
                { assigned_employee: null }
            ];
        }
        // Admin y user pueden ver todas las cajas de su empresa (no se agrega filtro adicional)

        return query;
    }

    buildSort() {
        return { createdAt: -1 }; // Más recientes primero
    }

    async getBoxes(query, sort, limit, skip) {
        try {
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            
            const boxes = await EmployeeBox.find(query)
                .sort(sort)
                .limit(limit)
                .skip(skip)
                .populate('company', 'name')
                .populate('assigned_employee', 'name last_name email type_user')
                .lean();
            
            return boxes;
        } catch (error) {
            throw error;
        }
    }

    async getTotalCount(query) {
        try {
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            const total = await EmployeeBox.countDocuments(query);
            return total;
        } catch (error) {
            throw error;
        }
    }

    async exec(payload) {
        try {
            // Validar datos de entrada
            const validatedData = this.validateSchema(payload);
            
            // Construir query según permisos y filtros
            const query = this.buildQuery(validatedData);
            const sort = this.buildSort();
            
            // Obtener cajas
            const boxes = await this.getBoxes(
                query, 
                sort, 
                validatedData.limit, 
                validatedData.skip
            );
            
            // Obtener total de registros para paginación
            const total = await this.getTotalCount(query);
            
            return {
                boxes,
                pagination: {
                    total,
                    limit: validatedData.limit,
                    skip: validatedData.skip,
                    hasMore: (validatedData.skip + validatedData.limit) < total
                }
            };
        } catch (error) {
            throw error;
        }
    }
}
