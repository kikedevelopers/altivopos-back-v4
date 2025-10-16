const fs = require('fs');
const path = require('path');

/**
 * Sistema de logging para el proceso de migración
 */

class Logger {
    constructor() {
        this.logDir = path.join(__dirname, '../logs');
        this.currentLogFile = null;
        this.stats = {
            total: 0,
            success: 0,
            errors: 0,
            warnings: 0,
            skipped: 0,
        };
        
        // Crear directorio de logs si no existe
        if (!fs.existsSync(this.logDir)) {
            fs.mkdirSync(this.logDir, { recursive: true });
        }
    }

    /**
     * Inicia un nuevo archivo de log para una migración
     */
    startLog(companyId) {
        const timestamp = new Date().toISOString().replace(/:/g, '-').split('.')[0];
        const filename = `migration_${companyId}_${timestamp}.log`;
        this.currentLogFile = path.join(this.logDir, filename);
        
        this.write('='.repeat(80));
        this.write(`INICIO DE MIGRACIÓN - Company ID: ${companyId}`);
        this.write(`Fecha: ${new Date().toLocaleString('es-ES')}`);
        this.write('='.repeat(80));
        this.write('');
        
        return this.currentLogFile;
    }

    /**
     * Escribe en el archivo de log
     */
    write(message) {
        const timestamp = new Date().toISOString();
        const logMessage = `[${timestamp}] ${message}\n`;
        
        if (this.currentLogFile) {
            fs.appendFileSync(this.currentLogFile, logMessage);
        }
        console.log(message);
    }

    /**
     * Log de información
     */
    info(message) {
        this.write(`ℹ INFO: ${message}`);
    }

    /**
     * Log de éxito
     */
    success(message) {
        this.write(`✓ SUCCESS: ${message}`);
        this.stats.success++;
    }

    /**
     * Log de error
     */
    error(message, error = null) {
        this.write(`✗ ERROR: ${message}`);
        if (error) {
            this.write(`  Detalles: ${error.message}`);
            if (error.stack) {
                this.write(`  Stack: ${error.stack}`);
            }
        }
        this.stats.errors++;
    }

    /**
     * Log de advertencia
     */
    warning(message) {
        this.write(`⚠ WARNING: ${message}`);
        this.stats.warnings++;
    }

    /**
     * Log de elemento omitido
     */
    skip(message) {
        this.write(`⊘ SKIPPED: ${message}`);
        this.stats.skipped++;
    }

    /**
     * Log de progreso
     */
    progress(current, total, collection) {
        const percentage = ((current / total) * 100).toFixed(1);
        this.write(`⟳ PROGRESS: ${collection} - ${current}/${total} (${percentage}%)`);
    }

    /**
     * Finaliza el log con estadísticas
     */
    endLog() {
        this.write('');
        this.write('='.repeat(80));
        this.write('ESTADÍSTICAS DE MIGRACIÓN');
        this.write('='.repeat(80));
        this.write(`Total de operaciones: ${this.stats.total}`);
        this.write(`Exitosas: ${this.stats.success}`);
        this.write(`Errores: ${this.stats.errors}`);
        this.write(`Advertencias: ${this.stats.warnings}`);
        this.write(`Omitidas: ${this.stats.skipped}`);
        this.write('='.repeat(80));
        this.write(`FIN DE MIGRACIÓN - ${new Date().toLocaleString('es-ES')}`);
        this.write('='.repeat(80));
    }

    /**
     * Obtiene las estadísticas actuales
     */
    getStats() {
        return { ...this.stats };
    }

    /**
     * Reinicia las estadísticas
     */
    resetStats() {
        this.stats = {
            total: 0,
            success: 0,
            errors: 0,
            warnings: 0,
            skipped: 0,
        };
    }
}

module.exports = new Logger();