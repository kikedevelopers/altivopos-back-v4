const MongoSession = require("../../../classes/MongoSession");
const ValidatePurchase = require("./ValidatePurchase");
const HttpError = require("../../../classes/HttpError");
const Consecutive = require("../../../classes/Consecutive");
const dayjs = require('dayjs');


module.exports = class SavePurchase extends MongoSession {
    #Consecutive = null
    #model_purchase = null
    #model_purchase_line = null
    #model_provider = null
    #isValidObjectId = null
    #round = null
    #purchase_id = null
    #company_id = null
    #user = null


    constructor({ session }) {
        super(session)
        this.#model_purchase = require('../../../database/models/Purchases')
        this.#model_purchase_line = require('../../../database/models/PurchaseLine')
        this.#model_provider = require('../../../database/models/Provider')
        this.product_model = require('../../../database/models/Product')
        this.packaging_model = require('../../../database/models/Packaging')
        this.#isValidObjectId = require('mongoose').isValidObjectId
        this.#round = require('lodash').round
        this.#Consecutive = new Consecutive({
            mongoose_model: this.#model_purchase,
            consecutive_field: "consecutive"
        })

        this.#purchase_id = null
        this.#company_id = null
        this.#user = null
    }

    async #recalculateReteFuenteForProviderDay({ company_id, provider_id, billing_date }) {
        if (!company_id || this.#isValidObjectId(company_id) === false) return
        if (!provider_id || this.#isValidObjectId(provider_id) === false) return
        if (!billing_date) return

        const provider = await this.#model_provider
            .findOne({ _id: provider_id, company: company_id, isArchived: false })
            .select({ retefuente: 1 })
            .lean()
            .session(this.session)

        const retefuenteCfg = provider?.retefuente || null
        const baseMin = Number(retefuenteCfg?.base_minima_pesos || 0)
        const rawTarifa = retefuenteCfg?.tarifa
        const percentage = Number.isFinite(Number(rawTarifa)) ? Number(rawTarifa) : null

        const start = dayjs(billing_date).startOf('day').toDate()
        const end = dayjs(billing_date).endOf('day').toDate()

        const purchases = await this.#model_purchase
            .find({
                company: company_id,
                provider: provider_id,
                isArchived: false,
                billing_date: { $gte: start, $lte: end },
            })
            .select({
                _id: 1,
                sub_total: 1,
                total: 1,
                item_totals: 1,
                tax_information: 1,
            })
            .sort({ createdAt: 1 })
            .lean()
            .session(this.session)

        if (!purchases || purchases.length === 0) return

        const bases = purchases.map((p) => {
            const base = Number.isFinite(Number(p?.sub_total))
                ? Number(p.sub_total)
                : (Number.isFinite(Number(p?.item_totals?.subtotal)) ? Number(p.item_totals.subtotal) : 0)
            return base > 0 ? base : 0
        })

        const dayBaseTotal = this.#round(bases.reduce((acc, n) => acc + (Number.isFinite(n) ? n : 0), 0), 2)

        const applies = (percentage !== null) && (percentage > 0) && ((baseMin <= 0) || (dayBaseTotal >= baseMin))
        const retentionTotal = applies ? this.#round((dayBaseTotal * percentage) / 100, 2) : 0

        const allocations = bases.map((base, idx) => {
            if (!applies || dayBaseTotal <= 0 || base <= 0) return 0
            if (idx === bases.length - 1) {
                const allocatedSoFar = bases.slice(0, -1).reduce((sum, b, j) => {
                    const a = this.#round((retentionTotal * b) / dayBaseTotal, 2)
                    return sum + a
                }, 0)
                const last = this.#round(retentionTotal - allocatedSoFar, 2)
                return last > 0 ? last : 0
            }
            return this.#round((retentionTotal * base) / dayBaseTotal, 2)
        })

        const bulkOps = purchases.map((p, idx) => {
            const prevAmount = Number(p?.tax_information?.rete_fuente?.amount || 0) || 0
            const grossTotal = this.#round((Number(p?.total || 0) || 0) + prevAmount, 2)
            const newAmount = allocations[idx] || 0
            const newTotal = this.#round(grossTotal - newAmount, 2)

            const reteFuentePayload = {
                concepto: retefuenteCfg?.concepto || null,
                base_minima_pesos: Number.isFinite(baseMin) ? baseMin : 0,
                percentage: applies ? percentage : 0,
                base_amount: bases[idx] || 0,
                amount: newAmount,
            }

            return {
                updateOne: {
                    filter: { _id: p._id, company: company_id },
                    update: {
                        $set: {
                            'tax_information.rete_fuente': reteFuentePayload,
                            total: newTotal,
                            'item_totals.total': newTotal,
                        }
                    },
                }
            }
        })

        if (bulkOps.length > 0) {
            await this.#model_purchase.bulkWrite(bulkOps, { session: this.session, ordered: true })
        }
    }



    async exec(payload) {
        await this.startTransaction()
        try {
            const consecutive = this.#Consecutive
            payload.consecutive = await consecutive.assign(payload.company_id); // asignar numero consecutivo

            // Validar la compra usando ValidatePurchase
            const data = ValidatePurchase.validate(payload)
            let { purchase_lines, payments = [], ...purchase_data } = (data || {})

            // Calcular totales si no vienen en el payload
            if (purchase_lines && purchase_lines.length > 0) {
                purchase_data = this.#calculateTotals(purchase_data, purchase_lines)
            }


            const new_purchase = await this.#savePurchaseData(purchase_data) // Registrar información de la compra

            if (purchase_lines && purchase_lines.length > 0) {
                await this.#savePurchaseLines(purchase_lines) // Registrar líneas de la compra
                const freight_total = Number(payload?.totals?.freight ?? purchase_data?.totals?.freight ?? purchase_data?.freight_information?.freight ?? 0) || 0
                const provider_id = payload?.provider ?? purchase_data?.provider ?? null
                await this.#updateProductStock(purchase_lines, { freight_total, provider_id }) // Actualizar inventario de productos
            }

            // Recalcular retefuente del día y redistribuir entre compras del mismo día/proveedor
            await this.#recalculateReteFuenteForProviderDay({
                company_id: payload.company_id,
                provider_id: new_purchase?.provider,
                billing_date: new_purchase?.billing_date,
            })

            // Procesar pagos si existen en el payload
            if (new_purchase && payments && payments.length > 0) {
                await this.#processPayments({
                    purchase_id: new_purchase._id,
                    company_id: payload.company_id,
                    payments,
                    user: payload.user
                })
            }

            const purchase_fresh = await this.#model_purchase
                .findOne({ _id: new_purchase._id, company: payload.company_id, isArchived: false })
                .lean()
                .session(this.session)

            await this.commitTransaction()

            return {
                company: purchase_fresh?.company ?? new_purchase.company,
                provider: purchase_fresh?.provider ?? new_purchase.provider,
                method_payment: purchase_fresh?.method_payment ?? new_purchase.method_payment,
                billing_date: purchase_fresh?.billing_date ?? new_purchase.billing_date,
                invoice_number: purchase_fresh?.invoice_number ?? new_purchase.invoice_number,
                date_received: purchase_fresh?.date_received ?? new_purchase.date_received,
                credit_information: purchase_fresh?.credit_information ?? new_purchase.credit_information,
                who_receives: (purchase_fresh?.who_receives ?? new_purchase.who_receives) || null,
                sub_total: purchase_fresh?.sub_total ?? new_purchase.sub_total,
                total: purchase_fresh?.total ?? new_purchase.total,
                tax_information: purchase_fresh?.tax_information ?? new_purchase.tax_information,
                purchase_lines: purchase_lines.map(line => ({
                    ...line,
                    subtotal: line.subtotal || (line.item_totals ? line.item_totals.subtotal / line.invoiced_quantity : 0),
                    iva: line.iva || {
                        percentage: line.iva?.percentage,
                        base_amount: line?.iva?.base_amount,
                        amount: line?.iva?.amount
                    },
                    total: line.total || (line.item_totals ? line.item_totals.total / line.invoiced_quantity : 0)
                })),
                purchase_payment: purchase_fresh?.purchase_payment ?? new_purchase.purchase_payment,
                created_by: purchase_fresh?.created_by ?? new_purchase.created_by,
                consecutive: purchase_fresh?.consecutive ?? new_purchase.consecutive,
                _id: purchase_fresh?._id ?? new_purchase._id,
                isArchived: purchase_fresh?.isArchived ?? new_purchase.isArchived,
                createdAt: purchase_fresh?.createdAt ?? new_purchase.createdAt,
            }
        } catch (error) {
            await this.abortTransaction()
            throw error
        } finally {
            await this.endSession()
        }
    }

    #calculateTotals(purchase_data, purchase_lines) {
        // Calcular subtotal sumando los subtotales de las líneas
        let sub_total = 0;
        let iva_total = 0;
        let total = 0;

        // Objeto para agrupar IVA por porcentaje
        const ivaGroups = {};

        // Sumar los subtotales y totales de las líneas
        purchase_lines.forEach(line => {
            // Verificar si tenemos item_totals
            if (line.item_totals) {
                sub_total += line.item_totals.subtotal || 0;
                iva_total += line.item_totals.iva || 0;
                total += line.item_totals.total || 0;

                // Extraer información de IVA para agrupar
                if (line.iva && line.iva.percentage > 0) {
                    const percentage = this.#round(line.iva.percentage, 2);
                    const amount = line.item_totals.iva || 0;
                    const base_amount = line.item_totals.subtotal || 0;

                    // Agrupar por porcentaje
                    if (!ivaGroups[percentage]) {
                        ivaGroups[percentage] = {
                            percentage,
                            base_amount: 0,
                            amount: 0
                        };
                    }

                    ivaGroups[percentage].base_amount += base_amount;
                    ivaGroups[percentage].amount += amount;
                }
            } else {
                // Si no tenemos item_totals, usar los campos individuales
                const lineSubtotal = line.subtotal || 0;
                const lineIva = line.iva?.amount || 0;
                const lineTotal = line.total || 0;

                sub_total += lineSubtotal;
                iva_total += lineIva;
                total += lineTotal;

                // Extraer información de IVA para agrupar
                if (line.iva && line.iva.percentage > 0) {
                    const percentage = this.#round(line.iva.percentage, 2);
                    const amount = line.iva.amount || 0;
                    const base_amount = lineSubtotal;

                    // Agrupar por porcentaje
                    if (!ivaGroups[percentage]) {
                        ivaGroups[percentage] = {
                            percentage,
                            base_amount: 0,
                            amount: 0
                        };
                    }

                    ivaGroups[percentage].base_amount += base_amount;
                    ivaGroups[percentage].amount += amount;
                }
            }
        });

        // Inicializar item_totals si no existe
        if (!purchase_data.item_totals) {
            purchase_data.item_totals = {};
        }

        // Guardar el subtotal calculado
        purchase_data.sub_total = this.#round(sub_total, 2);
        purchase_data.item_totals.subtotal = this.#round(sub_total, 2);
        purchase_data.item_totals.iva = this.#round(iva_total, 2);

        // Convertir el objeto de grupos de IVA a un array
        const ivaArray = Object.values(ivaGroups).map(iva => ({
            percentage: iva.percentage,
            base_amount: this.#round(iva.base_amount, 2),
            amount: this.#round(iva.amount, 2)
        }));

        // Agregar información de impuestos si existe
        if (purchase_data.tax_information) {
            // Calcular retención en la fuente si aplica
            if (purchase_data.tax_information.rete_fuente) {
                const rete_fuente = purchase_data.tax_information.rete_fuente;
                if (rete_fuente.percentage && rete_fuente.base_amount) {
                    rete_fuente.amount = this.#round((rete_fuente.base_amount * rete_fuente.percentage) / 100, 2);
                    // Restar la retención en la fuente del total
                    total -= rete_fuente.amount;
                }
            }

            // Asignar el array de IVA calculado
            purchase_data.tax_information.iva = ivaArray;
        }

        // Agregar flete si existe
        /* if (purchase_data.freight_information && purchase_data.freight_information.freight) {
            total += purchase_data.freight_information.freight;
        } */

        // Guardar el total calculado
        purchase_data.total = this.#round(total, 2);
        purchase_data.item_totals.total = this.#round(total, 2);

        return purchase_data;
    }

    async #savePurchaseData(purchase_data) {

        // Establecer created_by con los campos requeridos
        purchase_data.created_by = {
            _id: purchase_data?.created_by?._id,
            name: purchase_data?.created_by?.name
        }

        // Convertir company_id a company para que coincida con el modelo
        if (purchase_data?.company_id) {
            purchase_data.company = purchase_data?.company_id;
            delete purchase_data?.company_id;
        }
        
        try {
            let purchase = await this.#model_purchase.create([purchase_data], { session: this.session })

            // Verificar si purchase es un array y obtener el primer elemento
            if (Array.isArray(purchase)) {
                purchase = purchase[0]
            }

            if (!purchase || !purchase._id || this.#isValidObjectId(purchase._id) === false) {
                throw new HttpError("La compra no pudo ser creada.", 400, 'VALIDATION_ERROR')
            }

            this.#purchase_id = purchase._id
            this.#company_id = purchase.company

            return purchase
        } catch (error) {
            if (error.name === 'ValidationError') {
                // Formatear el error de validación de Mongoose
                const messages = Object.values(error.errors).map(err => err.message).join(', ')
                throw new HttpError(`Error de validación: ${messages}`, 400, 'VALIDATION_ERROR')
            }
            throw error
        }
    }

    async #savePurchaseLines(purchase_lines) {
        if (this.#isValidObjectId(this.#company_id) === false) throw new HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')
        if (this.#isValidObjectId(this.#purchase_id) === false) throw new HttpError("El identificador de la compra es requerido.", 400, 'VALIDATION_ERROR')

        const packagingIds = Array.from(new Set(
            (purchase_lines || [])
                .map(line => {
                    const packaging_id = line?.packaging?._id
                    return (typeof packaging_id === 'object' && packaging_id !== null && packaging_id.toString)
                        ? packaging_id.toString()
                        : packaging_id
                })
                .filter(Boolean)
                .map(String)
        ))

        const packagingDocs = packagingIds.length > 0
            ? await this.packaging_model.find({
                _id: { $in: packagingIds },
                company: this.#company_id,
                isArchived: false
            }).select({ _id: 1, name: 1, value: 1 }).lean().session(this.session)
            : []

        const packagingMap = new Map(packagingDocs.map(p => [String(p._id), p]))

        // Validar y preparar las líneas de compra
        purchase_lines = purchase_lines?.map((line) => {
            // Validar campos requeridos
            if (!line.item_id) throw new HttpError("El identificador del producto es requerido.", 400, 'VALIDATION_ERROR')
            if (!line.packaging || !line.packaging._id) throw new HttpError("La información de empaque es requerida.", 400, 'VALIDATION_ERROR')
            if (!line.name) throw new HttpError("El nombre del producto es requerido.", 400, 'VALIDATION_ERROR')
            if (!line.invoiced_quantity || line.invoiced_quantity <= 0) throw new HttpError("La cantidad facturada debe ser mayor a 0.", 400, 'VALIDATION_ERROR')
            if (!line.item_totals || !line.item_totals.subtotal || !line.item_totals.total) {
                throw new HttpError("Los totales del producto son requeridos.", 400, 'VALIDATION_ERROR')
            }

            // Convertir ObjectId si es necesario
            const item_id = typeof line?.item_id === 'object' && line?.item_id !== null && line?.item_id.toString ?
                line?.item_id.toString() : line?.item_id;

            const packaging_id = typeof line?.packaging?._id === 'object' && line?.packaging?._id !== null && line?.packaging?._id.toString ?
                line?.packaging?._id.toString() : line?.packaging?._id;

            const packagingDoc = packagingMap.get(String(packaging_id))
            const packagingValueRaw = (line?.packaging && Number.isFinite(Number(line.packaging.value)))
                ? Number(line.packaging.value)
                : (packagingDoc && Number.isFinite(Number(packagingDoc.value)) ? Number(packagingDoc.value) : 1)

            const packagingValue = packagingValueRaw > 0 ? packagingValueRaw : 1

            // Calcular el subtotal unitario y el IVA unitario
            const subtotal = this.#round(line.item_totals.subtotal / line.invoiced_quantity, 2);

            // Preparar el objeto IVA
            let iva = {
                percentage: 0,
                base_amount: 0,
                amount: 0
            };

            // Si tenemos IVA en item_totals, calculamos el porcentaje y la base
            if (line.item_totals.iva) {
                const ivaAmount = line.item_totals.iva;
                // Asumimos que el IVA es un porcentaje del subtotal
                const ivaPercentage = this.#round((ivaAmount * 100) / line.item_totals.subtotal, 2);

                iva = {
                    percentage: ivaPercentage,
                    base_amount: line.item_totals.subtotal,
                    amount: ivaAmount
                };
            }

            return {
                invoice_id: this.#purchase_id,
                company: this.#company_id,
                item_id,
                packaging: {
                    _id: packaging_id,
                    name: line.packaging.name || packagingDoc?.name || line.name,
                    value: packagingValue
                },
                name: line.name,
                subtotal: subtotal,
                iva: iva,
                total: this.#round(line.item_totals.total / line.invoiced_quantity, 2),
                invoiced_quantity: line.invoiced_quantity,
                item_totals: {
                    subtotal: this.#round(line.item_totals.subtotal, 2),
                    iva: this.#round(line.item_totals.iva || 0, 2),
                    total: this.#round(line.item_totals.total, 2)
                }
            };
        });

        const lines = await this.#model_purchase_line.create(purchase_lines, { session: this.session, ordered: true })

        if (lines.length !== purchase_lines.length) {
            throw new HttpError("Las líneas de compra no pudieron ser creadas.", 400, 'VALIDATION_ERROR')
        }

        const lines_id = lines.map((line) => line._id)
        await this.#model_purchase.updateOne({
            _id: this.#purchase_id,
            company: this.#company_id,
        }, {
            $set: {
                purchase_lines: lines_id
            }
        }, { session: this.session })
    }

    /**
     * Actualiza el inventario de productos después de una compra
     * @param {Array} purchase_lines - Líneas de compra con información de productos
     * @returns {Promise<void>}
     */
    async #updateProductStock(purchase_lines, { freight_total = 0, provider_id = null } = {}) {
        if (!purchase_lines || purchase_lines.length === 0) return;
        try {
            const validProviderId = (provider_id && this.#isValidObjectId(provider_id)) ? provider_id : null

            const itemIds = purchase_lines.map(line => (
                typeof line.item_id === 'object' && line.item_id !== null && line.item_id.toString
                    ? line.item_id.toString()
                    : line.item_id
            ))

            const packagingIds = Array.from(new Set(
                (purchase_lines || [])
                    .map(line => {
                        const packaging_id = line?.packaging?._id
                        return (typeof packaging_id === 'object' && packaging_id !== null && packaging_id.toString)
                            ? packaging_id.toString()
                            : packaging_id
                    })
                    .filter(Boolean)
                    .map(String)
            ))

            const packagingDocs = packagingIds.length > 0
                ? await this.packaging_model.find({
                    _id: { $in: packagingIds },
                    company: this.#company_id,
                    isArchived: false
                }).select({ _id: 1, value: 1 }).lean().session(this.session)
                : []

            const packagingValueMap = new Map(packagingDocs.map(p => [String(p._id), Number(p.value)]))

            const products = await this.product_model.find({
                _id: { $in: itemIds },
                company: this.#company_id
            }).select({ _id: 1, isCompound: 1, prices: 1 }).lean().session(this.session)

            const prodMap = new Map(products.map(p => [String(p._id), p]))

            // Preparar operaciones solo para productos simples
            const lineSubtotalsSum = purchase_lines.reduce((acc, line) => {
                const qty = typeof line.invoiced_quantity === 'number' && line.invoiced_quantity > 0 ? line.invoiced_quantity : 0
                const subtotalTotal = Number.isFinite(Number(line?.item_totals?.subtotal))
                    ? Number(line.item_totals.subtotal)
                    : (Number.isFinite(Number(line.subtotal)) && qty > 0 ? Number(line.subtotal) * qty : 0)
                return acc + (Number.isFinite(subtotalTotal) ? subtotalTotal : 0)
            }, 0)

            const lastUnitCostByProduct = new Map()
            for (const line of purchase_lines) {
                const item_id = typeof line.item_id === 'object' && line.item_id !== null && line.item_id.toString
                    ? line.item_id.toString()
                    : line.item_id;

                const qtyPacks = typeof line.invoiced_quantity === 'number' && line.invoiced_quantity > 0 ? line.invoiced_quantity : 0

                const packaging_id = typeof line?.packaging?._id === 'object' && line?.packaging?._id !== null && line?.packaging?._id.toString
                    ? line?.packaging?._id.toString()
                    : line?.packaging?._id

                const packagingValueRaw = (line?.packaging && Number.isFinite(Number(line.packaging.value)))
                    ? Number(line.packaging.value)
                    : (packagingValueMap.has(String(packaging_id)) ? Number(packagingValueMap.get(String(packaging_id))) : 1)

                const packagingValue = packagingValueRaw > 0 ? packagingValueRaw : 1
                const units = qtyPacks * packagingValue

                const baseSubtotal = Number.isFinite(Number(line?.item_totals?.subtotal))
                    ? Number(line.item_totals.subtotal)
                    : (Number.isFinite(Number(line.subtotal)) && qtyPacks > 0 ? Number(line.subtotal) * qtyPacks : NaN)

                const baseIva = Number.isFinite(Number(line?.item_totals?.iva))
                    ? Number(line.item_totals.iva)
                    : (Number.isFinite(Number(line?.iva?.amount)) ? Number(line.iva.amount) : 0)

                const freightShare = (Number(freight_total) > 0 && lineSubtotalsSum > 0 && Number.isFinite(baseSubtotal))
                    ? (Number(freight_total) * (Number(baseSubtotal) / lineSubtotalsSum))
                    : 0

                const totalCost = (Number.isFinite(baseSubtotal) ? baseSubtotal : 0) + (Number.isFinite(baseIva) ? baseIva : 0) + (Number.isFinite(freightShare) ? freightShare : 0)

                const unitCost = units > 0 ? (totalCost / units) : NaN

                if (Number.isFinite(unitCost) && unitCost >= 0) {
                    lastUnitCostByProduct.set(String(item_id), this.#round(unitCost, 2))
                }
            }

            const bulkOperations = purchase_lines
                .map((line) => {
                    const item_id = typeof line.item_id === 'object' && line.item_id !== null && line.item_id.toString
                        ? line.item_id.toString()
                        : line.item_id;

                    const prod = prodMap.get(String(item_id))
                    if (prod?.isCompound === true) return null

                    const unitCost = lastUnitCostByProduct.get(String(item_id))

                    const qtyPacks = typeof line.invoiced_quantity === 'number' && line.invoiced_quantity > 0 ? line.invoiced_quantity : 0

                    const packaging_id = typeof line?.packaging?._id === 'object' && line?.packaging?._id !== null && line?.packaging?._id.toString
                        ? line?.packaging?._id.toString()
                        : line?.packaging?._id

                    const packagingValueRaw = (line?.packaging && Number.isFinite(Number(line.packaging.value)))
                        ? Number(line.packaging.value)
                        : (packagingValueMap.has(String(packaging_id)) ? Number(packagingValueMap.get(String(packaging_id))) : 1)

                    const packagingValue = packagingValueRaw > 0 ? packagingValueRaw : 1
                    const units = qtyPacks * packagingValue

                    const recalculatedPrices = (Number.isFinite(unitCost) && Array.isArray(prod?.prices))
                        ? prod.prices.map((p) => {
                            const sale_price = Number(p?.sale_price || 0)
                            const rawProfit = sale_price - Number(unitCost)
                            const profit = rawProfit > 0 ? this.#round(rawProfit, 2) : 0
                            const percentage = (Number(unitCost) > 0 && profit > 0)
                                ? this.#round((profit * 100) / Number(unitCost), 2)
                                : 0
                            return {
                                sale_price: this.#round(sale_price, 2),
                                profit,
                                percentage,
                            }
                        })
                        : null

                    const setObj = {
                        ...(validProviderId ? { provider: validProviderId } : {}),
                        ...(Number.isFinite(unitCost) ? {
                            cost: unitCost,
                            ...(recalculatedPrices ? { prices: recalculatedPrices } : {})
                        } : {})
                    }

                    return {
                        updateOne: {
                            filter: {
                                _id: item_id,
                                company: this.#company_id
                            },
                            update: {
                                $inc: { stock: units },
                                ...(Object.keys(setObj).length > 0 ? { $set: setObj } : {})
                            }
                        }
                    };
                })
                .filter(Boolean)

            // Ejecutar operaciones en bulkWrite con la sesión de transacción
            if (bulkOperations.length === 0) return;

            const result = await this.product_model.bulkWrite(bulkOperations, { session: this.session });

            // Verificar si todas las operaciones fueron exitosas
            if (result.modifiedCount !== bulkOperations.length) {
                throw new HttpError(
                    `No se pudieron actualizar todos los inventarios. Actualizados: ${result.modifiedCount} de ${bulkOperations.length}`,
                    400,
                    'INVENTORY_UPDATE_ERROR'
                );
            }

            return result;
        } catch (error) {
            throw new HttpError(
                "Error al actualizar el inventario de productos: " + (error.message || error),
                error.status || 500,
                error.code || 'INVENTORY_UPDATE_ERROR'
            );
        }
    }

    /**
     * Procesa los pagos de la compra y registra los movimientos financieros
     * @param {Object} params - Parámetros para procesar los pagos
     * @param {string} params.purchase_id - ID de la compra
     * @param {string} params.company_id - ID de la empresa
     * @param {Array} params.payments - Array de pagos a procesar
     * @param {Object} params.user - Usuario que registra los pagos
     * @returns {Promise<Array>} - Array de pagos procesados
     */
    async #processPayments({ purchase_id, company_id, payments, user }) {
        try {
            if (!payments || payments.length === 0) return [];

            // Verificar que el ID de compra sea válido
            if (!purchase_id || !this.#isValidObjectId(purchase_id)) {
                throw new HttpError("El ID de compra es inválido o no existe", 400, "VALIDATION_ERROR");
            }

            // Verificar que la compra exista antes de procesar los pagos
            const purchaseExists = await this.#model_purchase.findOne(
                { _id: purchase_id, company: company_id, isArchived: false },
                { _id: 1 },
                { session: this.session }
            );

            if (!purchaseExists) {
                throw new HttpError("No se encontró la compra especificada", 400, "VALIDATION_ERROR");
            }

            // Registrar los pagos en la compra usando EnterPayment
            const EnterPayment = require('./PaymentsPurchase/EnterPayment');
            const enterPayment = new EnterPayment({
                session: this.session,
                purchase_id,
                company_id
            });

            const purchase = await enterPayment.exec({
                purchase_id,
                company_id,
                payments,
                user
            });

            // Registrar los movimientos financieros para cada pago
            const PurchasePaymentMovement = require('../../FinancialManagementController/classes/Movements/classes/PurchasePaymentMovement');

            // Procesar cada pago para registrar los movimientos financieros
            for (const payment of payments) {
                const purchasePaymentMovement = new PurchasePaymentMovement({ session: this.session });
                await purchasePaymentMovement.exec({
                    purchase_id,
                    company_id,
                    amount: payment.amount,
                    payment_channel: payment.payment_channel,
                    means_of_payment: payment.means_of_payment,
                    user
                });
            }

            return purchase.purchase_payments || [];
        } catch (error) {
            throw new HttpError(
                "Error al procesar los pagos de la compra: " + (error.message || error),
                error.status || 500,
                error.code || 'PAYMENT_PROCESSING_ERROR'
            );
        }
    }
}