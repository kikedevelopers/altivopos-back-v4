module.exports = class CreateEmployeeBox {
    constructor() {
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.lodash = require('lodash');
    }

    validateSchema(payload) {
        const { z } = require('zod');
        
        const schema = z.object({
            name: z.string({ required_error: "El nombre de la caja es requerido." })
                .trim()
                .min(2, { message: "El nombre de la caja debe tener al menos 2 caracteres." }),
            balance: z.number({ message: "El balance no tiene un formato válido." })
                .min(0, { message: "El balance no puede ser menor a 0." })
                .default(0),
            company_id: z.any().refine((val) => this.isValidObjectId(val), { 
                message: "El identificador de la empresa no es válido." 
            }),
            assigned_employee: z.any().refine((val) => {
                if (val === null || val === undefined) return true;
                return this.isValidObjectId(val);
            }, { message: "El identificador del empleado asignado no es válido." }).optional(),
            user: z.object({
                _id: z.any().refine((val) => this.isValidObjectId(val), { 
                    message: "El identificador del usuario no es válido." 
                }),
                name: z.string().trim(),
                last_name: z.string().trim()
            })
        });

        return schema.parse(payload);
    }

    async validateCompany(company_id) {
        try {
            const Company = require('../../../database/models/Company');
            const company = await Company.findById(company_id).lean();
            
            if (!company) {
                throw new this.HttpError('La empresa especificada no existe.', 404, 'COMPANY_NOT_FOUND');
            }
            
            return company;
        } catch (error) {
            throw error;
        }
    }

    async validateEmployee(employee_id, company_id) {
        try {
            if (!employee_id) return null;
            
            const Employees = require('../../../database/models/Employees');
            const employee = await Employees.findOne({
                _id: employee_id,
                company: company_id,
                isArchived: false
            }).lean();
            
            if (!employee) {
                throw new this.HttpError('El empleado especificado no existe o no pertenece a esta empresa.', 404, 'EMPLOYEE_NOT_FOUND');
            }
            
            return employee;
        } catch (error) {
            throw error;
        }
    }

    async validateBoxName(name, company_id) {
        try {
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            const existingBox = await EmployeeBox.findOne({
                name: name,
                company: company_id,
                isArchived: false
            }).lean();
            
            if (existingBox) {
                throw new this.HttpError('Ya existe una caja con este nombre en la empresa.', 400, 'BOX_NAME_EXISTS');
            }
        } catch (error) {
            throw error;
        }
    }

    async createBox(validatedData) {
        try {
            const EmployeeBox = require('../../../database/models/EmployeeBox');
            
            const boxData = {
                name: validatedData.name,
                balance: validatedData.balance,
                company: validatedData.company_id,
                assigned_employee: validatedData.assigned_employee || null,
                created_by: {
                    _id: validatedData.user._id,
                    name: `${validatedData.user.name} ${validatedData.user.last_name}`.trim()
                }
            };
            
            const newBox = new EmployeeBox(boxData);
            const savedBox = await newBox.save();
            
            // Populate para retornar datos completos
            const populatedBox = await EmployeeBox.findById(savedBox._id)
                .populate('company', 'name')
                .populate('assigned_employee', 'name last_name email type_user')
                .lean();
            
            return populatedBox;
        } catch (error) {
            throw error;
        }
    }

    async exec(payload) {
        try {
            // Validar datos de entrada
            const validatedData = this.validateSchema(payload);
            
            // Validar que la empresa existe
            await this.validateCompany(validatedData.company_id);
            
            // Validar que el empleado existe y pertenece a la empresa (si se especifica)
            await this.validateEmployee(validatedData.assigned_employee, validatedData.company_id);
            
            // Validar que no existe otra caja con el mismo nombre en la empresa
            await this.validateBoxName(validatedData.name, validatedData.company_id);
            
            // Crear la caja
            const createdBox = await this.createBox(validatedData);
            
            return createdBox;
        } catch (error) {
            throw error;
        }
    }
}
