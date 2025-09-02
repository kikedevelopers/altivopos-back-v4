module.exports = class GetAllCompaniesBoxes {
    constructor() {
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.lodash = require('lodash');
    }

    validateSchema(payload) {
        const { z } = require('zod');
        
        const schema = z.object({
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
            include_archived: z.string().transform((val) => val === 'true').default('false').optional(),
            limit: z.string().transform((val) => parseInt(val, 10)).refine((val) => !isNaN(val) && val >= 1 && val <= 100, {
                message: "El límite debe ser un número entre 1 y 100"
            }).default('50').optional(),
            skip: z.string().transform((val) => parseInt(val, 10)).refine((val) => !isNaN(val) && val >= 0, {
                message: "El skip debe ser un número mayor o igual a 0"
            }).default('0').optional(),
            search: z.string().trim().optional(),
            company_filter: z.string().trim().optional()
        });

        return schema.parse(payload);
    }

    async validateUserPermissions(user) {
        try {
            // Solo usuarios sin empresa asociada pueden usar este endpoint
            // Esto se valida en el middleware de seguridad
            if (user.user_type === 'employee' || user.user_type === 'cashier') {
                throw new this.HttpError('Los empleados y cajeros no pueden acceder a esta funcionalidad.', 403, 'INSUFFICIENT_PERMISSIONS');
            }
            
            return true;
        } catch (error) {
            throw error;
        }
    }

    buildQuery(filters) {
        const query = {};

        // Filtrar por estado archivado
        if (!filters.include_archived) {
            query.isArchived = false;
        }

        // Filtrar por búsqueda en nombre de caja
        if (filters.search && filters.search.trim()) {
            query.name = { $regex: filters.search.trim(), $options: 'i' };
        }

        return query;
    }

    async getBoxesGroupedByCompany(query, limit, skip) {
        try {
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            
            // Agregación para agrupar por empresa
            const aggregation = [
                { $match: query },
                {
                    $lookup: {
                        from: 'companies',
                        localField: 'company',
                        foreignField: '_id',
                        as: 'company_data'
                    }
                },
                {
                    $lookup: {
                        from: 'employees',
                        localField: 'assigned_employee',
                        foreignField: '_id',
                        as: 'employee_data'
                    }
                },
                {
                    $addFields: {
                        company: { $arrayElemAt: ['$company_data', 0] },
                        assigned_employee: { $arrayElemAt: ['$employee_data', 0] }
                    }
                },
                {
                    $group: {
                        _id: '$company._id',
                        company_name: { $first: '$company.name' },
                        company_data: { $first: '$company' },
                        boxes: {
                            $push: {
                                _id: '$_id',
                                name: '$name',
                                balance: '$balance',
                                assigned_employee: '$assigned_employee',
                                isArchived: '$isArchived',
                                created_by: '$created_by',
                                createdAt: '$createdAt',
                                updatedAt: '$updatedAt'
                            }
                        },
                        total_boxes: { $sum: 1 },
                        total_balance: { $sum: '$balance' },
                        active_boxes: {
                            $sum: {
                                $cond: [{ $eq: ['$isArchived', false] }, 1, 0]
                            }
                        }
                    }
                },
                {
                    $project: {
                        company: {
                            _id: '$company_data._id',
                            name: '$company_name'
                        },
                        boxes: 1,
                        statistics: {
                            total_boxes: '$total_boxes',
                            total_balance: '$total_balance',
                            active_boxes: '$active_boxes',
                            archived_boxes: { $subtract: ['$total_boxes', '$active_boxes'] }
                        }
                    }
                },
                { $sort: { 'company.name': 1 } },
                { $skip: skip },
                { $limit: limit }
            ];

            const results = await EmployeeBox.aggregate(aggregation);
            return results;
        } catch (error) {
            throw error;
        }
    }

    async getTotalCompanies(query) {
        try {
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            
            const total = await EmployeeBox.aggregate([
                { $match: query },
                { $group: { _id: '$company' } },
                { $count: 'total' }
            ]);
            
            return total[0]?.total || 0;
        } catch (error) {
            throw error;
        }
    }

    async getGlobalStatistics() {
        try {
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            
            const stats = await EmployeeBox.aggregate([
                {
                    $group: {
                        _id: null,
                        total_boxes: { $sum: 1 },
                        total_balance: { $sum: '$balance' },
                        active_boxes: {
                            $sum: {
                                $cond: [{ $eq: ['$isArchived', false] }, 1, 0]
                            }
                        },
                        total_companies: { $addToSet: '$company' }
                    }
                },
                {
                    $project: {
                        _id: 0,
                        total_boxes: 1,
                        total_balance: 1,
                        active_boxes: 1,
                        archived_boxes: { $subtract: ['$total_boxes', '$active_boxes'] },
                        total_companies: { $size: '$total_companies' }
                    }
                }
            ]);
            
            return stats[0] || {
                total_boxes: 0,
                total_balance: 0,
                active_boxes: 0,
                archived_boxes: 0,
                total_companies: 0
            };
        } catch (error) {
            throw error;
        }
    }

    async exec(payload) {
        try {
            // Validar datos de entrada
            const validatedData = this.validateSchema(payload);
            
            // Validar permisos del usuario
            await this.validateUserPermissions(validatedData.user);
            
            // Construir query según filtros
            const query = this.buildQuery(validatedData);
            
            // Obtener cajas agrupadas por empresa
            const companiesData = await this.getBoxesGroupedByCompany(
                query, 
                validatedData.limit, 
                validatedData.skip
            );
            
            // Obtener total de empresas para paginación
            const totalCompanies = await this.getTotalCompanies(query);
            
            // Obtener estadísticas globales
            const globalStats = await this.getGlobalStatistics();
            
            return {
                companies: companiesData,
                pagination: {
                    total: totalCompanies,
                    limit: validatedData.limit,
                    skip: validatedData.skip,
                    hasMore: (validatedData.skip + validatedData.limit) < totalCompanies
                },
                global_statistics: globalStats
            };
        } catch (error) {
            throw error;
        }
    }
}
