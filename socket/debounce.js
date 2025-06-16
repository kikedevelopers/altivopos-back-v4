/**
 * Implementa un sistema de debounce para evitar múltiples emisiones de eventos en un corto período de tiempo
 * @param {Function} func - Función a ejecutar después del debounce
 * @param {number} wait - Tiempo de espera en milisegundos
 * @param {boolean} immediate - Si es true, ejecuta la función inmediatamente en lugar de esperar
 * @returns {Function} - Función con debounce aplicado
 */
module.exports = function debounce(func, wait = 300, immediate = false) {
    let timeout;
    let lastArgs;
    let lastThis;
    let result;
    
    // Función que se ejecutará después del tiempo de espera
    const later = function() {
        timeout = null;
        if (!immediate) {
            result = func.apply(lastThis, lastArgs);
            lastThis = lastArgs = null;
        }
    };
    
    // Función debounced que se devolverá
    const debounced = function(...args) {
        lastArgs = args;
        lastThis = this;
        
        const callNow = immediate && !timeout;
        
        // Limpiar el timeout anterior si existe
        if (timeout) {
            clearTimeout(timeout);
        }
        
        // Establecer un nuevo timeout
        timeout = setTimeout(later, wait);
        
        // Si es immediate, ejecutar la función ahora
        if (callNow) {
            result = func.apply(this, args);
            lastThis = lastArgs = null;
        }
        
        return result;
    };
    
    // Método para cancelar el debounce
    debounced.cancel = function() {
        if (timeout) {
            clearTimeout(timeout);
            timeout = null;
            lastThis = lastArgs = null;
        }
    };
    
    return debounced;
};
