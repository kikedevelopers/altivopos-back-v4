module.exports = class AssignEmployeeToBox {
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
            employee_id: z.any().refine((val) => {
                if (val === null || val === undefined) return true;
                return this.isValidObjectId(val);
            }, { message: "El identificador del empleado no es válido." }),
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
                throw new this.HttpError('La caja especificada no existe o está archivada.', 404, 'BOX_NOT_FOUND');
            }
            
            return box;
        } catch (error) {
            throw error;
        }
    }

    async validateEmployee(employee_id, company_id) {
        try {
            if (!employee_id) return null; // Permitir desasignar (null)
            
            const Employees = require('../../../database/models/Employees');
            const employee = await Employees.findOne({
                _id: employee_id,
                company: company_id,
                isArchived: false,
                status: 'active'
            }).lean();
            
            if (!employee) {
                throw new this.HttpError('El empleado especificado no existe, no pertenece a esta empresa o no está activo.', 404, 'EMPLOYEE_NOT_FOUND');
            }
            
            return employee;
        } catch (error) {
            throw error;
        }
    }

    async validatePermissions(box, user) {
        try {
            // Solo admin y user pueden asignar empleados a cajas
            if (user.user_type === 'employee' || user.user_type === 'cashier') {
                throw new this.HttpError('No tienes permisos para asignar empleados a cajas.', 403, 'INSUFFICIENT_PERMISSIONS');
            }
            
            return true;
        } catch (error) {
            throw error;
        }
    }

    async checkEmployeeAlreadyAssigned(employee_id, company_id, box_id) {
        try {
            if (!employee_id) return false; // No hay conflicto si se está desasignando
            
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            const existingAssignment = await EmployeeBox.findOne({
                assigned_employee: employee_id,
                company: company_id,
                _id: { $ne: box_id }, // Excluir la caja actual
                isArchived: false
            }).lean();
            
            if (existingAssignment) {
                throw new this.HttpError(
                    `El empleado ya está asignado a la caja "${existingAssignment.name}".`, 
                    400, 
                    'EMPLOYEE_ALREADY_ASSIGNED'
                );
            }
            
            return false;
        } catch (error) {
            throw error;
        }
    }

    async assignEmployeeToBox(box_id, employee_id) {
        try {
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            
            const updatedBox = await EmployeeBox.findByIdAndUpdate(
                box_id,
                { assigned_employee: employee_id },
                { new: true, runValidators: true }
            )
            .populate('company', 'name')
            .populate('assigned_employee', 'name last_name email type_user')
            .lean();
            
            if (!updatedBox) {
                throw new this.HttpError('No se pudo asignar el empleado a la caja.', 500, 'ASSIGNMENT_FAILED');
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
            
            // Validar que el empleado existe y pertenece a la empresa
            const employee = await this.validateEmployee(validatedData.employee_id, validatedData.company_id);
            
            // Verificar que el empleado no esté ya asignado a otra caja
            await this.checkEmployeeAlreadyAssigned(validatedData.employee_id, validatedData.company_id, validatedData.box_id);
            
            // Asignar empleado a la caja
            const updatedBox = await this.assignEmployeeToBox(validatedData.box_id, validatedData.employee_id);
            
            return {
                message: validatedData.employee_id 
                    ? 'Empleado asignado exitosamente a la caja.' 
                    : 'Empleado desasignado exitosamente de la caja.',
                box: updatedBox
            };
        } catch (error) {
            throw error;
        }
    }
}
