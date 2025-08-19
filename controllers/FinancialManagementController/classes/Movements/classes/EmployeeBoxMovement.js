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
            const { target, source, user, permissions } = payload;
            const EmployeeBox = require('../../../../../database/models/EmployeeBox');
            const userPermissions = permissions || new Set();
            const isAdmin = user.user_type === 'admin' || user.user_type === 'development';

            // Admin siempre puede hacer transacciones
            if (isAdmin) {
                return true;
            }

            // Verificar permisos granulares
            if (userPermissions.has('create_any_box_transactions')) {
                // Puede crear transacciones en cualquier caja
                return true;
            } else if (userPermissions.has('create_employee_box_transactions')) {
                // Solo puede hacer transacciones en su caja asignada
                const boxes = await EmployeeBox.find({
                    _id: { $in: [target, source].filter(Boolean) },
                    assigned_employee: user._id,
                    isArchived: false
                }).lean();

                if (boxes.length === 0) {
                    throw new this.#HttpError(
                        'No tienes permisos para realizar transacciones con esta caja. Solo puedes operar con tu caja asignada.',
                        403,
                        'INSUFFICIENT_PERMISSIONS'
                    );
                }
            } else {
                throw new this.#HttpError(
                    'No tienes permisos para crear transacciones en cajas de empleados.',
                    403,
                    'INSUFFICIENT_PERMISSIONS'
                );
            }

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
