/**
 * MongoStreams.js
 * Implementación de patrón Singleton para streams de MongoDB
 * Este módulo gestiona instancias únicas de streams para diferentes colecciones
 * reduciendo el consumo de memoria al reutilizar los mismos streams entre conexiones
 */

const Pocket = require('../../database/models/Pocket');
const Movement = require('../../database/models/Movement');
const Bank = require('../../database/models/Bank');

// Objeto que almacenará las instancias únicas de los streams
const streams = {
    pocket: null,
    movement: null,
    bank: null,
    // Contador de referencias para cada stream
    references: {
        pocket: 0,
        movement: 0,
        bank: 0
    }
};

// Inicializar los streams inmediatamente para asegurar que estén disponibles
const initializeStreams = () => {
    try {
        getStream('pocket');
        getStream('movement');
        getStream('bank');
    } catch (error) {
        console.error('[MongoStreams] Error al inicializar streams:', error);
    }
};

// Listeners registrados por compañía
const companyListeners = {
    pocket: new Map(),
    movement: new Map(),
    bank: new Map()
};

/**
 * Obtiene o crea un stream para un modelo específico
 * @param {string} streamType - Tipo de stream ('pocket', 'movement' o 'bank')
 * @returns {Object} - Instancia del stream
 */
const getStream = (streamType) => {
    if (!streams[streamType]) {
        let model;

        switch (streamType) {
            case 'pocket':
                model = Pocket;
                break;
            case 'movement':
                model = Movement;
                break;
            case 'bank':
                model = Bank;
                break;
            default:
                throw new Error(`Tipo de stream no soportado: ${streamType}`);
        }

        streams[streamType] = model.watch([], { fullDocument: 'updateLookup' });
        setupGlobalListener(streamType);
    }

    // Incrementar contador de referencias
    streams.references[streamType]++;

    return streams[streamType];
};

/**
 * Configura un listener global para el stream que distribuye eventos a los listeners específicos de cada compañía
 * @param {string} streamType - Tipo de stream ('pocket' o 'movement')
 */
const setupGlobalListener = (streamType) => {
    // Eliminar listeners anteriores si existen para evitar duplicados
    if (streams[streamType].eventNames().includes('change')) {
        streams[streamType].removeAllListeners('change');
    }

    streams[streamType].on('change', async (change) => {
        try {
            const isValidObjectId = require('mongoose').isValidObjectId;
            const { fullDocument, operationType, documentKey, ns } = (change || {});

            // Asegurarnos de que tenemos el documento completo para operaciones de inserción y actualización
            if (["insert", "update", "replace"].includes(operationType) && fullDocument) {
                const { company } = fullDocument;

                if (isValidObjectId(company)) {
                    const companyId = company.toString();

                    let listeners = companyListeners[streamType].get(companyId) || [];

                    if (listeners.length === 0) {
                        for (const [key, value] of companyListeners[streamType].entries()) {
                            if (key.toString() === companyId.toString()) {
                                listeners = value;
                                break;
                            }
                        }
                    }

                    if (listeners.length > 0) {
                        listeners.forEach(callback => {
                            try {
                                callback(change);
                            } catch (err) {
                                console.error(`Error en listener de ${streamType} para compañía ${companyId}:`, err);
                            }
                        });
                    }
                }
            }
        } catch (error) {
            console.error(`Error en listener global de ${streamType}:`, error);
        }
    });

    // Manejar errores en el stream
    streams[streamType].on('error', (error) => {
        console.error(`[${streamType}] Error en el stream:`, error);
    });
};

/**
 * Registra un listener para una compañía específica
 * @param {string} streamType - Tipo de stream ('pocket', 'movement' o 'bank')
 * @param {string|Object} companyId - ID de la compañía
 * @param {string} moduleId - ID del módulo que registra el listener (para identificarlo)
 * @param {Function} callback - Función a ejecutar cuando ocurra un cambio para esta compañía
 * @returns {Function} - Función para eliminar el listener
 */
