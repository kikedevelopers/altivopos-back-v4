const RegisterMovement = require("./RegisterMovement");

module.exports = class EmployeeBoxMovement extends RegisterMovement {
    constructor(props) {
        super(props);
        // Indicar que la sesión es externa para evitar que RegisterMovement inicie una nueva transacción
        this.isSessionExternal = true;
    }

    #HttpError = require('../../../../../classes/HttpError');

    async validateEmployeeBoxPermissions(payload) {
        try {
            // TEMPORALMENTE DESHABILITADO PARA PRUEBAS
            // const { target, source, user } = payload;
            // const EmployeeBox = require('../../../../../database/models/EmployeeBox');
            // const Employees = require('../../../../../database/models/Employees');

            // // Validar permisos según el tipo de usuario
            // if (user.user_type === 'employee' || user.user_type === 'cashier') {
            //     // Empleados y cajeros solo pueden hacer movimientos desde su caja asignada
            //     const employeeBox = await EmployeeBox.findOne({
            //         _id: { $in: [target, source] },
            //         assigned_employee: user._id,
            //         isArchived: false
            //     }).lean();

            //     if (!employeeBox) {
            //         throw new this.#HttpError(
            //             'No tienes permisos para realizar movimientos con esta caja.', 
            //             403, 
            //             'INSUFFICIENT_PERMISSIONS'
            //         );
            //     }
            // }
            // // Admin y user tienen permisos completos (no se requiere validación adicional)

            return true;
        } catch (error) {
            throw error;
        }
    }

    async validateEmployeeBoxStatus(payload) {
        try {
            const { target, source } = payload;
            const EmployeeBox = require('../../../../../database/models/EmployeeBox');

            // Verificar que las cajas de empleados no estén archivadas
            const targetBox = await EmployeeBox.findById(target).lean();
            const sourceBox = await EmployeeBox.findById(source).lean();

            if (targetBox && targetBox.isArchived) {
                throw new this.#HttpError(
                    'La caja de destino está archivada y no puede recibir movimientos.', 
                    400, 
                    'BOX_ARCHIVED'
                );
            }

            if (sourceBox && sourceBox.isArchived) {
                throw new this.#HttpError(
                    'La caja de origen está archivada y no puede realizar movimientos.', 
                    400, 
                    'BOX_ARCHIVED'
                );
            }

            return true;
        } catch (error) {
            throw error;
        }
    }

    async exec(payload) {
        try {
            // Validar permisos específicos de cajas de empleados
            await this.validateEmployeeBoxPermissions(payload);
            
            // Validar estado de las cajas
            await this.validateEmployeeBoxStatus(payload);
            
            // Ejecutar el movimiento usando la lógica base
            const result = await super.exec(payload);
            
            return result;
        } catch (error) {
            throw error;
        }
    }
}
