const HttpError = require('../../../classes/HttpError')
const dayjs = require('dayjs')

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
                    balance: 1,
                    retefuente: 1,
                })
                .lean()


            return providers
        } catch (error) {
            throw error
        }
    }

    async providerDayReteFuenteSummary({ company_id, provider_id, billing_date }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
            if (this.mongoose_types.ObjectId.isValid(provider_id) === false) throw new HttpError('El identificador del proveedor no es valido.', 400, 'INVALID_ID')
            if (!billing_date) throw new HttpError('La fecha de facturación es requerida.', 400, 'INVALID_DATE')

            const start = dayjs(billing_date).startOf('day').toDate()
            const end = dayjs(billing_date).endOf('day').toDate()

            const provider = await this.provider_model
                .findOne({ _id: provider_id, company: company_id, isArchived: false })
                .select({ retefuente: 1 })
                .lean()

            const summary = await this.purchase_model.aggregate([
                {
                    $match: {
                        company: new this.mongoose_types.ObjectId(company_id),
                        provider: new this.mongoose_types.ObjectId(provider_id),
                        isArchived: false,
                        billing_date: { $gte: start, $lte: end },
                    }
                },
                {
                    $group: {
                        _id: null,
                        day_base_total: { $sum: '$sub_total' },
                        purchases_count: { $sum: 1 },
                    }
                }
            ])

            const payload = summary?.[0] || { day_base_total: 0, purchases_count: 0 }

            return {
                day_base_total: payload.day_base_total || 0,
                purchases_count: payload.purchases_count || 0,
                retefuente: provider?.retefuente || null,
            }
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
        try {
            // Construir el filtro base
            const filter = {
                company: company_id
            }

            // Manejar el estado de archivo (isArchived o archived)
            if (isArchived !== undefined) {
                // Convertir a booleano correctamente, manejando tanto strings como booleanos
                if (typeof isArchived === 'string') {
                    filter.isArchived = isArchived.toLowerCase() === 'true';
                } else {
                    filter.isArchived = Boolean(isArchived);
                }
            } else if (archived !== undefined) {
                const archivedFilter = this.isArchived(archived);
                if (Object.keys(archivedFilter).length > 0) {
                    Object.assign(filter, archivedFilter);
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
            }

            // Filtro por proveedor
            if (provider && this.mongoose_types.ObjectId.isValid(provider)) {
                // Corregido: Usar new para crear una instancia de ObjectId
                filter.provider = new this.mongoose_types.ObjectId(provider);
            }

            // Caso de uso 3: Filtro mejorado por número de factura
            if (invoice_number && invoice_number.trim() !== '') {
                // Verificar si el número de factura contiene '%' para búsqueda parcial
                if (invoice_number.includes('%')) {
                    // Búsqueda parcial: reemplazar '%' con expresión regular
                    const searchPattern = invoice_number.replace(/%/g, '');
                    filter.invoice_number = { $regex: searchPattern, $options: 'i' };
                } else {
                    // Búsqueda exacta por defecto
                    filter.invoice_number = invoice_number;
                }
            }

            // Determinar qué campo de fecha usar según date_range
            let dateField = 'createdAt'; // Por defecto

            // Caso de uso 1: Si date_range es 'not_range', no aplicar filtros de fecha
            if (date_range === 'not_range') {
                // Eliminamos cualquier filtro de fecha que pudiera haberse aplicado anteriormente
                if (filter.createdAt) delete filter.createdAt;
                if (filter.billing_date) delete filter.billing_date;
                if (filter['credit_information.expiration_date']) delete filter['credit_information.expiration_date'];
            }
            // Caso de uso adicional: Filtrar por fecha de creación, facturación o vencimiento
            else {
                // Seleccionar el campo de fecha apropiado según date_range
                if (date_range === 'billing_date') {
                    dateField = 'billing_date';
                } else if (date_range === 'created_at') {
                    dateField = 'createdAt'; // Usar el campo createdAt para fecha de creación
                } else if (date_range === 'expiration_date') {
                    dateField = 'credit_information.expiration_date'; // Fecha de vencimiento para créditos
                }

                // Aplicar filtros de fecha solo si date_range no es 'not_range'
                if (min_date || max_date) {
                    filter[dateField] = {};

                    if (min_date) {
                        const minDateObj = this.parseDate(min_date);
                        if (minDateObj) {
                            filter[dateField].$gte = minDateObj;
                        }
                    }

                    if (max_date) {
                        const maxDateObj = this.parseDate(max_date);
                        if (maxDateObj) {
                            // Establecer la hora al final del día para incluir todo el día
                            maxDateObj.setHours(23, 59, 59, 999);
                            filter[dateField].$lte = maxDateObj;
                        }
                    }
                }
            }

            try {
                // Primero hacemos una consulta sin el filtro de estado de pago para ver si hay compras que coincidan con el número de factura
                if (invoice_number && invoice_number.trim() !== '') {
                    // Crear un filtro especial solo para la consulta de diagnóstico
                    let invoiceFilter;
                    if (invoice_number.includes('%')) {
                        // Búsqueda parcial
                        const searchPattern = invoice_number.replace(/%/g, '');
                        invoiceFilter = { $regex: searchPattern, $options: 'i' };
                    } else {
                        // Búsqueda exacta por defecto
                        invoiceFilter = invoice_number;
                    }

                    const purchasesWithInvoiceNumber = await this.purchase_model.find({
                        company: filter.company,
                        invoice_number: invoiceFilter,
                        isArchived: filter.isArchived
                    })
                        .select('_id invoice_number method_payment')
                        .lean();


                    if (purchasesWithInvoiceNumber.length > 0) {

                    } else {
                        // Buscar todas las facturas para ayudar en el diagnóstico
                        const allInvoices = await this.purchase_model.find({
                            company: filter.company,
                            isArchived: filter.isArchived
                        })
                            .select('invoice_number')
                            .lean();

                        const uniqueInvoices = [...new Set(allInvoices.map(p => p.invoice_number).filter(Boolean))];

                    }
                }

                // Ahora hacemos la consulta completa con todos los filtros
                this.purchase = await this.purchase_model.find(filter)
                    .populate({
                        path: 'purchase_payments',
                        select: 'amount createdAt registered_by payment_channel'
                    })
                    .populate({
                        path: 'provider',
                        select: 'name'
                    })
                    .populate({
                        path: "purchase_lines",
                        select: { company: 0, updatedAt: 0 }
                    })
                    .sort({ createdAt: -1 })
                    .lean()

            } catch (dbError) {
                console.error('Error en la consulta a la base de datos:', dbError);
                throw dbError;
            }

            this.purchase = this.purchase.map(purchase => {
                // Calcular la suma de todos los pagos realizados
                const totalPayments = purchase.purchase_payments?.reduce((sum, payment) => {
                    return sum + (payment.amount || 0);
                }, 0) || 0;

                // Calcular el balance (total - pagos)
                const balance = purchase.total - totalPayments;

                // Determinar si está pagada o no basado en el balance
                // Para métodos de pago inmediatos (cash, consignment, advance), siempre se consideran pagadas
                // Para crédito, depende del balance
                const immediatePaymentMethods = ['cash', 'consignment', 'advance'];
                const isImmediatePayment = immediatePaymentMethods.includes(purchase.method_payment);

                // Si es un pago inmediato, siempre está pagado
                // Si es crédito, está pagado solo si el balance es <= 0
                const isPaid = isImmediatePayment || balance <= 0;


                // Retornar la compra con el balance calculado y el estado de pago
                return {
                    ...purchase,
                    balance,
                    isPaid,
                    isImmediatePayment,
                    paymentStatus: isPaid ? 'paid' : 'unpaid' // Añadimos una propiedad más descriptiva
                };
            });

            // DESPUÉS de calcular el balance, aplicamos el filtro de estado de pago
            const totalCompras = this.purchase.length;
            const comprasPagadas = this.purchase.filter(p => p.isPaid).length;
            const comprasNoPagadas = totalCompras - comprasPagadas;


            // Aplicar filtro por estado de pago (paid, unpaid, all)
            if (paid) {


                this.purchase = this.purchase.filter(purchase => {
                    // Si es un pago inmediato (cash, advance, consignment), siempre mostrar
                    if (purchase.isImmediatePayment) {
                        return true;
                    }

                    // Si es crédito, aplicar el filtro paid/unpaid
                    if (purchase.method_payment === 'credit') {
                        if (paid === 'paid') {
                            // Para ver compras a crédito pagadas (balance <= 0)
                            const result = purchase.balance <= 0;
                            
                            return result;
                        } else if (paid === 'unpaid') {
                            // Para ver compras a crédito no pagadas (balance > 0)
                            const result = purchase.balance > 0;
                            
                            return result;
                        } else if (paid === 'all') {
                            // Para ver todas las compras a crédito, independientemente del balance
                            return true;
                        }
                    }

                    // Para cualquier otro caso, mostrar
                    return true;
                });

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
                return this.purchase.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            }

            return this.purchase
        } catch (error) {
            throw error
        }
    }


    isArchived(value) {

        if ((value === "0") || (value === 0) || value === false || value === 'false') {
            return { isArchived: false };
        }

        if ((value === "1") || (value === 1) || value === true || value === 'true') {
            return { isArchived: true };
        }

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
            // Crear la fecha en la zona horaria local estableciendo la hora al inicio del día
            // Esto evita que se interprete como UTC y cause desfases de horario
            const localDate = date.hour(0).minute(0).second(0).millisecond(0);
            return localDate.toDate();
        }

        // Si no se pudo parsear con el formato específico, intentar formato automático
        const autoDate = dayjs(dateString);
         if (autoDate.isValid()) {
            const localAutoDate = autoDate.hour(0).minute(0).second(0).millisecond(0);
            return localAutoDate.toDate();
        }

        return null;
    }
}