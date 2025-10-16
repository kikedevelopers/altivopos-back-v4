/**
 * Mapeador de IDs para mantener referencias entre V3 y V4
 */

class IdMapper {
    constructor() {
        this.mappings = new Map();
    }

    /**
     * Registra un mapeo de ID antiguo a nuevo
     */
    set(collection, oldId, newId) {
        const key = `${collection}:${oldId}`;
        this.mappings.set(key, newId);
    }

    /**
     * Obtiene el nuevo ID correspondiente a un ID antiguo
     */
    get(collection, oldId) {
        const key = `${collection}:${oldId}`;
        return this.mappings.get(key);
    }

    /**
     * Verifica si existe un mapeo
     */
    has(collection, oldId) {
        const key = `${collection}:${oldId}`;
        return this.mappings.has(key);
    }

    /**
     * Obtiene todos los mapeos de una colección
     */
    getAll(collection) {
        const result = {};
        for (const [key, value] of this.mappings.entries()) {
            if (key.startsWith(`${collection}:`)) {
                const oldId = key.split(':')[1];
                result[oldId] = value;
            }
        }
        return result;
    }

    /**
     * Limpia todos los mapeos
     */
    clear() {
        this.mappings.clear();
    }

    /**
     * Obtiene estadísticas de mapeos
     */
    getStats() {
        const stats = {};
        for (const key of this.mappings.keys()) {
            const collection = key.split(':')[0];
            stats[collection] = (stats[collection] || 0) + 1;
        }
        return stats;
    }
}

module.exports = new IdMapper();