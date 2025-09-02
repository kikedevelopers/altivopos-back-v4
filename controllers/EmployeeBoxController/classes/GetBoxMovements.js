module.exports = class GetBoxMovements {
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
            }),
            permissions: z.any().optional(),
            limit: z.string().transform((val) => parseInt(val, 10)).refine((val) => !isNaN(val) && val >= 1 && val <= 100, {
                message: "El límite debe ser un número entre 1 y 100"
            }).default('50').optional(),
            skip: z.string().transform((val) => parseInt(val, 10)).refine((val) => !isNaN(val) && val >= 0, {
                message: "El skip debe ser un número mayor o igual a 0"
            }).default('0').optional(),
            start_date: z.string().optional().transform((val) => {
                if (!val || val === 'Invalid Date' || val === 'null') return undefined;
                const date = new Date(val);
                return isNaN(date.getTime()) ? undefined : val;
            }),
            end_date: z.string().optional().transform((val) => {
                if (!val || val === 'Invalid Date' || val === 'null') return undefined;
                const date = new Date(val);
                return isNaN(date.getTime()) ? undefined : val;
            }),
            movement_type: z.string().optional().transform((val) => {
                if (!val || val === 'null') return undefined;
                return val;
            }).refine((val) => !val || ['transfer', 'variable_expense', 'sale_payment', 'purchase_payment'].includes(val), {
                message: "El tipo de movimiento debe ser 'transfer', 'variable_expense', 'sale_payment' o 'purchase_payment'"
            }),
            min_amount: z.string().optional().transform((val) => {
                if (!val || val === 'null') return undefined;
                const num = parseFloat(val);
                return isNaN(num) ? undefined : num;
            }).refine((val) => !val || (val >= 0), {
                message: "El monto mínimo debe ser un número mayor o igual a 0"
            }),
            max_amount: z.string().optional().transform((val) => {
                if (!val || val === 'null') return undefined;
                const num = parseFloat(val);
                return isNaN(num) ? undefined : num;
            }).refine((val) => !val || (val >= 0), {
                message: "El monto máximo debe ser un número mayor o igual a 0"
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

    async validatePermissions(box, user, permissions) {
        try {
            const isAdmin = user.user_type === 'admin' || user.user_type === 'development';
            const userPermissions = permissions || new Set();

            if (isAdmin) {
                return true;
            }

            if (userPermissions.has('view_all_employee_boxes')) {
                // Puede ver movimientos de cualquier caja
                return true;
            } else if (userPermissions.has('view_employee_box')) {
                // Solo puede ver movimientos de su propia caja asignada
                if (!box.assigned_employee || box.assigned_employee.toString() !== user._id.toString()) {
                    throw new this.HttpError('No tienes permisos para ver los movimientos de esta caja.', 403, 'INSUFFICIENT_PERMISSIONS');
                }
            } else {
                throw new this.HttpError('No tienes permisos para ver movimientos de cajas de empleados.', 403, 'INSUFFICIENT_PERMISSIONS');
            }
            
            return true;
        } catch (error) {
            throw error;
        }
    }

    buildQuery(box_id, filters) {
        const query = {
            $or: [
                { target: box_id, target_entity: 'EmployeeBox' },
                { source: box_id, source_entity: 'EmployeeBox' }
            ]
        };

        // Filtro por fechas
        if (filters.start_date && filters.start_date !== 'Invalid Date' && filters.start_date !== 'null' || 
            filters.end_date && filters.end_date !== 'Invalid Date' && filters.end_date !== 'null') {
            query.createdAt = {};
            if (filters.start_date && filters.start_date !== 'Invalid Date' && filters.start_date !== 'null') {
                query.createdAt.$gte = new Date(filters.start_date);
            }
            if (filters.end_date && filters.end_date !== 'Invalid Date' && filters.end_date !== 'null') {
                query.createdAt.$lte = new Date(filters.end_date);
            }
        }

        // Filtro por tipo de movimiento
        if (filters.movement_type && filters.movement_type !== 'null') {
            query.movement_type = filters.movement_type;
        }

        // Filtro por monto
        if ((typeof filters.min_amount === 'number' && !isNaN(filters.min_amount)) || 
            (typeof filters.max_amount === 'number' && !isNaN(filters.max_amount))) {
            query.amount = {};
            if (typeof filters.min_amount === 'number' && !isNaN(filters.min_amount)) {
                query.amount.$gte = filters.min_amount;
            }
            if (typeof filters.max_amount === 'number' && !isNaN(filters.max_amount)) {
                query.amount.$lte = filters.max_amount;
            }
        }

        return query;
    }

    buildSort() {
        return { createdAt: -1 }; // Más recientes primero
    }

    async getMovements(query, sort, limit, skip) {
        try {
            const Movement = require('../../../database/models/Movement');
            // No necesitamos populate porque created_by ya contiene name en el documento
            const movements = await Movement.find(query)
                .sort(sort)
                .limit(limit)
                .skip(skip)
                .populate([
                    { 
                        path: 'target',
                        select: 'name balance assigned_employee',
                        match: { isArchived: false }
                    },
                    { 
                        path: 'source',
                        select: 'name balance assigned_employee',
                        match: { isArchived: false }
                    }
                ])
                .lean();
            
            return movements;
        } catch (error) {
            throw error;
        }
    }

    async getTotalCount(query) {
        try {
            const Movement = require('../../../database/models/Movement');
            const total = await Movement.countDocuments(query);
            return total;
        } catch (error) {
            throw error;
        }
    }

    async calculateTotals(query) {
        try {
            const Movement = require('../../../database/models/Movement');
            
            const totals = await Movement.aggregate([
                { $match: query },
                {
                    $group: {
                        _id: null,
                        total_income: {
                            $sum: {
                                $cond: [
                                    { $gt: ['$amount', 0] },
                                    '$amount',
                                    0
                                ]
                            }
                        },
                        total_expenses: {
                            $sum: {
                                $cond: [
                                    { $lt: ['$amount', 0] },
                                    { $abs: '$amount' },
                                    0
                                ]
                            }
                        },
                        count: { $sum: 1 }
                    }
                }
            ]);
            
            return totals[0] || { total_income: 0, total_expenses: 0, count: 0 };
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
            
            // Construir query según filtros
            const query = this.buildQuery(validatedData.box_id, validatedData);
            const sort = this.buildSort();
            
            // Obtener movimientos
            const movements = await this.getMovements(
                query, 
                sort, 
                validatedData.limit, 
                validatedData.skip
            );
            
            // Obtener total de registros para paginación
            const total = await this.getTotalCount(query);
            
            // Calcular totales
            const totals = await this.calculateTotals(query);
            
            const response = {
                movements,
                pagination: {
                    total,
                    limit: validatedData.limit,
                    skip: validatedData.skip,
                    hasMore: (validatedData.skip + validatedData.limit) < total
                },
                totals: {
                    total_income: totals.total_income,
                    total_expenses: totals.total_expenses,
                    net_balance: totals.total_income - totals.total_expenses,
                    movement_count: totals.count
                }
            };
            
            // Debug: Log para desarrollo
            if (process.env.NODE_ENV === 'development') {
                console.log('GetBoxMovements Response:', {
                    box_id: validatedData.box_id,
                    movementsCount: movements.length,
                    total,
                    totals: response.totals
                });
            }
            
            return response;
        } catch (error) {
            throw error;
        }
    }
}
