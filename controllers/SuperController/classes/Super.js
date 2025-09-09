module.exports = class Super {
    constructor() { }

    static async getAllOwners() {
        try {
            const FindOwners = require('./FindOwners')
            const findOwners = new FindOwners()
            const owners = await findOwners.all()
            return owners
        } catch (error) {
            throw error
        }
    }

    static async getAllTypePointOfSales() {
        try {
            const FindTypePointOfSales = require('./FindTypePointOfSales')
            const findTypePointOfSales = new FindTypePointOfSales()
            const results = await findTypePointOfSales.all()
            return results
        } catch (error) {
            throw error
        }
    }

    static async getConfigCompany({ company_id, include_data }) {
        try {
            const FindCompany = require('./FindCompany')
            const findCompany = new FindCompany({ company_id })
            const results = await findCompany.getConfig({ include_data })
            return results
        } catch (error) {
            throw error
        }
    }

    static async updateTypePointOfSaleCompany({ company_id, user, ...rest }) {
        try {
            const UpdateCompanySetting = require('./UpdateCompanySetting')
            const updateCompanySetting = new UpdateCompanySetting({ company_id })
            const results = await updateCompanySetting.updatePointOfSaleType({ ...rest, user })
            return results
        } catch (error) {
            throw error
        }
    }

    static async toggleElectronicBillingMode({ company_id, ...rest }) {
        try {
            const UpdateCompanySetting = require('./UpdateCompanySetting')
            const updateCompanySetting = new UpdateCompanySetting({ company_id })
            const results = await updateCompanySetting.toggleElectronicBillingMode({ ...rest })
            return results
        } catch (error) {
            throw error
        }
    }

    static async saveAdminAccount(payload) {
        try {
            const SaveAdminAccount = require('./SaveAdminAccount')
            const saveAdminAccount = new SaveAdminAccount()
            const results = await saveAdminAccount.exec(payload)
            return results
        } catch (error) {
            throw error
        }
    }

    static async createDataBackup(payload) {
        const { exec } = require('child_process');
        const path = require('path');
        const fs = require('fs');
        const util = require('util');
        const execAsync = util.promisify(exec);
        const dayjs = require('dayjs');
        const getEnv = require('../../../utils/getEnv');
        const DatabaseBackup = require('../../../database/models/DatabaseBackup');
        const os = require('os');

        try {
            const backupDir = path.join(__dirname, '../../../backups');
            const backupFileName = `${dayjs().format('YYYY-MM-DD-HH-mm-ss')}.backup`;
            const backupPath = path.join(backupDir, backupFileName);

            // Detectar el sistema operativo
            const platform = os.platform();
            const isLinux = platform === 'linux';

            console.log(`Sistema operativo detectado: ${platform}`);

            // Crear el directorio de backups si no existe
            if (!fs.existsSync(backupDir)) {
                // Crear el directorio con permisos recursivos
                fs.mkdirSync(backupDir, { recursive: true });
                console.log(`Directorio de backups creado: ${backupDir}`);

                // Solo ejecutar comandos específicos de Linux si estamos en Linux
                if (isLinux) {
                    try {
                        // Asignar permisos 755 (lectura, escritura y ejecución para el propietario, lectura y ejecución para otros)
                        await execAsync(`chmod -R 755 ${backupDir}`);
                        console.log(`Permisos asignados correctamente al directorio: ${backupDir}`);
        
                        // Cambiar el grupo a root (requiere privilegios de sudo)
                        try {
                            await execAsync(`sudo chgrp -R root ${backupDir}`);
                            console.log(`Grupo root asignado correctamente al directorio: ${backupDir}`);
                        } catch (error) {
                            console.error(`Error al cambiar el grupo del directorio: ${error.message}`);
                            console.log('Continuando con el backup a pesar del error de cambio de grupo...');
                        }
                    } catch (error) {
                        console.error(`Error al establecer permisos en Linux: ${error.message}`);
                        console.log('Continuando con el backup a pesar del error de permisos...');
                    }
                }
            }

            // Construir el comando mongodump
            const url = getEnv('DB_HOST');
            let mongodumpCommand = `mongodump --uri="${url}" --archive=${backupPath}`;

            // Ejecutar el comando
            await execAsync(mongodumpCommand);
            console.log(`Respaldo completado con éxito. Archivo guardado en: ${backupPath}`);

            // Asignar permisos al archivo solo en Linux
            if (isLinux) {
                try {
                    await execAsync(`chmod 644 ${backupPath}`);
                    console.log(`Permisos asignados correctamente al archivo: ${backupPath}`);
                } catch (error) {
                    console.error(`Error al asignar permisos al archivo: ${error.message}`);
                    console.log('El backup se completó, pero no se pudieron establecer permisos específicos.');
                }
            }

            const backup = await DatabaseBackup.create({ path: `/backups/${backupFileName}` })

            return backup
        } catch (error) {
            console.error('Error en createDataBackup:', error);
            throw error;
        }
    }

    static async getDataBaseBackups() {
        try {
            const DatabaseBackup = require('../../../database/models/DatabaseBackup')
            const backups = await DatabaseBackup.find({})
                .select({ path: 1, createdAt: 1 })
                .sort({ createdAt: -1 })
                .lean()
            return backups
        } catch (error) {
            throw error
        }
    }

}