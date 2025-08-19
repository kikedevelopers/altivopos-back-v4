const mongoose = require('mongoose');
const EmployeeBoxModel = require('../../../database/models/EmployeeBox');

class TransferBetweenBoxes {
    async execute(payload) {
        const {
            sourceBoxId,
            targetBoxId,
            amount,
            description,
            userId
        } = payload;

        const session = await mongoose.startSession();
        
        try {
            session.startTransaction();

            // Obtener las cajas y verificar saldos
            const sourceBox = await EmployeeBoxModel.findById(sourceBoxId).session(session);
            const targetBox = await EmployeeBoxModel.findById(targetBoxId).session(session);

            if (!sourceBox || !targetBox) {
                throw new Error('Una o ambas cajas no existen');
            }

            if (sourceBox.balance < amount) {
                throw new Error('Saldo insuficiente en la caja origen');
            }

            // Actualizar saldos
            const timestamp = new Date();
            
            // Actualizar caja origen
            await EmployeeBoxModel.findByIdAndUpdate(
                sourceBoxId,
                {
                    $inc: { balance: -amount },
                    $push: {
                        movements: {
                            type: 'TRANSFER_OUT',
                            amount: -amount,
                            description,
                            relatedBoxId: targetBoxId,
                            timestamp,
                            userId
                        }
                    }
                },
                { session, new: true }
            );

            // Actualizar caja destino
            await EmployeeBoxModel.findByIdAndUpdate(
                targetBoxId,
                {
                    $inc: { balance: amount },
                    $push: {
                        movements: {
                            type: 'TRANSFER_IN',
                            amount: amount,
                            description,
                            relatedBoxId: sourceBoxId,
                            timestamp,
                            userId
                        }
                    }
                },
                { session, new: true }
            );

            await session.commitTransaction();

            return {
                success: true,
                message: 'Transferencia realizada con éxito',
                timestamp
            };

        } catch (error) {
            await session.abortTransaction();
            throw error;
        } finally {
            session.endSession();
        }
    }
}

module.exports = TransferBetweenBoxes;