const registerCompanyListener = (streamType, companyId, moduleId, callback) => {
    // Asegurar que companyId sea un string para consistencia
    const companyIdStr = companyId?.toString();

    if (!companyListeners[streamType].has(companyIdStr)) {
        companyListeners[streamType].set(companyIdStr, []);
    }

    // Agregar una propiedad al callback para identificar el módulo
    callback._moduleId = moduleId;

    companyListeners[streamType].get(companyIdStr).push(callback);

    // Devolver función para eliminar este listener
    return () => {
        const listeners = companyListeners[streamType].get(companyIdStr) || [];
        const index = listeners.indexOf(callback);
        if (index !== -1) {
            listeners.splice(index, 1);

            // Si no quedan listeners para esta compañía, eliminar la entrada
            if (listeners.length === 0) {
                companyListeners[streamType].delete(companyIdStr);
            }
        }
    };
};

/**
 * Libera un stream cuando ya no se necesita
 * @param {string} streamType - Tipo de stream ('pocket' o 'movement')
 */
const releaseStream = (streamType) => {
    if (streams[streamType] && streams.references[streamType] > 0) {
        streams.references[streamType]--;

        // Si no hay más referencias, cerrar el stream
        if (streams.references[streamType] === 0) {
            streams[streamType].close();
            streams[streamType] = null;
        }
    }
};

module.exports = {
    getPocketStream: () => getStream('pocket'),
    getMovementStream: () => getStream('movement'),
    getBankStream: () => getStream('bank'),

    registerPocketListener: (companyId, moduleId, callback) => {
        getStream('pocket'); // Asegurar que el stream está creado
        return registerCompanyListener('pocket', companyId, moduleId, callback);
    },
    registerMovementListener: (companyId, moduleId, callback) => {
        getStream('movement'); // Asegurar que el stream está creado
        return registerCompanyListener('movement', companyId, moduleId, callback);
    },
    registerBankListener: (companyId, moduleId, callback) => {
        getStream('bank'); // Asegurar que el stream está creado
        return registerCompanyListener('bank', companyId, moduleId, callback);
    },

    removePocketListener: (companyId, moduleId) => {
        // Convertir a string para consistencia
        const companyIdStr = companyId?.toString();

        if (!companyListeners.pocket.has(companyIdStr)) {
            return;
        }

        const listeners = companyListeners.pocket.get(companyIdStr);
        const filteredListeners = listeners.filter(callback => callback._moduleId !== moduleId);

        if (filteredListeners.length === 0) {
            companyListeners.pocket.delete(companyIdStr);
        } else {
            companyListeners.pocket.set(companyIdStr, filteredListeners);
        }
    },
    removeMovementListener: (companyId, moduleId) => {
        // Convertir a string para consistencia
        const companyIdStr = companyId?.toString();

        if (!companyListeners.movement.has(companyIdStr)) {
            return;
        }

        const listeners = companyListeners.movement.get(companyIdStr);

        const filteredListeners = listeners.filter(callback => callback._moduleId !== moduleId);

        if (filteredListeners.length === 0) {
            companyListeners.movement.delete(companyIdStr);
        } else {
            companyListeners.movement.set(companyIdStr, filteredListeners);
        }
    },
    removeBankListener: (companyId, moduleId) => {
        // Convertir a string para consistencia
        const companyIdStr = companyId?.toString();

        if (!companyListeners.bank.has(companyIdStr)) {
            return;
        }

        const listeners = companyListeners.bank.get(companyIdStr);

        const filteredListeners = listeners.filter(callback => callback._moduleId !== moduleId);

        if (filteredListeners.length === 0) {
            companyListeners.bank.delete(companyIdStr);
        } else {
            companyListeners.bank.set(companyIdStr, filteredListeners);
        }
    },

    releasePocketStream: () => releaseStream('pocket'),
    releaseMovementStream: () => releaseStream('movement'),
    releaseBankStream: () => releaseStream('bank')
};

// Inicializar los streams inmediatamente al cargar el módulo
initializeStreams();
