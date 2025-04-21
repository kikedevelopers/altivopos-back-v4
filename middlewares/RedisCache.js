// middlewares/redisCache.js
const Redis = require('../classes/Redis');
const { SuccessResponse } = require('../utils/AppResponse');
const routeLocals = require('../utils/RouteLocals');

/**
 * Middleware de caché que comprueba si la respuesta está en Redis
 * @param {string} keyPrefix - Prefijo para la clave (ej: 'users', 'products')
 * @param {number} expireTime - Tiempo de expiración en segundos
 * @param {function} getCustomKey - Función opcional para generar clave personalizada
 */
const redisCache = (keyPrefix, getCustomKey = null) => {
    return async (req, res, next) => {
        try {
            // Crear clave usando el prefijo y la URL o una función personalizada
            const key = getCustomKey
                ? getCustomKey( routeLocals(req) )
                : `cache:${keyPrefix}:${req.originalUrl}`;

            // Intentar obtener datos de la caché
            const cachedData = await Redis.get(key);

            if (cachedData) {
                console.log(`Datos obtenidos de caché: ${key}`);
                return res.status(201).json(SuccessResponse({
                    message: `Datos obtenidos de caché: ${key}`,
                    payload: cachedData
                }))
            }

            req.locals.redis_cache_key = key;

            next();
        } catch (error) {
            console.error('Error en middleware de caché:', error);
            next();
        }
    };
};

module.exports = redisCache;