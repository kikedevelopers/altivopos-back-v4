const MongoSession = require("../../../classes/MongoSession");
const ValidatePurchase = require("./ValidatePurchase");
const HttpError = require("../../../classes/HttpError");
const dayjs = require('dayjs');

module.exports = class EditPurchase extends MongoSession {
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

        this.#purchase_id = null
        this.#company_id = null
        this.#user = null
    }

    async exec(payload) {
        await this.startTransaction()
        try {
            const { purchase_id, ...updateData } = payload;

            // Validar que el ID de compra sea válido
            if (!purchase_id || !this.#isValidObjectId(purchase_id)) {
                throw new HttpError("El ID de compra es inválido", 400, 'VALIDATION_ERROR')
            }

            // Obtener la compra existente
            const existingPurchase = await this.#model_purchase.findOne({
                _id: purchase_id,
                company: payload.company_id,
                isArchived: false
            }).session(this.session);

            if (!existingPurchase) {
                throw new HttpError("No se encontró la compra especificada", 404, 'NOT_FOUND')
            }

            // Validar que la compra se pueda editar (mismo día)
            await this.#validateEditPermission(existingPurchase);

            // Validar los datos de actualización
            const data = ValidatePurchase.validate(updateData)
            let { purchase_lines, payments = [], ...purchase_data } = (data || {})

            // Calcular totales si no vienen en el payload
            if (purchase_lines && purchase_lines.length > 0) {
                purchase_data = this.#calculateTotals(purchase_data, purchase_lines)
            }

            // Actualizar la información de la compra
            const updatedPurchase = await this.#updatePurchaseData(purchase_id, purchase_data)

            // Actualizar las líneas de compra si se proporcionaron
            if (purchase_lines && purchase_lines.length > 0) {
                const freight_total = Number(payload?.totals?.freight ?? purchase_data?.totals?.freight ?? purchase_data?.freight_information?.freight ?? 0) || 0
                const provider_id = payload?.provider ?? purchase_data?.provider ?? existingPurchase?.provider ?? null
                await this.#updatePurchaseLines(purchase_id, purchase_lines, existingPurchase.purchase_lines, { freight_total, provider_id })
            }

            // Recalcular retefuente del día y redistribuir entre compras del mismo día/proveedor
            const oldProviderId = existingPurchase?.provider
            const oldBillingDate = existingPurchase?.billing_date
            const newProviderId = updatedPurchase?.provider
            const newBillingDate = updatedPurchase?.billing_date

            const needsOldRecalc = (String(oldProviderId || '') !== String(newProviderId || '')) ||
                (oldBillingDate && newBillingDate && !dayjs(oldBillingDate).isSame(dayjs(newBillingDate), 'day'))

            if (needsOldRecalc) {
                await this.#recalculateReteFuenteForProviderDay({
                    company_id: payload.company_id,
                    provider_id: oldProviderId,
                    billing_date: oldBillingDate,
                })
            }

            await this.#recalculateReteFuenteForProviderDay({
                company_id: payload.company_id,
                provider_id: newProviderId,
                billing_date: newBillingDate,
            })

            const purchase_fresh = await this.#model_purchase
                .findOne({ _id: purchase_id, company: payload.company_id, isArchived: false })
                .lean()
                .session(this.session)

            await this.commitTransaction()

            return {
                company: purchase_fresh?.company ?? updatedPurchase.company,
                provider: purchase_fresh?.provider ?? updatedPurchase.provider,
                method_payment: purchase_fresh?.method_payment ?? updatedPurchase.method_payment,
                billing_date: purchase_fresh?.billing_date ?? updatedPurchase.billing_date,
                invoice_number: purchase_fresh?.invoice_number ?? updatedPurchase.invoice_number,
                date_received: purchase_fresh?.date_received ?? updatedPurchase.date_received,
                credit_information: purchase_fresh?.credit_information ?? updatedPurchase.credit_information,
                who_receives: (purchase_fresh?.who_receives ?? updatedPurchase.who_receives) || null,
                sub_total: purchase_fresh?.sub_total ?? updatedPurchase.sub_total,
                total: purchase_fresh?.total ?? updatedPurchase.total,
                tax_information: purchase_fresh?.tax_information ?? updatedPurchase.tax_information,
                purchase_lines: purchase_lines,
                purchase_payment: purchase_fresh?.purchase_payment ?? updatedPurchase.purchase_payment,
                created_by: purchase_fresh?.created_by ?? updatedPurchase.created_by,
                consecutive: purchase_fresh?.consecutive ?? updatedPurchase.consecutive,
                _id: purchase_fresh?._id ?? updatedPurchase._id,
                isArchived: purchase_fresh?.isArchived ?? updatedPurchase.isArchived,
                createdAt: purchase_fresh?.createdAt ?? updatedPurchase.createdAt,
                updatedAt: purchase_fresh?.updatedAt ?? updatedPurchase.updatedAt
            }
        } catch (error) {
            await this.abortTransaction()
            throw error
        } finally {
            await this.endSession()
        }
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
                const allocatedSoFar = bases.slice(0, -1).reduce((sum, b) => {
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

    /**
     * Valida que la compra se pueda editar (solo el mismo día)
     * @param {Object} purchase - Compra existente
     */
    async #validateEditPermission(purchase) {
        const purchaseDate = dayjs(purchase.createdAt);
        const today = dayjs();

        // Verificar si la compra fue creada el mismo día
        if (!purchaseDate.isSame(today, 'day')) {
            throw new HttpError(
                "Solo se pueden editar compras realizadas el mismo día. Esta compra fue realizada el " + 
                purchaseDate.format('DD/MM/YYYY'),
                403,
                'EDIT_NOT_ALLOWED'
            );
        }

        // Verificar que la compra no esté archivada
        if (purchase.isArchived) {
            throw new HttpError("No se puede editar una compra archivada", 403, 'EDIT_NOT_ALLOWED');
        }
    }

    #calculateTotals(purchase_data, purchase_lines) {
        // Reutilizar la lógica de cálculo de totales de SavePurchase
        let sub_total = 0;
        let iva_total = 0;
        let total = 0;

        const ivaGroups = {};

        purchase_lines.forEach(line => {
            if (line.item_totals) {
                sub_total += line.item_totals.subtotal || 0;
                iva_total += line.item_totals.iva || 0;
                total += line.item_totals.total || 0;

                if (line.iva && line.iva.percentage > 0) {
                    const percentage = this.#round(line.iva.percentage, 2);
                    const amount = line.item_totals.iva || 0;
                    const base_amount = line.item_totals.subtotal || 0;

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

        if (!purchase_data.item_totals) {
            purchase_data.item_totals = {};
        }

        purchase_data.sub_total = this.#round(sub_total, 2);
        purchase_data.item_totals.subtotal = this.#round(sub_total, 2);
        purchase_data.item_totals.iva = this.#round(iva_total, 2);

        const ivaArray = Object.values(ivaGroups).map(iva => ({
            percentage: iva.percentage,
            base_amount: this.#round(iva.base_amount, 2),
            amount: this.#round(iva.amount, 2)
        }));

        if (purchase_data.tax_information) {
            if (purchase_data.tax_information.rete_fuente) {
                const rete_fuente = purchase_data.tax_information.rete_fuente;
                if (rete_fuente.percentage && rete_fuente.base_amount) {
                    rete_fuente.amount = this.#round((rete_fuente.base_amount * rete_fuente.percentage) / 100, 2);
                    total -= rete_fuente.amount;
                }
            }
            purchase_data.tax_information.iva = ivaArray;
        }

        purchase_data.total = this.#round(total, 2);
        purchase_data.item_totals.total = this.#round(total, 2);

        return purchase_data;
    }

    async #updatePurchaseData(purchase_id, purchase_data) {
        // Establecer updated_by con los campos requeridos
        purchase_data.updated_by = {
            _id: purchase_data?.created_by?._id,
            name: purchase_data?.created_by?.name
        }

        // Convertir company_id a company para que coincida con el modelo
        if (purchase_data?.company_id) {
            purchase_data.company = purchase_data?.company_id;
            delete purchase_data?.company_id;
        }

        try {
            const updatedPurchase = await this.#model_purchase.findOneAndUpdate(
                { _id: purchase_id, isArchived: false },
                { $set: purchase_data },
                { 
                    new: true, 
                    session: this.session,
                    runValidators: true 
                }
            );

            if (!updatedPurchase) {
                throw new HttpError("La compra no pudo ser actualizada.", 400, 'UPDATE_ERROR')
            }

            this.#purchase_id = updatedPurchase._id
            this.#company_id = updatedPurchase.company

            return updatedPurchase
        } catch (error) {
            if (error.name === 'ValidationError') {
                const messages = Object.values(error.errors).map(err => err.message).join(', ')
                throw new HttpError(`Error de validación: ${messages}`, 400, 'VALIDATION_ERROR')
            }
            throw error
        }
    }

    async #updatePurchaseLines(purchase_id, new_purchase_lines, existing_line_ids, { freight_total = 0, provider_id = null } = {}) {
        // Eliminar las líneas existentes
        if (existing_line_ids && existing_line_ids.length > 0) {
            await this.#model_purchase_line.deleteMany(
                { _id: { $in: existing_line_ids } },
                { session: this.session }
            );

            // Revertir el inventario de las líneas eliminadas
            await this.#revertProductStock(existing_line_ids);
        }

        // Crear las nuevas líneas
        await this.#savePurchaseLines(new_purchase_lines);
        
        // Actualizar el inventario con las nuevas líneas
        await this.#updateProductStock(new_purchase_lines, { freight_total, provider_id });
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

        // Preparar las líneas de compra (reutilizar lógica de SavePurchase)
        purchase_lines = purchase_lines?.map((line) => {
            if (!line.item_id) throw new HttpError("El identificador del producto es requerido.", 400, 'VALIDATION_ERROR')
            if (!line.packaging || !line.packaging._id) throw new HttpError("La información de empaque es requerida.", 400, 'VALIDATION_ERROR')
            if (!line.name) throw new HttpError("El nombre del producto es requerido.", 400, 'VALIDATION_ERROR')
            if (!line.invoiced_quantity || line.invoiced_quantity <= 0) throw new HttpError("La cantidad facturada debe ser mayor a 0.", 400, 'VALIDATION_ERROR')
            if (!line.item_totals || !line.item_totals.subtotal || !line.item_totals.total) {
                throw new HttpError("Los totales del producto son requeridos.", 400, 'VALIDATION_ERROR')
            }

            const item_id = typeof line?.item_id === 'object' && line?.item_id !== null && line?.item_id.toString ?
                line?.item_id.toString() : line?.item_id;

            const packaging_id = typeof line?.packaging?._id === 'object' && line?.packaging?._id !== null && line?.packaging?._id.toString ?
                line?.packaging?._id.toString() : line?.packaging?._id;

            const packagingDoc = packagingMap.get(String(packaging_id))
            const packagingValueRaw = (line?.packaging && Number.isFinite(Number(line.packaging.value)))
                ? Number(line.packaging.value)
                : (packagingDoc && Number.isFinite(Number(packagingDoc.value)) ? Number(packagingDoc.value) : 1)

            const packagingValue = packagingValueRaw > 0 ? packagingValueRaw : 1

            const subtotal = this.#round(line.item_totals.subtotal / line.invoiced_quantity, 2);

            let iva = {
                percentage: 0,
                base_amount: 0,
                amount: 0
            };

            if (line.item_totals.iva) {
                const ivaAmount = line.item_totals.iva;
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
                .map(line => {
                    const item_id = typeof line.item_id === 'object' && line.item_id !== null && line.item_id.toString ?
                        line.item_id.toString() : line.item_id;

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

            if (bulkOperations.length === 0) return;

            const result = await this.product_model.bulkWrite(bulkOperations, { session: this.session });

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

    async #revertProductStock(line_ids) {
        if (!line_ids || line_ids.length === 0) return;

        try {
            // Obtener las líneas que se van a eliminar para revertir el inventario
            const linesToDelete = await this.#model_purchase_line.find(
                { _id: { $in: line_ids } },
                { item_id: 1, invoiced_quantity: 1, packaging: 1 }
            ).session(this.session);

            if (linesToDelete.length === 0) return;

            const itemIds = linesToDelete.map(line => (
                typeof line.item_id === 'object' && line.item_id !== null && line.item_id.toString
                    ? line.item_id.toString()
                    : line.item_id
            ))

            const products = await this.product_model.find({
                _id: { $in: itemIds },
                company: this.#company_id
            }).select({ _id: 1, isCompound: 1 }).lean().session(this.session)

            const prodMap = new Map(products.map(p => [String(p._id), p]))

            const bulkOperations = linesToDelete
                .map(line => {
                    const item_id = typeof line.item_id === 'object' && line.item_id !== null && line.item_id.toString ?
                        line.item_id.toString() : line.item_id;

                    const prod = prodMap.get(String(item_id))
                    if (prod?.isCompound === true) return null

                    const packagingValueRaw = (line?.packaging && Number.isFinite(Number(line.packaging.value)))
                        ? Number(line.packaging.value)
                        : 1

                    const packagingValue = packagingValueRaw > 0 ? packagingValueRaw : 1
                    const qtyPacks = typeof line.invoiced_quantity === 'number' && line.invoiced_quantity > 0 ? line.invoiced_quantity : 0
                    const units = qtyPacks * packagingValue

                    return {
                        updateOne: {
                            filter: {
                                _id: item_id,
                                company: this.#company_id
                            },
                            update: {
                                $inc: { stock: -units } // Restar la cantidad (unidades)
                            }
                        }
                    };
                })
                .filter(Boolean)

            if (bulkOperations.length === 0) return;

            await this.product_model.bulkWrite(bulkOperations, { session: this.session });
        } catch (error) {
            throw new HttpError(
                "Error al revertir el inventario de productos: " + (error.message || error),
                error.status || 500,
                error.code || 'INVENTORY_REVERT_ERROR'
            );
        }
    }
}
