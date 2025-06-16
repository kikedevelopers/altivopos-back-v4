/**
 * Módulo para centralizar la lógica de debounce de streams de MongoDB
 * Evita emisiones redundantes cuando múltiples streams detectan los mismos cambios
 */

const debounce = require('./debounce');

// Mapa global para almacenar funciones debounced por tipo y compañía
const debouncedStreamHandlers = new Map();

/**
 * Obtiene o crea una función debounced para un stream específico
 * @param {string} streamType - Tipo de stream (ej: 'invoice', 'table')
 * @param {string} companyId - ID de la compañía
 * @param {Function} callback - Función a ejecutar después del debounce
 * @param {number} wait - Tiempo de espera en ms para el debounce
 * @returns {Function} - Función debounced
 */
function getDebouncedStreamHandler(streamType, companyId, callback, wait = 1500) {
    const key = `${streamType}:${companyId}`;
    
    if (!debouncedStreamHandlers.has(key)) {
        console.log(`Configurando debounce centralizado para stream ${streamType} de compañía ${companyId}`);
        
        debouncedStreamHandlers.set(key, debounce(() => {
            console.log(`Ejecutando debounce centralizado para stream ${streamType} de compañía ${companyId}`);
            callback();
        }, wait));
    }
    
    return debouncedStreamHandlers.get(key);
}

/**
 * Cancela todos los debounces pendientes para un tipo de stream y compañía
 * @param {string} streamType - Tipo de stream (ej: 'invoice', 'table')
 * @param {string} companyId - ID de la compañía
 */
function cancelDebouncedStreamHandler(streamType, companyId) {
    const key = `${streamType}:${companyId}`;
    
    if (debouncedStreamHandlers.has(key)) {
        const handler = debouncedStreamHandlers.get(key);
        if (typeof handler.cancel === 'function') {
            handler.cancel();
        }
    }
}

module.exports = {
    getDebouncedStreamHandler,
    cancelDebouncedStreamHandler
};
