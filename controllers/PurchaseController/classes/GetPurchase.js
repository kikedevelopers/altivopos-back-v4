const HttpError = require('../../../classes/HttpError')

module.exports = class GetPurchase {
    constructor() {
        this.purchase_model = require('../../../database/models/Purchases');
        this.provider_model = require('../../../database/models/Provider');
        this.model_product = require('../../../database/models/Product')
        this.model_pocket = require('../../../database/models/Pocket')
        this.model_company_pocket = require('../../../database/models/Company')
        this.model_type_payments = require('../../../database/models/TypePaymentsMode')
        this.mongoose_types = require('mongoose').Types;
        this.purchase = null
    }

    async all({ company_id, archived = 0 }) {
        try {
            this.purchase = await this.purchase_model.find({
                company: company_id,
                ...this.isArchived(archived)
            })
                .select(this.selectFields)
                .lean()
            return this.purchase
        } catch (error) {
            throw error
        }
    }
    async one({ purchase_id, company_id, isArchived }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(purchase_id) === false) throw new HttpError('El identificador de la compra no es valido.', 400, 'INVALID_ID')
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            this.purchase = await this.purchase_model.findOne({
                _id: purchase_id,
                company: company_id,
                ...this.isArchived(isArchived)
            })
                .select(this.selectFields)
                .lean()
            return this.purchase
        } catch (error) {
            throw error
        }
    }

    async providers({ company_id, archived = 0 }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            const providers = await this.provider_model.find({
                company: company_id,
                ...this.isArchived(archived)
            })
                .select({
                    _id: 1,
                    name: 1,
                    balance: 1
                })
                .lean()


            return providers
        } catch (error) {
            throw error
        }
    }
    async productsByPurchase({ company_id, archived = 0 }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
            const products = await this.model_product.find({
                company: company_id,
                isCompound: false,
                ...this.isArchived(archived)
            })
                .select({
                    _id: 1,
                    name: 1,
                    stock: 1,
                    cost: 1
                })
                .lean()

            return products
        } catch (error) {
            throw error
        }
    }

    async pocketPurchase({ company_id, archived = 0 }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
            const pockets = await this.model_pocket.find({
                company: company_id,
                ...this.isArchived(archived)
            })
                .select({
                    _id: 1,
                    name: 1,
                    balance: 1
                })
                .lean()

            return pockets
        } catch (error) {
            throw error
        }
    }

    async companyPocket({ company_id, archived = 0 }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            // Find the company by company_id directly
            const company = await this.model_company_pocket.findById(company_id).lean();

            // Create a pocket-like object from the company data
            const companyPocket = {
                _id: company._id,
                name: company.name,
                balance: company.balance,
            };

            return companyPocket;

        } catch (error) {
            throw error;
        }
    }

    async paymentMethods() {
        try {
            const paymentMethods = await this.model_type_payments.find().lean()
            return paymentMethods
        } catch (error) {
            throw error
        }
    }

    async purchaseReport({ company_id, payment_method = 'credit', min_date, max_date, group_by, archived = 0, provider, invoice_number, isArchived, paid, date_range = 'created_at' }) {
        console.log('\n\n======== INICIO DE REPORTE DE COMPRAS ========');
        console.log('Parámetros recibidos:', { 
            company_id, 
            payment_method, 
            min_date, 
            max_date, 
            group_by, 
            archived, 
            provider, 
            invoice_number, 
            isArchived, 
            paid, 
            date_range 
        });
        try {
            // Construir el filtro base
            const filter = {
                company: company_id
            }
            console.log('Filtro base:', filter);
            
            // Manejar el estado de archivo (isArchived o archived)
            if (isArchived !== undefined) {
                // Convertir a booleano correctamente, manejando tanto strings como booleanos
                if (typeof isArchived === 'string') {
                    filter.isArchived = isArchived.toLowerCase() === 'true';
                } else {
                    filter.isArchived = Boolean(isArchived);
                }
                console.log(`Aplicando filtro isArchived explícito: ${filter.isArchived} (tipo: ${typeof filter.isArchived})`);
            } else if (archived !== undefined) {
                const archivedFilter = this.isArchived(archived);
                if (Object.keys(archivedFilter).length > 0) {
                    Object.assign(filter, archivedFilter);
                    console.log(`Aplicando filtro isArchived por defecto: ${JSON.stringify(archivedFilter)}`);
                } else {
                    console.log('No se aplicó filtro isArchived por defecto');
                }
            } else {
                console.log('No se aplicó ningún filtro de archivo');
            }

            // Filtro por método de pago
            if (payment_method && payment_method !== 'all') {
                // IMPORTANTE: El campo en el modelo se llama method_payment, no payment_method
                filter.method_payment = payment_method;
                console.log(`Aplicando filtro por método de pago (method_payment): ${payment_method}`);
            } else {
                console.log('No se aplicó filtro por método de pago o se seleccionó "all"');
            }
            
            // Filtro por proveedor
            if (provider && this.mongoose_types.ObjectId.isValid(provider)) {
                filter.provider = this.mongoose_types.ObjectId(provider);
            }
            
            // Caso de uso 3: Filtro mejorado por número de factura
            if (invoice_number) {
                // Usar una expresión regular para buscar coincidencias parciales
                // con opción 'i' para que sea insensible a mayúsculas/minúsculas
                filter.invoice_number = { $regex: invoice_number, $options: 'i' };
                console.log(`Filtrando por número de factura: ${invoice_number}`);
            }

            // Determinar qué campo de fecha usar según date_range
            let dateField = 'createdAt'; // Por defecto
            
            // Caso de uso 1: Si date_range es 'not_range', no aplicar filtros de fecha
            if (date_range === 'not_range') {
                // Eliminamos cualquier filtro de fecha que pudiera haberse aplicado anteriormente
                if (filter.createdAt) delete filter.createdAt;
                if (filter.billing_date) delete filter.billing_date;
                console.log('Ignorando filtros de fecha porque date_range es not_range');
            } 
            // Caso de uso adicional: Filtrar por fecha de creación o fecha de facturación
            else {
                // Seleccionar el campo de fecha apropiado según date_range
                if (date_range === 'billing_date') {
                    dateField = 'billing_date';
                    console.log('Filtrando por fecha de facturación (billing_date)');
                } else if (date_range === 'created_at') {
                    dateField = 'createdAt'; // Usar el campo createdAt para fecha de creación
                    console.log('Filtrando por fecha de creación (createdAt)');
                }
                
                // Aplicar filtros de fecha solo si date_range no es 'not_range'
                if (min_date || max_date) {
                    filter[dateField] = {};
                    
                    if (min_date) {
                        const minDateObj = this.parseDate(min_date);
                        if (minDateObj) {
                            filter[dateField].$gte = minDateObj;
                            console.log(`Aplicando fecha mínima ${min_date} al campo ${dateField}`);
                        }
                    }
                    
                    if (max_date) {
                        const maxDateObj = this.parseDate(max_date);
                        if (maxDateObj) {
                            // Establecer la hora al final del día para incluir todo el día
                            maxDateObj.setHours(23, 59, 59, 999);
                            filter[dateField].$lte = maxDateObj;
                            console.log(`Aplicando fecha máxima ${max_date} al campo ${dateField}`);
                        }
                    }
                }
            }
            
            console.log('\n\n======== FILTRO FINAL APLICADO ========');
            console.log(JSON.stringify(filter, null, 2));
            
            try {
                this.purchase = await this.purchase_model.find(filter)
                    .select(this.selectFields)
                    .populate([
                        {
                            path: 'purchase_lines',
                            select: '-updatedAt -company'
                        },
                        {
                            path: 'purchase_payments',
                            select: '-updatedAt -company'
                        },
                        {
                            path: 'provider',
                            select: '-updatedAt -company'
                        }
                    ])
                    .sort({ createdAt: -1 })
                    .lean()
                
                console.log(`\n\n======== RESULTADO DE LA CONSULTA ========`);
                console.log(`Se encontraron ${this.purchase.length} compras`);
            } catch (dbError) {
                console.error('Error en la consulta a la base de datos:', dbError);
                throw dbError;
            }
    
            // IMPORTANTE: Primero calculamos el balance dinámicamente para cada compra
            // Este balance es la diferencia entre el total de la compra y la suma de los pagos realizados
            console.log('Calculando balance dinámico para cada compra...');
            this.purchase = this.purchase.map(purchase => {
                // Calcular la suma de todos los pagos realizados
                const totalPayments = purchase.purchase_payments?.reduce((sum, payment) => {
                    return sum + (payment.amount || 0);
                }, 0) || 0;
    
                // Calcular el balance (total - pagos)
                const balance = purchase.total - totalPayments;
                
                // Determinar si está pagada o no basado en el balance
                const isPaid = balance <= 0;
                
                // Retornar la compra con el balance calculado y el estado de pago
                return {
                    ...purchase,
                    balance,
                    isPaid // Añadimos esta propiedad para facilitar el filtrado
                };
            });
            
            // DESPUÉS de calcular el balance, aplicamos el filtro de estado de pago
            const totalCompras = this.purchase.length;
            const comprasPagadas = this.purchase.filter(p => p.isPaid).length;
            const comprasNoPagadas = totalCompras - comprasPagadas;
            console.log(`Total de compras antes de filtrar por estado de pago: ${totalCompras} (Pagadas: ${comprasPagadas}, No pagadas: ${comprasNoPagadas})`);
            
            if (paid && paid !== 'all') {
                console.log(`Aplicando filtro por estado de pago: ${paid}`);
                this.purchase = this.purchase.filter(purchase => {
                    if (paid === 'paid') {
                        return purchase.balance <= 0; // Pagadas (balance cero o negativo)
                    } else if (paid === 'unpaid') {
                        return purchase.balance > 0; // No pagadas (balance positivo)
                    }
                    return true; // 'all' o valor no reconocido, mostrar todas
                });
                console.log(`Total de compras después de filtrar por estado de pago: ${this.purchase.length}`);
            } else {
                console.log('No se aplica filtro por estado de pago, mostrando todas las compras');
            }
    
            // Si se solicita agrupar por fecha, aún así mantenemos el formato esperado por el frontend
            // pero añadimos metadatos para que el frontend pueda agrupar los datos si es necesario
            if (group_by === 'date') {
                // Añadimos un campo group_date a cada compra para facilitar el agrupamiento en el frontend
                // El balance ya está calculado en el paso anterior, no lo modificamos
                this.purchase = this.purchase.map(purchase => {
                    const date = new Date(purchase.createdAt).toISOString().split('T')[0]; // Formato YYYY-MM-DD
                    // Aseguramos que el balance calculado anteriormente se mantiene
                    return {
                        ...purchase,
                        group_date: date // Añadir esta propiedad para que el frontend pueda agrupar
                    };
                });
                
                // Ordenar por fecha (más reciente primero) pero manteniendo el formato de array de Payload
                console.log('\n\n======== FIN DE REPORTE DE COMPRAS (AGRUPADO) ========');
                console.log(`Devolviendo ${this.purchase.length} compras agrupadas por fecha`);
                return this.purchase.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            }
            
            console.log('\n\n======== FIN DE REPORTE DE COMPRAS ========');
            console.log(`Devolviendo ${this.purchase.length} compras`);
            return this.purchase
        } catch (error) {
            throw error
        }
    }


    isArchived(value) {
        console.log(`Procesando valor isArchived: ${value} (tipo: ${typeof value})`);
        
        if ((value === "0") || (value === 0) || value === false || value === 'false') {
            console.log('Devolviendo isArchived: false');
            return { isArchived: false };
        }
        
        if ((value === "1") || (value === 1) || value === true || value === 'true') {
            console.log('Devolviendo isArchived: true');
            return { isArchived: true };
        }
        
        console.log('No se pudo determinar el valor de isArchived, devolviendo objeto vacío');
        return {};
    }
    
    parseDate(dateString) {
        if (!dateString) return null;
        
        // Usar dayjs para parsear la fecha en formato DD-MM-YYYY
        const dayjs = require('dayjs');
        const customParseFormat = require('dayjs/plugin/customParseFormat');
        dayjs.extend(customParseFormat);
        
        // Intentar parsear con formato DD-MM-YYYY
        const date = dayjs(dateString, 'DD-MM-YYYY');
        
        if (date.isValid()) {
            return date.toDate();
        }
        
        // Si no se pudo parsear con el formato específico, intentar formato automático
        const autoDate = dayjs(dateString);
        return autoDate.isValid() ? autoDate.toDate() : null;
    }
}