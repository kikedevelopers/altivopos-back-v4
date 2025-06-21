// services/redisService.js
const redisClient = require('../redis/config');

class Redis {
    /**
     * Guarda un valor en Redis con tiempo de expiración opcional
     * @param {string} key - Clave para almacenar el valor
     * @param {any} value - Valor a almacenar (se convertirá a JSON)
     * @param {number} expireTime - Tiempo de expiración en segundos (opcional)
     */
    static async set(key, value, expireTime = null) {
        try {
            const stringValue = JSON.stringify(value);
            if (expireTime) {
                await redisClient.setEx(key, expireTime, stringValue);
            } else {
                await redisClient.set(key, stringValue);
            }
            return true;
        } catch (error) {
            console.error(`Error al guardar en Redis [${key}]:`, error);
            return false;
        }
    }

    /**
     * Obtiene un valor de Redis
     * @param {string} key - Clave a buscar
     * @returns {any} - Valor decodificado o null si no existe
     */
    static async get(key) {
        try {
            const value = await redisClient.get(key);
            return value ? JSON.parse(value) : null;
        } catch (error) {
            console.error(`Error al obtener de Redis [${key}]:`, error);
            return null;
        }
    }

    /**
     * Elimina una clave de Redis
     * @param {string} key - Clave a eliminar
     */
    static async delete(key) {
        try {
            await redisClient.del(key);
            return true;
        } catch (error) {
            console.error(`Error al eliminar de Redis [${key}]:`, error);
            return false;
        }
    }

    /**
     * Verifica si una clave existe en Redis
     * @param {string} key - Clave a verificar
     * @returns {boolean} - true si existe, false si no existe
     */
    static async exists(key) {
        try {
            return await redisClient.exists(key) === 1;
        } catch (error) {
            console.error(`Error al verificar existencia en Redis [${key}]:`, error);
            return false;
        }
    }

    /**
     * Guarda un hash map en Redis
     * @param {string} key - Clave del hash
     * @param {object} data - Objeto a almacenar
     */
    static async hSet(key, data) {
        try {
            await redisClient.hSet(key, data);
            return true;
        } catch (error) {
            console.error(`Error al guardar hash en Redis [${key}]:`, error);
            return false;
        }
    }

    /**
     * Obtiene un hash completo de Redis
     * @param {string} key - Clave del hash
     * @returns {object} - Objeto con todos los campos
     */
    static async hGetAll(key) {
        try {
            return await redisClient.hGetAll(key);
        } catch (error) {
            console.error(`Error al obtener hash de Redis [${key}]:`, error);
            return null;
        }
    }

    /**
     * Elimina todas las claves que coincidan con un patrón
     * @param {string} pattern - Patrón de claves a eliminar (ej: 'prefix:*')
     * @returns {boolean} - true si se eliminaron claves, false si hubo error
     */
    static async deletePattern(pattern) {
        try {
            // Buscar todas las claves que coincidan con el patrón
            const keys = await redisClient.keys(pattern);
            
            if (keys.length > 0) {
                // Eliminar todas las claves encontradas
                await redisClient.del(keys);
                console.log(`Se eliminaron ${keys.length} claves con el patrón [${pattern}]`);
            } else {
                console.log(`No se encontraron claves con el patrón [${pattern}]`);
            }
            
            return true;
        } catch (error) {
            console.error(`Error al eliminar claves con patrón [${pattern}]:`, error);
            return false;
        }
    }
}

module.exports = Redis;