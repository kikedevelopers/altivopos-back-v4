// database/redis/config.js
const { createClient } = require('redis');
const getEnv = require('../utils/getEnv');

// Opciones de configuración
const redisConfig = {
  url: getEnv('REDIS_URL') || 'redis://localhost:6379',
  socket: {
    reconnectStrategy: (retries) => {
      if (retries > 20) {
        console.log("Demasiados intentos de reconexión. Conexión Redis terminada");
        return new Error("Demasiados reintentos.");
      } else {
        return retries * 500;
      }
    },
    connectTimeout: 10000 // 10 segundos
  }
};

// Crear cliente Redis
const redis_client = createClient(redisConfig);

// Manejar eventos
redis_client.on('error', (err) => console.error('Error en cliente Redis:', err));
redis_client.on('connect', () => console.log('Conectado a Redis'));
redis_client.on('reconnecting', () => console.log('Reconectando a Redis...'));
redis_client.on('ready', () => console.log('Cliente Redis listo'));

// Inicializar conexión
(async () => {
  try {
    await redis_client.connect();
  } catch (err) {
    console.error('Error al conectar con Redis:', err);
  }
})();

module.exports = redis_client;